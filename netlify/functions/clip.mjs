/* ═══════════════════════════════════════════════════════════════════
   CUANDO ALGUIEN PAGA

   Esta era la pregunta: "¿cómo le doy seguimiento?". Con las ligas
   fijas hechas a mano no había forma — Clip avisaba que entraron $300
   pero no de quién.

   Con la API de Checkout cada cita lleva su propia liga, con la cita
   adentro. Cuando el paciente paga, Clip le pega a esta dirección y
   la cita se marca pagada sola. Sin cruzar nada a mano.

   Clip manda el aviso con el estado del link de pago:
     CHECKOUT_COMPLETED  · pagó
     CHECKOUT_CANCELLED  · lo canceló
     CHECKOUT_EXPIRED    · se le venció

   Variables en Netlify: SB_URL, SB_KEY y, para comprobar que el aviso
   de verdad viene de Clip, CLIP_WEBHOOK_SECRET (opcional).
   ═══════════════════════════════════════════════════════════════════ */

import * as agenda from "./lib/agenda.mjs";
import { estadoDeClip } from "./lib/clip.mjs";
import { marcaPagada } from "./lib/pagos.mjs";
import { avisaALaDoctora } from "./lib/avisos-cita.mjs";

export const config = { path: "/api/clip" };

const ok = (txt = "OK") => new Response(txt, { status: 200 });

/* De dónde sacar la cita, en orden de qué tan confiable es:
   1. la que viajó en la metadata de la liga
   2. la que tenga guardada esa referencia de pago
   3. nada: se apunta el pago suelto para que ella lo vea */
function citaDelAviso(d) {
  return (
    d?.metadata?.cita_id ||
    d?.metadata?.citaId ||
    d?.external_reference ||
    null
  );
}

export default async (req) => {
  /* A Clip siempre se le contesta 200: si no, lo reintenta en bucle.
     Lo que salga mal se apunta en el log y en la bitácora. */
  if (req.method !== "POST") return ok();

  let d = {};
  try {
    d = await req.json();
  } catch {
    return ok();
  }

  try {
    if (!agenda.hayAgenda()) {
      console.error("Llegó un aviso de pago de Clip y la base no responde:", JSON.stringify(d).slice(0, 400));
      return ok();
    }

    /* ── donde Clip manda de verdad el estado ──────────────────
       Esto estuvo mal meses y no se notaba. El aviso de Clip viene
       asi:

         { payment_request_id, resource: "CHECKOUT",
           resource_status: "COMPLETED", transaction_id, ... }

       El estado va en resource_status. El codigo lo buscaba en
       "status", que no existe, asi que leia vacio, nunca coincidia
       con "pagado" y contestaba 200 como si todo bien. Clip quedaba
       contento y la cita se quedaba en pendiente para siempre.

       El aviso tampoco trae el monto ni la metadata: por eso abajo
       se le vuelve a preguntar a Clip. */
    const estado = String(
      d?.resource_status || d?.status || d?.state || ""
    ).toUpperCase();
    const refPago = d?.payment_request_id || d?.id || null;
    const citaId = citaDelAviso(d);

    console.log("Aviso de Clip:", estado, "ref", refPago);

    /* "CREATED" es el aviso de que la liga se acaba de crear. No es
       un pago; si no se ignora, se confunde con uno. */
    if (estado === "CREATED" || estado === "PENDING") return ok();

    /* ── pago ── */
    if (estado === "CHECKOUT_COMPLETED" || estado === "COMPLETED" || estado === "APPROVED") {
      /* El aviso es el timbre; la verdad se le pregunta a Clip. Asi
         viene el monto de verdad, y asi no se marca como pagada una
         cita por un aviso que cualquiera podria mandar a esta URL. */
      const real = refPago ? await estadoDeClip(refPago) : null;
      if (real && !real.pagado) {
        console.log("Clip dice que ese cobro esta en", real.estado, "- no lo marco");
        return ok();
      }

      let cita = null;
      if (citaId) {
        const l = await agenda.sbGet("citas_v2", `id=eq.${citaId}&select=*`).catch(() => []);
        cita = l[0] || null;
      }
      /* Casi siempre entra por aqui: el aviso de Clip no trae la
         metadata, asi que la cita se encuentra por la referencia que
         se guardo cuando se creo la liga. */
      if (!cita && refPago) {
        const l = await agenda
          .sbGet("citas_v2", `pago_ref=eq.${encodeURIComponent(refPago)}&select=*&limit=1`)
          .catch(() => []);
        cita = l[0] || null;
      }

      const monto = real?.monto || Number(d?.amount) || 0;
      const divisa = real?.moneda || String(d?.currency || "MXN").toUpperCase();

      if (!cita) {
        /* Un pago sin duena NO se calla: se apunta para que ella lo
           vea y lo cruce a mano. Pero una prueba no es un pago: el
           boton de "enviar notificacion" del panel de Clip manda un
           aviso de mentiras, y meterlo en las finanzas del consultorio
           seria peor que no avisar. */
        if (!refPago || !(monto > 0)) {
          console.log("Aviso de Clip sin datos suficientes, no se registra:",
            JSON.stringify(d).slice(0, 300));
          return ok();
        }
        console.error("Pago de Clip sin cita que le corresponda:", JSON.stringify(d).slice(0, 400));
        await agenda
          .sbPost("pagos_v2", {
            monto,
            moneda: divisa,
            metodo: "Clip",
            origen: "paciente",
            concepto: `Pago en linea sin cita identificada - ref ${refPago}`,
            fecha: agenda.hoyISO(),
            registrado_por: "clip-webhook",
          })
          .catch((e) => console.error("Tampoco pude apuntarlo:", e.message));
        await avisaALaDoctora(
          `\u{1F4B3} Entr\u00f3 un pago que no s\u00e9 de qui\u00e9n es\n\n` +
            `$${monto} ${divisa}\nref ${refPago}\n\n` +
            `Qued\u00f3 apuntado en pagos, pero sin cita. Rev\u00edsalo.`
        ).catch(() => {});
        return ok();
      }

      await marcaPagada(cita, { monto, moneda: divisa, ref: refPago, de: "webhook" });
      return ok();
    }

    /* ── no pagó: cancelado o vencido ── */
    if (["CHECKOUT_CANCELLED", "CHECKOUT_EXPIRED", "CANCELLED", "EXPIRED"].includes(estado)) {
      if (citaId) {
        await agenda
          .sbPatch("citas_v2", `id=eq.${citaId}`, {
            pago_estado: estado.includes("EXPIR") ? "vencido" : "cancelado",
          })
          .catch((e) => console.error("No pude marcarla:", e.message));
      }
      return ok();
    }

    /* cualquier otro estado se anota y ya */
    console.log("Aviso de Clip con estado", estado || "(sin estado)");
    return ok();
  } catch (e) {
    console.error("El aviso de pago de Clip falló:", e.message);
    return ok();
  }
};
