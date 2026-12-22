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
import {
  confirmaAlPaciente,
  correoAlPaciente,
  avisaCitaNueva,
  avisaALaDoctora,
} from "./lib/avisos-cita.mjs";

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

    const estado = String(d?.status || d?.state || "").toUpperCase();
    const refPago = d?.payment_request_id || d?.id || null;
    const monto = Number(d?.amount) || 0;
    const citaId = citaDelAviso(d);

    /* ── pagó ── */
    if (estado === "CHECKOUT_COMPLETED" || estado === "COMPLETED" || estado === "APPROVED") {
      let cita = null;

      if (citaId) {
        const l = await agenda.sbGet("citas_v2", `id=eq.${citaId}&select=*`).catch(() => []);
        cita = l[0] || null;
      }
      /* si no vino la cita, se busca por la referencia que se guardó
         al crear la liga */
      if (!cita && refPago) {
        const l = await agenda
          .sbGet("citas_v2", `pago_ref=eq.${encodeURIComponent(refPago)}&select=*&limit=1`)
          .catch(() => []);
        cita = l[0] || null;
      }

      if (!cita) {
        /* Un pago sin dueño NO se calla: se apunta para que ella lo vea
           y lo cruce a mano. Es justo lo que no queremos que pase en
           silencio.

           Pero una PRUEBA no es un pago. El botón de "enviar
           notificación" del panel de Clip manda un aviso de mentiras,
           y meter eso en las finanzas del consultorio sería peor que
           no avisar: un renglón de dinero que nunca entró. Así que un
           aviso sin monto, sin referencia o marcado como prueba se
           anota en el log y ahí se queda. */
        const esPrueba =
          d?.test === true ||
          /test|prueba|sandbox/i.test(String(d?.environment || d?.mode || "")) ||
          !refPago ||
          !(monto > 0);
        if (esPrueba) {
          console.log("Aviso de Clip de prueba o sin datos suficientes, no se registra:",
            JSON.stringify(d).slice(0, 300));
          return ok();
        }
        console.error("Pago de Clip sin cita que le corresponda:", JSON.stringify(d).slice(0, 400));
        await agenda
          .sbPost("pagos_v2", {
            monto,
            moneda: (d?.currency || "MXN").toUpperCase(),
            metodo: "Clip",
            origen: "paciente",
            concepto: `Pago en línea sin cita identificada · ref ${refPago || "?"}`,
            fecha: agenda.hoyISO(),
            registrado_por: "clip-webhook",
          })
          .catch((e) => console.error("Tampoco pude apuntarlo:", e.message));
        return ok();
      }

      /* Puede llegar un pago de una cita a la que ya se le solto el
         horario por no haber pagado a tiempo. El dinero entro, asi que
         la cita revive; pero ese horario pudo habersele dado a alguien
         mas, y eso lo tiene que ver la doctora, no el sistema. */
      const revivida =
        String(cita.estado || "") === "cancelada" ||
        String(cita.pago_estado || "") === "vencido";

      const marcado = await agenda
        .sbPatch("citas_v2", `id=eq.${cita.id}`, {
          pago_estado: "pagado",
          pago_en: new Date().toISOString(),
          pago_ref: refPago || cita.pago_ref || null,
          /* ya pago: deja de ser un apartado con reloj */
          estado:
            cita.estado === "apartada" || revivida ? "pendiente" : cita.estado,
          apartada_hasta: null,
        })
        .then(() => null)
        .catch((e) => e);

      /* Si la base rechaza el renglon completo, lo unico que de verdad
         importa es que la cita quede marcada como pagada: se reintenta
         con eso solo. Un pago que entro y no se marca es un paciente al
         que se le vuelve a cobrar en la puerta. */
      if (marcado) {
        console.error("No pude marcar la cita como pagada:", marcado.message);
        const otra = await agenda
          .sbPatch("citas_v2", `id=eq.${cita.id}`, {
            pago_estado: "pagado",
            pago_en: new Date().toISOString(),
          })
          .then(() => null)
          .catch((e) => e);

        if (otra) {
          await avisaALaDoctora(
            `Entro un pago y no pude marcarlo\n\n` +
              `${cita.nombre || "Paciente"} - ${agenda.fechaEnPalabras(cita.fecha)}\n` +
              `$${monto} ${(d?.currency || "MXN").toUpperCase()} - ref ${refPago || "?"}\n\n` +
              `La base no lo acepto: ${String(otra.message).slice(0, 200)}\n\n` +
              `El dinero si entro. Marcala a mano.`
          ).catch(() => {});
        }
      }

      if (revivida) {
        await avisaALaDoctora(
          `\u26A0\uFE0F Pag\u00f3 tarde, revisa el horario\n\n` +
            `${cita.nombre || "Paciente"}\n` +
            `${agenda.fechaEnPalabras(cita.fecha)} a las ${agenda.horaEnPalabras(cita.hora)}\n\n` +
            `Ese horario ya se hab\u00eda liberado porque no pag\u00f3 a tiempo, y ahora s\u00ed entr\u00f3 el pago. ` +
            `La cita volvi\u00f3 a quedar puesta, pero revisa que no se lo hayas dado a alguien m\u00e1s.`
        ).catch(() => {});
      }

      /* y el dinero queda registrado, como cualquier otro cobro */
      await agenda
        .sbPost("pagos_v2", {
          paciente_id: cita.paciente_id || null,
          monto: monto || Number(cita.pago_monto) || 0,
          moneda: (d?.currency || "MXN").toUpperCase(),
          metodo: "Clip",
          origen: "paciente",
          concepto: `Anticipo de cita · ${agenda.fechaEnPalabras(cita.fecha)}`,
          fecha: agenda.hoyISO(),
          registrado_por: "clip-webhook",
        })
        .catch((e) => console.error("No pude registrar el pago:", e.message));

      /* Y recién ahora se avisa. Antes de esto, un paciente pagaba su
         liga y nadie se enteraba: ni él recibía confirmación ni a la
         doctora le llegaba nada. La única señal era la pantalla del
         navegador, que se cierra y ya. */
      const cuanto = monto || Number(cita.pago_monto) || 0;
      const divisa = (d?.currency || cita.pago_moneda || "MXN").toUpperCase();
      const via = await confirmaAlPaciente(cita, {
        pagado: true, monto: cuanto, moneda: divisa,
      }).catch((e) => {
        console.error("No pude confirmarle al paciente:", e.message);
        return "no_se_pudo";
      });
      await correoAlPaciente(cita, { pagado: true, monto: cuanto, moneda: divisa });
      await avisaCitaNueva(cita, { pagado: true, monto: cuanto, moneda: divisa, via });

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
