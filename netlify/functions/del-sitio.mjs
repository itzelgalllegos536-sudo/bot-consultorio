/* Lo que mandan por los formularios del sitio web. Llegaba nada mas por
   correo; ahora cae tambien en las solicitudes del portal y se le avisa
   a la doctora por WhatsApp. Es una puerta publica, como la pagina de
   citas: por eso todo se recorta, se revisa el telefono y hay tope. */
import { getStore } from "@netlify/blobs";
import * as agenda from "./lib/agenda.mjs";
import { avisaALaDoctora } from "./lib/avisos-cita.mjs";

export const config = { path: "/api/del-sitio" };
const POR_HORA = 15;
const corta = (v, n) => String(v || "").replace(/[\u0000-\u001f<>]+/g, " ").trim().slice(0, n);

export default async (req) => {
  const ok = () => new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });
  if (req.method !== "POST") return ok();
  try {
    const txt = await req.text(); if (txt.length > 4000) return ok();
    const b = JSON.parse(txt), nombre = corta(b.nombre, 80), tel = corta(b.telefono, 25), diez = agenda.diezDigitos(tel);
    if (nombre.length < 2 || !/^\d{10}$/.test(diez)) return ok();
    const st = getStore({ name: "sitio", consistency: "strong" }), k = `t/${new Date().toISOString().slice(0, 13)}`, l = (await st.get(k, { type: "json" })) || [];
    if (l.length >= POR_HORA || l.includes(diez)) return ok();
    await st.setJSON(k, [...l, diez]);
    const seguro = b.tipo === "verificacion-aseguranza", en = b.idioma === "en", dias = corta(b.dias, 120), men = corta(b.mensaje, 300);
    const motivo = [seguro ? "Verificar su aseguranza" : corta(b.motivo, 80) || "Cita", men].filter(Boolean).join(" · ");
    await agenda.sbPost("solicitudes_v2", { nombre, telefono: tel, email: corta(b.correo, 120) || null, motivo, horario_pref: dias || null, estado: "pendiente", idioma: en ? "en" : "es",
      ...(corta(b.seguro, 60) && !/^no$/i.test(corta(b.seguro, 60)) ? { tiene_seguro: true, aseguradora: corta(b.seguro, 60) } : {}) });
    await avisaALaDoctora(`🌐 Del sitio web\n${nombre} · ${tel}\n${motivo}${dias ? `\nPuede: ${dias}` : ""}${corta(b.seguro, 60) ? `\nAseguranza: ${corta(b.seguro, 60)}` : ""}${en ? "\nHabla inglés" : ""}\n\nEstá en tus solicitudes del portal.`);
  } catch (e) { console.error("Del sitio:", e.message); }
  return ok();
};
