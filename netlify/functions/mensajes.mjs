// La vuelta de los mensajes programados. Corre cada hora y hace dos cosas:
//
//   1. Manda por WhatsApp lo que ya tocaba: el mensaje después de la cita
//      y cualquier otro que el portal haya dejado programado.
//   2. Le avisa por correo al especialista de las citas que todavía no
//      le hemos avisado.
//
// Nunca se queda callada fingiendo que mandó: lo que no sale queda
// marcado con el motivo.

import { leerChat, guardarChat, enviarTexto, ventanaAbierta } from "./lib/comun.mjs";
import { respaldaPlaticas } from "./lib/respaldo-platicas.mjs";
import * as agenda from "./lib/agenda.mjs";
import { destinoWa } from "./lib/telefono.mjs";
import { copiaEnSuBase } from "./lib/espejo.mjs";
import { deAyer } from "./lib/listas.mjs";
import { automaticos } from "./lib/consentimientos.mjs";
import { PLANTILLA_CUIDADO, mandaEsta, textoPlantilla } from "./lib/plantillas.mjs";
import { sb, sbPatch, mandaCorreo, correoDeCita, fechaLarga, hora12 } from "./lib/correos.mjs";

// Una funcion programada NO puede llevar path propio: Netlify lo rechaza.
export const config = { schedule: "7 * * * *" };

const json = (d, s = 200) =>
  new Response(JSON.stringify(d), { status: s, headers: { "Content-Type": "application/json" } });

function textoDespues(cita) {
  const n = String(cita.nombre || "").split(" ")[0];
  return `Hola ${n}, gracias por venir hoy \u{1F9B7}\n\n`
    + `Cualquier molestia o duda con lo que te hicimos, escríbenos por aquí y te orientamos.\n\n`
    + `Si te gustó la atención, nos ayudaría mucho que nos dejes tu reseña.`;
}

