// Mandar un mensaje al paciente DESDE EL PORTAL, sin abrir WhatsApp.
//
// El portal manda aquí el texto y el teléfono; esta función lo saca por
// el WhatsApp del consultorio, igual que Isabella. Si el paciente nos
// escribió en las últimas 24 horas va texto libre; si no, WhatsApp solo
// deja plantilla aprobada, y se usa la del recordatorio. Si no hay
// plantilla puesta, contesta que no se pudo y el portal te ofrece
// abrir WhatsApp a mano. Nunca se queda callada fingiendo que mandó.
//
// Quién puede usarla: solo alguien con sesión abierta en el portal. El
// portal manda su token de Supabase y aquí se verifica contra Supabase.
// Por eso NO hay contraseña escrita en el portal, que es público.
//
// Variables en Netlify (ya están todas menos ninguna nueva):
//   SB_URL, SB_KEY, WA_PHONE_ID, WA_TOKEN, WA_TEMPLATE_RECORDATORIO

import {
  leerChat, guardarChat, enviarTexto, enviarPlantilla, ventanaAbierta,
} from "./lib/comun.mjs";

export const config = { path: "/api/mensaje" };

const SB_URL = process.env.SB_URL || process.env.SUPABASE_URL;
const SB_KEY = process.env.SB_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;
const PLANTILLA = process.env.WA_TEMPLATE_RECORDATORIO || "";
const IDIOMA = process.env.WA_TEMPLATE_IDIOMA || "es_MX";
const IDIOMA_EN = process.env.WA_TEMPLATE_IDIOMA_EN || "en_US";

/* El portal vive en otro dominio, así que el navegador pide permiso
   antes de llamar aquí. */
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

/* ¿De verdad hay una sesión abierta del portal? Se lo preguntamos a
   Supabase: si el token no sirve, contesta 401 y aquí no se manda nada. */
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

/* 10 dígitos de México → 52##########; los de EE. UU. ya traen su 1. */
function waDe(tel) {
  const d = String(tel || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.length === 10) return "52" + d;
  if (d.length === 11 && d[0] === "1") return d;
  if (d.length === 12 && d.slice(0, 2) === "52") return d;
  return d;
}

export default async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  const quien = await quienEs(req);
  if (!quien) return json({ error: "Sesión no válida" }, 401);

  let b;
  try { b = await req.json(); } catch (e) { return json({ error: "Falta el cuerpo" }, 400); }

  const wa = waDe(b.wa || b.telefono);
  const texto = String(b.texto || "").trim();
  if (!wa) return json({ error: "Falta el teléfono" }, 400);
  if (!texto) return json({ error: "Escribe un mensaje" }, 400);

  try {
    const chat = await leerChat(wa);

    if (ventanaAbierta(chat)) {
      await enviarTexto(wa, texto);
      chat.mensajes.push({ de: "doctora", texto, ts: Date.now() });
      // Si la doctora escribe, Isabella se hace a un lado en ese chat
      chat.pausado = true;
      chat.actualizado = Date.now();
      await guardarChat(chat);
      return json({ ok: true, como: "texto" });
    }

    if (PLANTILLA) {
      const params = Array.isArray(b.parametros) && b.parametros.length
        ? b.parametros
        : [String(b.nombre || "").split(" ")[0] || "paciente", String(b.cuando || "")];
      await enviarPlantilla(wa, PLANTILLA, params, b.en ? IDIOMA_EN : IDIOMA);
      chat.mensajes.push({ de: "doctora", texto, ts: Date.now() });
      chat.actualizado = Date.now();
      await guardarChat(chat);
      return json({ ok: true, como: "plantilla" });
    }

    return json({
      ok: false,
      motivo: "ventana_cerrada",
      error: "Hace más de 24 horas que no te escribe y no hay plantilla aprobada. Ábrele WhatsApp.",
    }, 409);
  } catch (e) {
    console.error(e);
    return json({ ok: false, error: e.message }, 500);
  }
};
