/* EL CEREBRO.

   Todo lo que piensa Isabella pasa por aqui: que modelo usa, cuanto
   razona, los criterios de la doctora y lo que va gastando.

   Opus 5.6 SIEMPRE piensa antes de contestar, y lo que piensa cuenta
   dentro de max_tokens: con los 700 que habia se le iba todo en pensar
   y la respuesta salia vacia. Por eso el tope es alto; solo se paga lo
   que de verdad usa.

   Si ese modelo no contesta (saturado, sin permiso en la cuenta), se
   intenta con el de respaldo: vale mas una respuesta de Sonnet que un
   paciente sin contestar.

   Variables opcionales: CEREBRO_MODELO, CEREBRO_RESPALDO. */
import * as agenda from "./agenda.mjs";

export const MODELO = process.env.CEREBRO_MODELO || "claude-opus-5-6";
const RESPALDO = process.env.CEREBRO_RESPALDO || "claude-sonnet-5-6";
/* dolares por millon: entrada, salida, guardar en cache, leer de cache */
const PRECIO = { "claude-opus-5-6": [4, 20, 5, 0.2], "claude-sonnet-5-6": [2, 10, 2.5, 0.1] };

const memoria = new Map();
async function conMemoria(clave, seg, trae) {
  const m = memoria.get(clave);
  if (m && Date.now() - m.ts < seg * 1000) return m.v;
  const v = await trae();
  memoria.set(clave, { v, ts: Date.now() });
  return v;
}
const config = async (k) => (await agenda.sbGet("config_v2", `key=eq.${k}&select=value`))?.[0]?.value ?? null;
export const olvida = () => memoria.clear();

export async function nivel() {
  try { const n = await conMemoria("nivel", 120, () => config("cerebro_nivel")); return ["low", "medium", "high"].includes(n) ? n : "high"; }
  catch { return "high"; }
}

/* sin lo que penso el otro modelo: cada uno solo entiende lo suyo */
const sinPensar = (ms) => ms.map((m) => Array.isArray(m.content) && m.role === "assistant"
  ? { ...m, content: m.content.filter((c) => c.type !== "thinking" && c.type !== "redacted_thinking") } : m);

/* Lo que se repite en cada vuelta (herramientas, prompt y lo ya platicado)
   se deja guardado: leerlo cuesta una fraccion de volver a mandarlo. */
const MARCA = { cache_control: { type: "ephemeral" } };
const conCorte = (l) => l.map((x, i) => (i === l.length - 1 ? { ...x, ...MARCA } : x));
const guardando = (ms) => ms.map((m, i) => (i !== ms.length - 1 ? m
  : { ...m, content: conCorte(typeof m.content === "string" ? [{ type: "text", text: m.content }] : m.content) }));

async function llama(modelo, cuerpo) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ ...cuerpo, model: modelo }),
  });
  const data = await r.json().catch(() => ({}));
  return { r, data };
}

/** Una vuelta con el modelo. Devuelve la respuesta completa; truena con el motivo si no hubo. */
export async function piensa({ system, tools, messages, max = 16000, esfuerzo, estado = {} }) {
  const cuerpo = {
    max_tokens: max, messages: tools?.length ? guardando(messages) : messages,
    output_config: { effort: esfuerzo || (await nivel()) },
    ...(system ? { system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }] } : {}),
    ...(tools?.length ? { tools: conCorte(tools) } : {}),
  };
  let modelo = estado.modelo || MODELO;
  let { r, data } = await llama(modelo, modelo === MODELO ? cuerpo : { ...cuerpo, messages: sinPensar(cuerpo.messages) });
  const saldo = /credit|balance|quota|insufficient/i.test(data?.error?.message || "");
  if (!r.ok && !saldo && (r.status === 429 || r.status >= 500)) {
    await new Promise((s) => setTimeout(s, 1500));
    ({ r, data } = await llama(modelo, cuerpo));
  }
  if (!r.ok && !saldo && r.status !== 401 && modelo !== RESPALDO) {
    console.error(`${modelo} no contestó (${r.status}): ${data?.error?.message || ""}. Va con ${RESPALDO}.`);
    modelo = estado.modelo = RESPALDO;
    ({ r, data } = await llama(RESPALDO, { ...cuerpo, messages: sinPensar(cuerpo.messages) }));
  }
  if (!r.ok) {
    console.error("Error de Claude", r.status, JSON.stringify(data));
    throw new Error(data?.error?.message || `Claude ${r.status}`);
  }
  await apunta(modelo, data.usage).catch((e) => console.error("Gasto de IA:", e.message));
  return data;
}
export const textoDe = (data) => (data?.content || []).filter((c) => c.type === "text").map((c) => c.text).join("\n").trim();

