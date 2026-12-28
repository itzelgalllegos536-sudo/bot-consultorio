/* Lo que el portal le pide: que formatos le tocan a una cita, y mandarlos. */
import { sesionDe, esDuena } from "./lib/sesion.mjs";
import * as agenda from "./lib/agenda.mjs";
import { creaLiga, docsDeCita, mandaLiga } from "./lib/consentimientos.mjs";
import { haySms } from "./lib/sms.mjs";

export const config = { path: "/api/consentimiento" };
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "Content-Type": "application/json", ...CORS } });
const uuid = (x) => /^[0-9a-f-]{36}$/i.test(String(x || ""));

export default async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  if (!esDuena(await sesionDe(req))) return json({ error: "Vuelve a entrar al portal" }, 401);
  let b; try { b = await req.json(); } catch { return json({ error: "Falta el cuerpo" }, 400); }
  try {
    const cita = uuid(b.cita_id) ? await agenda.citaPorId(b.cita_id) : null;
    const pid = cita?.paciente_id || b.paciente_id;
    if (!uuid(pid)) return json({ error: "Primero dale de alta su expediente" }, 400);
    if (cita && b.paciente_id && b.paciente_id !== cita.paciente_id) return json({ error: "Esa cita es de otro paciente" }, 400);
    const [paciente] = await agenda.sbGet("pacientes_v2", `id=eq.${pid}&limit=1`);
    if (!paciente) return json({ error: "No encontré al paciente" }, 404);
    if (b.accion === "propone") return json({ ok: true, sms: haySms(), canal: paciente.canal || "", correo: paciente.email || "", idioma: paciente.idioma === "en" ? "en" : "es", ...(cita ? await docsDeCita(cita, paciente) : { docs: [], sinFormato: [], yaFirmados: [] }) });
    const docs = (b.docs || []).slice(0, 6).map((d) => ({ clave: String(d.clave), nombre: String(d.nombre || "").slice(0, 120), diente: String(d.diente || "").slice(0, 60), tratamiento_id: uuid(d.tratamiento_id) ? d.tratamiento_id : null, plan_id: uuid(d.plan_id) ? d.plan_id : null }));
    const liga = await creaLiga({ paciente, cita, docs });
    return json(await mandaLiga({ liga, paciente, cita, por: b.por }));
  } catch (e) {
    console.error("Consentimiento:", e.message);
    const plantilla = /132001|does not exist/i.test(e.message);
    return json({ ok: false, error: plantilla ? "Hace más de 24 horas que no te escribe y Meta todavía no aprueba la plantilla. Mándalo por mensaje de texto o correo." : e.message }, plantilla ? 409 : 500);
  }
};
