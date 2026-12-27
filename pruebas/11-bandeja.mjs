/* La bandeja del portal: quien entra, que ve y que pasa al contestar. */
import { montaMundo, entorno } from "./mundo.mjs";
import { getStore } from "./blobs-falsos.mjs";
entorno();
const H = 3600e3, st = getStore({ name: "chats" });
const pon = (wa, x) => st.setJSON(`chat/${wa}`, { wa_id: wa, nombre: "Rubi J.", avisos: [], mensajes: [], ultimoMensajePaciente: Date.now() - H, ...x });
const dame = (wa) => st.get(`chat/${wa}`, { type: "json" });
await pon("5216645602556", { pausado: true, esperando: { pregunta: "¿Qué cita le pongo?", desde: Date.now() - H }, mensajes: [
  { de: "paciente", texto: "Hola", ts: 1 },
  { de: "isabella", texto: "Estos son los horarios", ts: 2, traza: [{ paso: "horarios_disponibles", con: { tipo: "Limpieza" }, resultado: '{"opciones":[{"fecha":"2026-12-28","hora":"16:00","cuando":"lunes 28 a las 4:00 pm"}]}' }] },
  { de: "isabella", texto: "En un momento te confirmo", ts: 3, traza: [{ paso: "registrar_aviso", con: { tipo: "no_se", detalle: "Pregunta por carillas" }, resultado: "Registrado." }], pauso: ["no_se"] }] });
await pon("5216641112222", { mensajes: [{ de: "paciente", texto: "x", ts: 1 }] });
await pon("5216643334444", { ultimoMensajePaciente: Date.now() - 30 * H, mensajes: [{ de: "paciente", texto: "x", ts: 1 }] });

const m = montaMundo({ semilla: { mensajes_v2: [], staff_v2: [{ id: 1, telefono: "5216647639146", activo: true }],
  perfiles_v2: [{ id: "itzel", rol: "dueña" }, { id: "karina", rol: "ortodoncista" }, { id: "fuera", rol: "sin_acceso" }] } });
const antes = globalThis.fetch;
globalThis.fetch = async (u, o = {}) => {
  if (!String(u).includes("/auth/v1/user")) return antes(u, o);
  const t = String(o.headers.Authorization).replace("Bearer ", "");
  return t.startsWith("t-") ? new Response(JSON.stringify({ id: t.slice(2) })) : new Response("{}", { status: 401 });
};
const { default: f } = await import("../netlify/functions/platicas.mjs");
const { default: mensaje } = await import("../netlify/functions/mensaje.mjs");
const llama = async (fn, quien, q = "", cuerpo) => {
  const r = await fn(new Request("https://x/api/platicas" + q, { method: cuerpo ? "POST" : "GET",
    headers: quien ? { authorization: "Bearer t-" + quien } : {}, body: cuerpo && JSON.stringify(cuerpo) }));
  return { s: r.status, d: await r.json() };
};
let ok = 0, n = 0;
const juzga = (c, q) => { n++; if (c) ok++; console.log(`${c ? " ok " : " MAL"} ${q}`); };

juzga((await llama(f)).s === 401, "sin sesión no entra nadie");
juzga((await llama(f, "karina")).s === 403, "otra doctora no ve estas pláticas");
juzga((await llama(f, "desconocido")).s === 401, "una cuenta sin perfil no entra");
juzga((await llama(mensaje, "desconocido", "", { telefono: "6641112222", texto: "hola" })).s === 401 && !m.aPacientes.length, "ni puede escribirle a un paciente");
let r = await llama(f, "itzel");
juzga(r.d.equipo[0] === "6647639146" && r.d.chats["5216645602556"].pregunta === "¿Qué cita le pongo?", "ve la pregunta pendiente y quién es del equipo");
r = await llama(f, "itzel", "?wa=5216645602556");
juzga(/Limpieza: lunes 28 a las 4:00 pm/.test(r.d.porques[0].porque[0]), "el porqué trae los horarios que de verdad encontró");
juzga(r.d.porques[1].porque.join("|") === "Te avisó: Pregunta por carillas|No tenía el dato", "y por qué te preguntó");
r = await llama(f, "itzel", "", { accion: "responder", wa: "5216645602556", texto: "Consulta de revisión, 200" });
let c = await dame("5216645602556");
juzga(r.s === 200 && m.aPacientes.at(-1).a === "5216645602556" && !c.pausado && !c.esperando, "contestas la pregunta: le llega e Isabella sigue");
juzga(m.base.tablas.get("mensajes_v2").at(-1).autor === "manual", "y queda en la bandeja como tuyo");
await llama(f, "itzel", "", { accion: "responder", wa: "5216641112222", texto: "Hola, soy la doctora" });
juzga((await dame("5216641112222")).pausado, "si te metes tú a platicar, Isabella se hace a un lado");
await llama(f, "itzel", "", { accion: "seguir", wa: "5216641112222" });
juzga(!(await dame("5216641112222")).pausado, "y vuelve cuando le dices");
const van = m.aPacientes.length;
r = await llama(f, "itzel", "", { accion: "responder", wa: "5216643334444", texto: "hola" });
juzga(r.s === 409 && m.aPacientes.length === van, "pasadas 24 horas lo dice y no finge que mandó");
r = await llama(mensaje, "itzel", "", { telefono: "664 111 2222", texto: "Desde la cita" });
juzga(r.d.como === "texto" && m.aPacientes.at(-1).a === "5216641112222" && m.base.tablas.get("mensajes_v2").at(-1).cuerpo === "Desde la cita", "escribirle desde la cita usa su plática abierta y queda copiado");
juzga(!m.base.rechazos.length, "sin columnas inventadas");
console.log(`\n  ${ok}/${n}`);
process.exit(ok === n ? 0 : 1);