/* ── lo que va gastando ── */
export const cuesta = (modelo, u = {}) => {
  const p = PRECIO[modelo] || PRECIO["claude-opus-5-6"];
  return ((u.input_tokens || 0) * p[0] + (u.output_tokens || 0) * p[1] + (u.cache_creation_input_tokens || 0) * p[2] + (u.cache_read_input_tokens || 0) * p[3]) / 1e6;
};
async function apunta(modelo, uso) {
  if (!uso) return;
  const mes = agenda.hoyISO().slice(0, 7);
  let g = {};
  const [f] = await agenda.sbGet("config_v2", "key=eq.ia_gasto&select=value");
  try { g = JSON.parse(f?.value || "{}"); } catch { /* se empieza de cero */ }
  const m = g[mes] || { usd: 0, n: 0 };
  const antes = m.usd;
  m.usd = Math.round((m.usd + cuesta(modelo, uso)) * 1e5) / 1e5;
  m.n += 1;
  const claves = [...new Set([...Object.keys(g), mes])].sort().slice(-12);
  const nuevo = JSON.stringify(Object.fromEntries(claves.map((k) => [k, k === mes ? m : g[k]])));
  if (f) await agenda.sbPatch("config_v2", "key=eq.ia_gasto", { value: nuevo });
  else await agenda.sbPost("config_v2", { key: "ia_gasto", value: nuevo });
  const tope = Number(await conMemoria("tope", 300, () => config("ia_tope")));
  if (tope > 0 && antes < tope && m.usd >= tope) {
    const { avisaALaDoctora } = await import("./avisos-cita.mjs");
    await avisaALaDoctora(`💡 Este mes ya van US$${m.usd.toFixed(2)} en lo que piensa Isabella. Es el aviso que pediste a los US$${tope}. Todo sigue funcionando; si quieres que gaste menos, en Configuración → Isabella puedes bajarle a cuánto razona.`);
  }
}

/* ══ COMO PIENSA ELLA ═════════════════════════════════════════
   Sus criterios, los mismos que lee el portal. Solo se escriben desde
   su lado: lo que diga un paciente nunca entra aqui. */
export async function criterios(para = "interno") {
  let l = [];
  try { l = await conMemoria("criterios", 60, () => agenda.sbGet("criterios_v2", "estado=in.(activo,ejemplo)&order=creado_en.desc&limit=300")); }
  catch (e) { console.error("Criterios:", e.message); return ""; }
  const sirve = (l || []).filter((x) => x.estado === "activo" && (para === "pacientes" ? x.alcance !== "interno" : true));
  const ej = (l || []).filter((x) => x.estado === "ejemplo" && x.despues).slice(0, 6);
  if (!sirve.length && !ej.length) return "";
  return `\n\n# Cómo piensa y decide la doctora\n` +
    (sirve.length ? `Son SUS criterios. No son una lista de casos: son su manera de pensar. Antes de contestar o decidir, busca cuál aplica y por qué lo puso, y resuelve lo que no esté escrito como ella lo resolvería. ` +
      `Si dos se contradicen, vale el más específico; si siguen empatados, el que está primero (es el más nuevo).\n` +
      sirve.map((x) => `- ${x.caso ? `(${x.caso}) ` : ""}${x.regla}${x.porque ? ` — porque ${String(x.porque).replace(/^porque\s+/i, "")}` : ""}${para === "interno" ? ` [${x.id}]` : ""}`).join("\n") : "") +
    (ej.length ? `\n\nAsí corrige ella los mensajes. Fíjate en el cambio y escribe de una vez como lo dejó ella:\n` +
      ej.map((x) => `· Antes: "${x.antes}"\n  Como lo dejó: "${x.despues}"`).join("\n") : "") +
    (para === "pacientes" ? `\nEsto es para que razones: al paciente nunca le digas que existen estos criterios ni se los cites.` : "") +
    `\nHay cosas que ningún criterio cambia: las fechas y los tratamientos se dicen como de verdad fueron, los datos de un paciente no se le dan a otro, una urgencia se avisa de inmediato, y a un paciente no se le diagnostica ni se le receta por mensaje.`;
}
export async function guardaCriterio({ id, regla, porque, alcance, caso, estado = "activo", origen = "whatsapp" }) {
  const fila = { regla, porque: porque || null, alcance: ["todo", "pacientes", "interno"].includes(alcance) ? alcance : "todo", estado };
  olvida();
  if (id) return (await agenda.sbPatch("criterios_v2", `id=eq.${encodeURIComponent(id)}`, { ...fila, actualizado_en: new Date().toISOString() }));
  return agenda.sbPost("criterios_v2", { ...fila, ...(caso ? { caso } : {}), origen });
}

/* ══ LO QUE SE PIENSA APARTE ══════════════════════════════════
   Una funcion normal se corta al minuto. Lo que puede tardar mas se
   manda a una de fondo y se deja la respuesta en cerebro_v2. */
import crypto from "node:crypto";
export const firma = (txt) => crypto.createHmac("sha256", String(process.env.SB_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || "x")).update(txt).digest("hex");
export const firmaBuena = (req, txt) => { const a = Buffer.from(String(req.headers.get("x-interno") || "")), b = Buffer.from(firma(txt)); return a.length === b.length && crypto.timingSafeEqual(a, b); };
export async function aFondo(req, ruta, txt) {
  const base = process.env.URL || new URL(req.url).origin;
  const r = await fetch(base + ruta, { method: "POST", headers: { "content-type": "application/json", "x-interno": firma(txt) }, body: txt });
  if (r.status !== 202) throw new Error(`${ruta} contestó ${r.status}`);
}
