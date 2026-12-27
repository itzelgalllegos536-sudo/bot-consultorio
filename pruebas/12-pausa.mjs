/* La pausa: cuando Isabella pregunta algo no deja tirado a nadie, y
   cuando la doctora toma la platica si se calla. */
import { montaMundo, mensajeDe, entra, entorno } from "./mundo.mjs";
import { getStore } from "./blobs-falsos.mjs";
entorno();
const st = getStore({ name: "chats" }), H = 36e5, A = Date.now();
const pon = (wa, x) => st.setJSON(`chat/${wa}`, { wa_id: wa, nombre: "Paciente", avisos: [], ultimoMensajePaciente: A - H, avisoNuevoEnviado: 1, pausado: true, pausadoEn: A - H, ...x });
const dame = (wa) => st.get(`chat/${wa}`, { type: "json" });
const isa = (pauso) => ({ de: "isabella", texto: "En un momento te contesto.", ts: A - H, pauso });
const hola = { de: "paciente", texto: "¿Hacen carillas?", ts: A - H - 1000 };
await pon("5216640000001", { mensajes: [hola, isa(["no_se"])], esperando: { pregunta: "¿Hacemos carillas?", desde: A - H } });
await pon("5216640000002", { mensajes: [hola, isa(["hablar_con_doctora"])] });
await pon("5216640000003", { mensajes: [hola, isa(["no_se"]), { de: "doctora", texto: "Yo te atiendo", ts: A - H }] });
await pon("5216640000004", { mensajes: [hola, isa(["no_se"])], pausadoPor: "doctora" });
await pon("5216640000005", { mensajes: [hola, isa(["no_se"]), { de: "isabella", texto: "Gracias por tu paciencia. En un momento te contestamos.", ts: A - 1000, inventado: true, pauso: ["en pausa"] }] });
const m = montaMundo({ semilla: {
  agenda_reglas_v2: [{ id: 1, hora_ini: "09:00", hora_fin: "18:00", sabado_hora_ini: "08:00", sabado_hora_fin: "16:00", sabado_ultima_cita: "14:00", duracion_default_min: 120 }],
  agenda_tipos_v2: [], config_v2: [], pacientes_v2: [], citas_v2: [], mensajes_v2: [], staff_v2: [] },
  guion: Array.from({ length: 6 }, () => ({ texto: "Con gusto." })) });
const { default: webhook } = await import("../netlify/functions/webhook.mjs");
let ok = 0, n = 0; const juzga = (c, q) => { n++; if (c) ok++; console.log(`${c ? " ok " : " MAL"} ${q}`); };
const llega = async (k) => { const x = m.alModelo.length; await entra(webhook, mensajeDe("521664000000" + k, "Quiero agendar una cita", "Paciente")); return m.alModelo.length > x; };
juzga(await llega(1), "con una pregunta pendiente, quien quiere agendar sí es atendido");
juzga(/PENDIENTE: ya le preguntaste/.test(m.alModelo.at(-1).system), "e Isabella sabe qué está pendiente");
const c = await dame("5216640000001");
juzga(!c.pausado && c.esperando?.pregunta, "la pregunta sigue abierta para la doctora");
juzga(!m.aPacientes.some((x) => /paciencia/.test(x.texto)), "sin el 'gracias por tu paciencia'");
juzga(!(await llega(2)), "si pidió hablar con la doctora, Isabella no se mete");
juzga(!(await llega(3)), "si la doctora ya le escribió, tampoco");
juzga(!(await llega(4)), "ni si la doctora la pausó");
juzga(await llega(5), "las que ya estaban atoradas se destraban solas");
console.log(`\n  ${ok}/${n}`);
process.exit(ok === n ? 0 : 1);
