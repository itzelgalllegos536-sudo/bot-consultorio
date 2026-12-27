/* Primera corrida: no finge nada, solo APUNTA a donde sale el
   webhook. Asi el falso Supabase se construye con lo que de verdad
   pide, no con lo que yo suponga que pide. */
const salidas = [];
globalThis.fetch = async (url, opciones = {}) => {
  const u = String(url);
  salidas.push({ metodo: opciones.method || "GET", url: u.slice(0, 160) });
  return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
};

process.env.SB_URL = "https://falso.supabase.co";
process.env.SB_KEY = "falsa";
process.env.WA_PHONE_ID = "000";
process.env.WA_TOKEN = "falso";
process.env.ANTHROPIC_API_KEY = "falsa";
process.env.DOCTORA_WA = "5216647639146";

const { default: webhook } = await import("../netlify/functions/webhook.mjs");

const cuerpo = {
  entry: [{ changes: [{ value: {
    metadata: { phone_number_id: "000" },
    contacts: [{ profile: { name: "Rubi J." }, wa_id: "5216645602556" }],
    messages: [{ from: "5216645602556", id: "wamid.PRUEBA1", timestamp: String(Math.floor(Date.now()/1000)),
                 type: "text", text: { body: "Hola! Si, quiero agendar una cita" } }],
  } }] }],
};
const req = new Request("https://x/api/webhook", {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo),
});
/* Netlify le pasa un context con waitUntil: el webhook contesta 200
   de inmediato y procesa por detras. Sin esto truena, y de paso hay
   que ESPERAR esa promesa o la prueba termina antes que el trabajo. */
let trabajo = Promise.resolve();
const res = await webhook(req, { waitUntil: (p) => { trabajo = p; } });
await trabajo;
console.log("el webhook contestó:", res?.status);
console.log("\n═══ a dónde salió ═══");
for (const s of salidas) console.log(` ${s.metodo.padEnd(5)} ${s.url}`);
