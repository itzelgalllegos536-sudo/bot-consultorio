/* La puerta de la pagina donde el paciente lee y firma. Es publica: solo
   abre con el codigo de 18 letras de su liga, y nada mas ensena lo suyo. */
import { paraFirmar, firma } from "./lib/consentimientos.mjs";

export const config = { path: "/api/firma" };
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Cache-Control": "no-store" };
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "Content-Type": "application/json", ...CORS } });

export default async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  try {
    if (req.method === "GET") return json(await paraFirmar(new URL(req.url).searchParams.get("c")));
    if (req.method !== "POST") return json({ error: "no" }, 405);
    const t = await req.text(); if (t.length > 450000) return json({ error: "firma" }, 413);
    const b = JSON.parse(t);
    const r = await firma(b.c, b, { ua: req.headers.get("user-agent") || "", ip: req.headers.get("x-nf-client-connection-ip") || "" });
    return json(r, r.error ? 400 : 200);
  } catch (e) { console.error("Firma:", e.message); return json({ error: "guardar" }, 500); }
};
