/* Lo que contestan los pacientes por mensaje de texto. Entra por la misma
   puerta que WhatsApp, asi Isabella les contesta igual y por donde le
   escribieron. En Twilio va esta direccion: /api/sms */
import { firmaTwilio, haySms } from "./lib/sms.mjs";
import { aFondo } from "./lib/cerebro.mjs";
import { procesar } from "./webhook.mjs";

export const config = { path: "/api/sms" };
const nada = () => new Response("<Response></Response>", { headers: { "Content-Type": "text/xml" } });

export default async (req, context) => {
  if (req.method !== "POST" || !haySms()) return nada();
  const p = Object.fromEntries(new URLSearchParams(await req.text())), url = process.env.URL_SMS || `${process.env.URL || new URL(req.url).origin}/api/sms`;
  if (!firmaTwilio(req, p, url)) return new Response("Firma inválida", { status: 401 });
  const de = String(p.From || "").replace(/\D/g, ""), texto = String(p.Body || "").trim();
  /* bajas y altas las contesta Twilio solo */
  if (!de || /^(stop|stopall|unsubscribe|cancel|end|quit|start|unstop|help)$/i.test(texto)) return nada();
  const cuerpo = { entry: [{ changes: [{ value: { metadata: { sms: true }, contacts: [{ wa_id: de, profile: { name: "" } }],
    messages: [{ from: de, id: p.MessageSid, timestamp: String(Math.floor(Date.now() / 1000)), type: "text", text: { body: texto || "[Mandó una foto por mensaje de texto]" } }] } }] }] };
  if (process.env.URL && !process.env.SIN_FONDO) try { await aFondo(req, "/api/atiende", JSON.stringify(cuerpo)); return nada(); } catch (e) { console.error("SMS a fondo:", e.message); }
  const t = procesar(cuerpo).catch((e) => console.error("SMS:", e)); if (context?.waitUntil) context.waitUntil(t); else await t;
  return nada();
};
