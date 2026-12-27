/* Cuanto arrastra cada llamada al modelo, en tokens fijos.
   Se mide importando lo real, no recortando el archivo. */
process.env.SB_URL = "https://x.supabase.co"; process.env.SB_KEY = "x";
const { SYSTEM_PROMPT } = await import("../netlify/functions/lib/conocimiento.mjs");
const { TOOLS_DOCTORA, promptDoctora } = await import("../netlify/functions/lib/doctora.mjs");
const isa = await import("../netlify/functions/lib/isabella.mjs");

/* las TOOLS de la paciente no se exportan: se sacan del archivo */
const src = (await import("fs")).readFileSync("netlify/functions/lib/isabella.mjs", "utf8");
const i = src.indexOf("const TOOLS = ["), j = src.indexOf("\n];", i);
const herrPac = src.slice(i, j + 2).length;

const reglas = { hora_ini:"09:00", hora_fin:"18:30", sabado_hora_ini:"08:00",
  sabado_hora_fin:"16:00", sabado_ultima_cita:"14:00", duracion_default_min:120 };
const pDoc = promptDoctora({ nombre:"Dra. Itzel", puede:null }, reglas, []);
const herrDoc = JSON.stringify(TOOLS_DOCTORA).length;

const tok = (c) => Math.round(c / 3.5);
const fila = (q,c) => console.log(`  ${q.padEnd(32)} ${String(c).padStart(8)} ${String(tok(c)).padStart(8)}`);
console.log("                                   caracteres  ~tokens");
fila("prompt de la paciente", SYSTEM_PROMPT.length);
fila("herramientas de la paciente", herrPac);
fila("prompt de la doctora", pDoc.length);
fila("herramientas de la doctora", herrDoc);
const pac = tok(SYSTEM_PROMPT.length + herrPac), doc = tok(pDoc.length + herrDoc);
console.log(`\n  FIJO en CADA llamada:   paciente ~${pac.toLocaleString()}   doctora ~${doc.toLocaleString()}`);
console.log(`  Un solo mensaje puede dar hasta 8 vueltas:`);
console.log(`     paciente: hasta ~${(pac*8).toLocaleString()} tokens de entrada`);
console.log(`     doctora:  hasta ~${(doc*8).toLocaleString()} tokens de entrada`);
console.log(`\n  Con el corte de cache puesto, la 1a vuelta los guarda y las\n  7 siguientes los leen a una fracción del precio.`);

/* ── y que el corte de cache de verdad vaya puesto ── */
const crudos = [];
const fetchReal = globalThis.fetch;
const { montaMundo, mensajeDe, entra, entorno } = await import("./mundo.mjs");
entorno();
const m = montaMundo({ semilla: {
  agenda_reglas_v2:[{id:1,hora_ini:"09:00",hora_fin:"18:30",duracion_default_min:120}],
  agenda_tipos_v2:[], config_v2:[], pacientes_v2:[], citas_v2:[], mensajes_v2:[], staff_v2:[] },
  guion: [{ texto: "hola" }] });
const envuelto = globalThis.fetch;
globalThis.fetch = async (url, op = {}) => {
  if (String(url).includes("api.anthropic.com")) crudos.push(JSON.parse(op.body || "{}"));
  return envuelto(url, op);
};
const { default: webhook } = await import("../netlify/functions/webhook.mjs");
await entra(webhook, mensajeDe("5216640000001", "hola"));

const pedido = crudos[0];
const bloque = Array.isArray(pedido?.system) ? pedido.system[0] : null;
console.log("\n  ── comprobación en una llamada real ──");
console.log("   system va en bloques:          ", Array.isArray(pedido?.system));
console.log("   lleva el corte de cache:       ", bloque?.cache_control?.type === "ephemeral");
console.log("   y el texto sigue completo:     ", (bloque?.text || "").length, "caracteres");
console.log("   herramientas que entran al cache:", (pedido?.tools || []).length);