export default async (req) => {
  const url = new URL(req.url);
  if (process.env.CRON_SECRET && url.searchParams.get("clave") !== process.env.CRON_SECRET
      && req.headers.get("x-nf-event") !== "schedule") {
    return json({ error: "Clave incorrecta" }, 401);
  }

  const ahora = new Date().toISOString();
  const hecho = { whatsapp: [], correos: [] };

  /* ─── 1. los mensajes que ya tocaban ─── */
  try {
    const pend = await sb("mensajes_prog_v2",
      `estado=eq.programado&cuando=lte.${ahora}&order=cuando.asc&limit=40`);

    for (const m of pend) {
      try {
        const [cita] = await sb("citas_v2", `id=eq.${m.cita_id}&limit=1`);
        if (!cita) {
          await sbPatch("mensajes_prog_v2", `id=eq.${m.id}`,
            { estado: "falló", detalle: "la cita ya no está" });
          continue;
        }
        if (cita.estado === "cancelada") {
          await sbPatch("mensajes_prog_v2", `id=eq.${m.id}`,
            { estado: "apagado", detalle: "la cita se canceló" });
          continue;
        }

        const wa = await destinoWa(cita.telefono);
        const texto = m.texto || (m.tipo === "despues" ? textoDespues(cita) : null);
        if (!wa || !texto) {
          await sbPatch("mensajes_prog_v2", `id=eq.${m.id}`,
            { estado: "falló", detalle: !wa ? "sin teléfono" : "sin texto" });
          continue;
        }

        const chat = await leerChat(wa);
        if (!ventanaAbierta(chat)) {
          /* WhatsApp solo deja plantilla fuera de 24 h, y para este
             mensaje no hay una aprobada: se deja dicho, no se finge. */
          await sbPatch("mensajes_prog_v2", `id=eq.${m.id}`,
            { estado: "falló", detalle: "pasaron más de 24 h desde su último mensaje" });
          hecho.whatsapp.push({ cita: cita.id, estado: "ventana cerrada" });
          continue;
        }

        await enviarTexto(wa, texto);
        chat.mensajes.push({ de: "isabella", texto, ts: Date.now() });
        chat.actualizado = Date.now();
        await guardarChat(chat);
        await sbPatch("mensajes_prog_v2", `id=eq.${m.id}`,
          { estado: "enviado", enviado_en: new Date().toISOString(), texto });
        hecho.whatsapp.push({ cita: cita.id, estado: "enviado" });
      } catch (e) {
        console.error("mensaje", m.id, e);
        await sbPatch("mensajes_prog_v2", `id=eq.${m.id}`,
          { estado: "falló", detalle: String(e.message).slice(0, 200) }).catch(() => {});
      }
    }
  } catch (e) {
    console.error("no pude leer los mensajes programados", e);
  }

  /* ─── 2. los avisos de cita al especialista ─── */
  try {
    const hoy = agenda.hoyISO();
    const citas = await sb("citas_v2",
      `especialista_id=not.is.null&esp_avisado_en=is.null&fecha=gte.${hoy}&limit=40`);

    for (const c of citas) {
      try {
        const [esp] = await sb("especialistas_v2", `id=eq.${c.especialista_id}&limit=1`);
        if (!esp || !esp.email || esp.avisa_citas === false) {
          await sbPatch("citas_v2", `id=eq.${c.id}`, { esp_avisado_en: new Date().toISOString() });
          continue;
        }
        let paciente = c.nombre;
        if (c.paciente_id) {
          const [p] = await sb("pacientes_v2", `id=eq.${c.paciente_id}&select=nombre,apellidos&limit=1`);
          if (p) paciente = [p.nombre, p.apellidos].filter(Boolean).join(" ");
        }
        const { asunto, html } = correoDeCita(esp, c, paciente);
        await mandaCorreo({ para: esp.email, asunto, html });
        await sbPatch("citas_v2", `id=eq.${c.id}`, { esp_avisado_en: new Date().toISOString() });
        hecho.correos.push({ cita: c.id, para: esp.nombre, estado: "enviado" });
      } catch (e) {
        console.error("aviso de cita", c.id, e);
        hecho.correos.push({ cita: c.id, estado: "no salió", error: e.message });
      }
    }
  } catch (e) {
    console.error("no pude leer las citas con especialista", e);
  }

  /* ─── 3. cómo sigue, al día siguiente ───
     A quien ayer se le hizo una extracción, cirugía o endodoncia. Entre
     las 10 y las 6: antes o después molesta. Una sola vez. */
  try {
    const hora = Math.floor(agenda.minutosDeAhora() / 60) % 24;
    const [c] = await sb("config_v2", "key=eq.cuidado_activo&select=value&limit=1");
    if (hora >= 10 && hora < 18 && c?.value !== "0") {
      for (const { p, l, fecha } of await deAyer()) {
        const en = p.idioma === "en", wa = await destinoWa(p.telefono), n = p.nombre_corto || String(p.nombre || "").split(" ")[0];
        const tema = `${en ? "your" : "su"} ${en ? "treatment" : String(l[0].nombre).toLowerCase()}`, texto = textoPlantilla("cuidado", n, tema, en);
        const deja = (d) => agenda.sbPost("mensajes_prog_v2", { paciente_id: p.id, tipo: "cuidado", cuando: new Date().toISOString(), creado_en: new Date().toISOString(), texto, ...d });
        if (!wa) { await deja({ estado: "falló", detalle: "sin teléfono" }); continue; }
        try {
          const chat = await leerChat(wa);
          if (ventanaAbierta(chat)) await enviarTexto(wa, texto); else await mandaEsta(wa, PLANTILLA_CUIDADO, [n, tema], en);
          chat.mensajes.push({ de: "isabella", texto, ts: Date.now() });
          chat.cuidado = { que: l.map((t) => t.nombre).join(", "), fecha, ts: Date.now() };
          await guardarChat(chat);
          await copiaEnSuBase(wa, chat.nombre || n, "saliente", texto, p.id, "sistema");
          await deja({ estado: "enviado", enviado_en: new Date().toISOString() });
          hecho.whatsapp.push({ paciente: p.id, estado: "cómo sigue" });
        } catch (e) { await deja({ estado: "falló", detalle: String(e.message).slice(0, 200) }).catch(() => {}); }
      }
    }
  } catch (e) { console.error("cómo sigue:", e.message); }

  /* ─── los consentimientos de las citas que vienen ─── */
  try { hecho.consentimientos = await automaticos(); } catch (e) { console.error("consentimientos:", e.message); }

  /* ─── 4. las aseguranzas que ya cambiaron de año ─── */
  try { await agenda.sbPost("rpc/seguros_renueva", {}); } catch (e) { console.error("año de las aseguranzas:", e.message); }

  /* ── y de una vez, la historia vieja ──────────────────────
     Pasa las platicas que ya existian del almacen a mensajes_v2.
     Se hace UNA sola vez: la propia funcion lleva la marca y se
     salta sola en las vueltas siguientes. Va al final para que, si
     tarda o truena, no estorbe lo de arriba, que es lo que de
     verdad tiene hora. */
  try {
    const r = await respaldaPlaticas();
    if (!r.saltado) {
      hecho.respaldo = r;
      console.log("Respaldo de pláticas a mensajes_v2:", JSON.stringify(r));
    }
  } catch (e) {
    console.error("no pude respaldar las pláticas:", e.message);
  }

  return json({ ok: true, ...hecho });
};
