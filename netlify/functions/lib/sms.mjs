import { createHmac, timingSafeEqual } from "node:crypto";
/* Mensaje de texto normal (SMS). Apagado hasta que en Netlify esten las
   tres de Twilio; mientras, el portal abre Mensajes con el texto listo.
   Va sin acentos y corto a proposito: con acentos caben 70 letras por
   mensaje en vez de 160, y cada pedazo se cobra. */
const SID = () => process.env.TWILIO_ACCOUNT_SID, TOK = () => process.env.TWILIO_AUTH_TOKEN;
const DE = () => process.env.TWILIO_SMS_NUMBER;
export const haySms = () => Boolean(SID() && TOK() && DE());
export const sinAcentos = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[¿¡]/g, "").replace(/[“”]/g, '"').replace(/[^\x20-\x7e\n]/g, "");

export async function mandaSms(telefono, texto) {
  if (!haySms()) throw new Error("Los mensajes de texto todavía no están conectados");
  const a = "+" + String(telefono).replace(/\D/g, "").replace(/^521(?=\d{10}$)/, "52");
  /* sin los asteriscos de WhatsApp ni emojis; a Mexico, ademas, sin acentos */
  const limpio = String(texto || "").replace(/\*([^*\n]+)\*/g, "$1").replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "").replace(/ +\n/g, "\n").trim();
  const de = DE(), c = new URLSearchParams({ To: a, Body: a.startsWith("+52") ? sinAcentos(limpio) : limpio });
  c.set(/^MG/.test(de) ? "MessagingServiceSid" : "From", de);
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${SID()}/Messages.json`, {
    method: "POST", body: c.toString(),
    headers: { Authorization: "Basic " + Buffer.from(`${SID()}:${TOK()}`).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.message || `SMS ${r.status}`);
  return d.sid;
}

/** ¿De verdad lo manda Twilio? */
export function firmaTwilio(req, params, url) {
  if (!TOK()) return false;
  const base = url + Object.keys(params).sort().map((k) => k + params[k]).join("");
  const buena = Buffer.from(createHmac("sha1", TOK()).update(base, "utf8").digest("base64")), suya = Buffer.from(req.headers.get("x-twilio-signature") || "");
  return buena.length === suya.length && timingSafeEqual(buena, suya);
}
