/* ═══════════════════════════════════════════════════════════════════
   MARCAR UNA CITA COMO PAGADA

   Vivía dentro del webhook de Clip, y ahí estaba mal: el webhook es
   nada más una de las dos puertas por las que se entera el sistema de
   que alguien pagó. La otra es el propio paciente, cuando regresa de
   la pantalla de Clip y la página le pregunta al servidor.

   Las dos tienen que hacer exactamente lo mismo —marcar la cita,
   apuntar el dinero, confirmarle al paciente y avisarle a la
   doctora—, así que lo hacen desde aquí.

   Es idempotente a propósito: si la cita ya está pagada, no vuelve a
   apuntar el dinero ni a mandar la confirmación dos veces. Pasa
   seguido, porque el webhook y el regreso del paciente llegan casi al
   mismo tiempo.
   ═══════════════════════════════════════════════════════════════════ */

import * as agenda from "./agenda.mjs";
import {
  confirmaAlPaciente,
  correoAlPaciente,
  avisaCitaNueva,
  avisaALaDoctora,
} from "./avisos-cita.mjs";

/**
 * @param cita  el renglón completo de citas_v2
 * @param monto cuánto entró, según Clip
 * @param ref   el payment_request_id
 * @param de    quién se enteró: "webhook" o "regreso"
 * @returns {Promise<{ya:boolean, hecho:boolean}>}
 */
export async function marcaPagada(cita, { monto = 0, moneda = "MXN", ref = null, de = "webhook" } = {}) {
  if (!cita?.id) return { ya: false, hecho: false };

  /* Ya estaba pagada: no se duplica nada. */
  if (String(cita.pago_estado || "") === "pagado") return { ya: true, hecho: true };

  /* Un pago puede llegar después de que se le soltó el horario por no
     haber pagado a tiempo. La cita revive, pero ese hueco pudo
     habérsele dado a alguien más, y eso lo tiene que ver ella. */
  const revivida =
    String(cita.estado || "") === "cancelada" ||
    String(cita.pago_estado || "") === "vencido";

  const divisa = String(moneda || cita.pago_moneda || "MXN").toUpperCase();
  const cuanto = Number(monto) || Number(cita.pago_monto) || 0;

  const guarda = (campos) =>
    agenda
      .sbPatch("citas_v2", `id=eq.${cita.id}`, campos)
      .then(() => null)
      .catch((e) => e);

  let fallo = await guarda({
    pago_estado: "pagado",
    pago_en: new Date().toISOString(),
    pago_ref: ref || cita.pago_ref || null,
    estado: cita.estado === "apartada" || revivida ? "pendiente" : cita.estado,
    apartada_hasta: null,
  });

  /* Si la base rechaza el renglón completo, lo único que de verdad
     importa es que quede marcada como pagada: un pago que entró y no
     se marca es un paciente al que se le vuelve a cobrar en la
     puerta. */
  if (fallo) {
    console.error("No pude marcar la cita como pagada:", fallo.message);
    const otra = await guarda({ pago_estado: "pagado", pago_en: new Date().toISOString() });
    if (otra) {
      await avisaALaDoctora(
        `Entró un pago y no pude marcarlo\n\n` +
          `${cita.nombre || "Paciente"} · ${agenda.fechaEnPalabras(cita.fecha)}\n` +
          `$${cuanto} ${divisa} · ref ${ref || "?"}\n\n` +
          `La base no lo aceptó: ${String(otra.message).slice(0, 200)}\n\n` +
          `El dinero sí entró. Márcala a mano.`
      ).catch(() => {});
      return { ya: false, hecho: false };
    }
  }

  if (revivida) {
    await avisaALaDoctora(
      `⚠️ Pagó tarde, revisa el horario\n\n` +
        `${cita.nombre || "Paciente"}\n` +
        `${agenda.fechaEnPalabras(cita.fecha)} a las ${agenda.horaEnPalabras(cita.hora)}\n\n` +
        `Ese horario ya se había liberado porque no pagó a tiempo, y ahora sí entró el pago. ` +
        `La cita volvió a quedar puesta, pero revisa que no se lo hayas dado a alguien más.`
    ).catch(() => {});
  }

  /* el dinero queda registrado, como cualquier otro cobro */
  await agenda
    .sbPost("pagos_v2", {
      paciente_id: cita.paciente_id || null,
      monto: cuanto,
      moneda: divisa,
      metodo: "Clip",
      origen: "paciente",
      concepto: `Anticipo de cita · ${agenda.fechaEnPalabras(cita.fecha)}`,
      fecha: agenda.hoyISO(),
      registrado_por: de === "regreso" ? "clip-regreso" : "clip-webhook",
    })
    .catch((e) => console.error("No pude registrar el pago:", e.message));

  const via = await confirmaAlPaciente(cita, { pagado: true, monto: cuanto, moneda: divisa }).catch(
    (e) => {
      console.error("No pude confirmarle al paciente:", e.message);
      return "no_se_pudo";
    }
  );
  await correoAlPaciente(cita, { pagado: true, monto: cuanto, moneda: divisa }).catch(() => {});
  await avisaCitaNueva(cita, { pagado: true, monto: cuanto, moneda: divisa, via }).catch(() => {});

  return { ya: false, hecho: true };
}
