// Avisarle al paciente de una cita que la doctora agendo desde el portal.
//
// Por que existe: cuando el paciente agenda solo (por la pagina o por
// Isabella) la confirmacion le sale sola. Cuando la doctora lo agenda
// desde nuevo.html la cita se escribe directo en Supabase y ahi se
// acaba: al paciente no le llega nada, ni WhatsApp ni correo, y se
// presenta sin saber la direccion ni la tolerancia. El portal llama
// aqui despues de guardar y el paciente recibe lo mismo que si hubiera
// agendado solo.
//
// Va aparte de agendar.mjs a proposito: esa funcion es para el paciente
// y decide sola si avisa o no segun el anticipo. Aqui la decision ya la
// tomo la doctora, y lo unico que se hace es mandar el aviso de una
// cita que YA existe.
//
// Quien puede usarla: solo alguien con sesion abierta en el portal. El
// portal manda su token de Supabase y aqui se verifica contra Supabase.
// Sin eso cualquiera podria mandarle mensajes a los pacientes desde el
// numero del consultorio, porque el portal es publico.
//
// Variables en Netlify: las que ya usan mensaje.mjs y los avisos de
// cita (SB_URL, SB_KEY, WA_*, las del correo). Ninguna nueva.

import * as agenda from "./lib/agenda.mjs";
import { confirmaAlPaciente, correoAlPaciente } from "./lib/avisos-cita.mjs";

export const config = { path: "/api/avisar" };

const SB_URL = process.env.SB_URL || process.env.SUPABASE_URL;
const SB_KEY = process.env.SB_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;

/* El portal vive en otro dominio, asi que el navegador pide permiso
   antes de llamar aqui. */
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });

/* De verdad hay una sesion abierta del portal? Se lo preguntamos a
   Supabase: si el token no sirve, contesta 401 y aqui no se manda nada. */
async function quienEs(req) {
  const auth = req.headers.get("authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "").trim();
  if (!token || !SB_URL || !SB_KEY) return null;
  try {
    const r = await fetch(`${SB_URL}/auth/v1/user`, {
      headers: { apikey: SB_KEY, Authorization: `Bearer ${token}` },
    });
    if (!r.ok) return null;
    const u = await r.json();
    return u?.id ? u : null;
  } catch (e) {
    return null;
  }
}

export default async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  const quien = await quienEs(req);
  if (!quien) return json({ error: "Sesión no válida" }, 401);

  let b;
  try { b = await req.json(); } catch (e) { return json({ error: "Falta el cuerpo" }, 400); }

  const id = String(b.cita_id ?? "").trim();
  if (!id) return json({ error: "Falta la cita" }, 400);

  /* La cita se lee de la base, no del cuerpo de la peticion: el portal
     manda nada mas el id y aqui se sacan nombre, telefono, correo y el
     estado del pago como quedaron guardados. Asi el mensaje nunca dice
     algo distinto de lo que esta en la agenda. */
  let cita;
  try {
    const filas = await agenda.sbGet("citas_v2", `id=eq.${encodeURIComponent(id)}&limit=1`);
    cita = Array.isArray(filas) ? filas[0] : null;
  } catch (e) {
    console.error("No pude leer la cita:", e.message);
    return json({ hecho: false, error: "No pude leer la cita: " + e.message }, 500);
  }
  if (!cita) return json({ hecho: false, error: "Esa cita ya no está" }, 404);

  /* Cuando la doctora agenda desde el portal, la cita no lleva correo
     ni a veces telefono: esos viven en el expediente del paciente,
     que es a quien ella escogio. Sin esto el correo nunca saldria para
     sus propias citas, que es justo para lo que se hizo esta funcion.
     Lo de la cita manda; el expediente solo rellena lo que falte. */
  if (cita.paciente_id && (!cita.email || !cita.telefono)) {
    try {
      const [p] = await agenda.sbGet(
        "pacientes_v2",
        `id=eq.${encodeURIComponent(cita.paciente_id)}&select=nombre,apellidos,telefono,correo&limit=1`
      );
      if (p) {
        if (!cita.email && p.correo) cita.email = p.correo;
        if (!cita.telefono && p.telefono) cita.telefono = p.telefono;
        if (!cita.nombre) cita.nombre = agenda.nombreDe(p);
      }
    } catch (e) {
      console.error("No pude leer el expediente del paciente:", e.message);
    }
  }

  if (!cita.telefono && !cita.email)
    return json({ hecho: false, sin_contacto: true, whatsapp: null, correo: false });

  const opciones = {
    pagado: String(cita.pago_estado || "") === "pagado",
    monto: cita.pago_monto ?? null,
    moneda: cita.pago_moneda || "MXN",
  };

  /* Los dos avisos van por separado y ninguno espera al otro: el
     WhatsApp se puede caer porque la ventana de 24 horas esta cerrada
     y la plantilla de Meta no pego, y el correo porque el paciente no
     dejo correo. Que falle uno no es razon para quedarnos sin el otro,
     asi que cada uno se atrapa por su cuenta. */
  const [wa, correo] = await Promise.all([
    confirmaAlPaciente(cita, opciones).catch((e) => {
      console.error("No pude confirmarle al paciente:", e.message);
      return "no_se_pudo:" + String(e.message || e).slice(0, 160);
    }),
    correoAlPaciente(cita, opciones).catch((e) => {
      console.error("No pude mandarle el correo al paciente:", e.message);
      return false;
    }),
  ]);

  /* Se contesta que paso con cada canal, no un "ok" parejo: el portal
     necesita poder decirle a la doctora "no le llego por WhatsApp,
     escribele tu" en vez de dejarla creyendo que si llego. hecho queda
     en true si al paciente le llego por donde sea. */
  const waLlego = wa === "texto" || wa === "plantilla";
  return json({
    hecho: waLlego || Boolean(correo),
    whatsapp: wa,
    correo: Boolean(correo),
  });
};
