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
/* el guion se reparte segun se va pidiendo */
const guion = Array.from({ length: 2 }, () => ({ texto: "Con gusto." }));
const m = montaMundo({ semilla: {
  agenda_reglas_v2: [{ id: 1, hora_ini: "09:00", hora_fin: "18:00", sabado_hora_ini: "08:00", sabado_hora_fin: "16:00", sabado_ultima_cita: "14:00", duracion_default_min: 120 }],
  agenda_tipos_v2: [], config_v2: [], pacientes_v2: [], citas_v2: [], mensajes_v2: [], staff_v2: [{ id: 1, nombre: "Dra.", telefono: "5216647639146", activo: true, rol: "doctora" }], staff_log_v2: [] },
  guion });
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
/* "sigue tu": dos platicas del mismo telefono, la vieja en 52 */
const D = "5216647639146";
await pon("526640000006", { mensajes: [{ de: "isabella", texto: "Recordatorio", ts: A - 90 * H }], ultimoMensajePaciente: 0 });
await pon("5216640000006", { pausadoPor: "doctora", mensajes: [hola, isa(["no_se"]), { de: "paciente", texto: "Quiero agendar una cita de prueba", ts: A - 5000 },
  { de: "isabella", texto: "Gracias por tu paciencia. En un momento te contestamos.", ts: A - 1000, inventado: true, pauso: ["en pausa"] }] });
guion.push({ herramientas: [{ nombre: "reanudar", con: { telefono: "664 000 0006" } }] }, { texto: "¡Claro! Estos son los horarios." }, { texto: "Listo." });
await entra(webhook, mensajeDe(D, "sigue tú con 664 000 0006", "Dra."));
juzga(!(await dame("5216640000006")).pausado && !(await dame("526640000006")).pausado, "'sigue tú' despausa la plática viva, no una copia vieja");
juzga(m.aPacientes.at(-1)?.a === "5216640000006" && /horarios/.test(m.aPacientes.at(-1).texto), "y le contesta de una vez lo que había pedido");
const { loUltimo } = await import("../netlify/functions/lib/isabella.mjs");
const L = loUltimo([{ de: "paciente", texto: "para las 12 de la noche" }, { de: "isabella", texto: "A esa hora no tenemos servicio." },
  { de: "paciente", texto: "entonces el lunes" }, { de: "isabella", texto: "En un momento te contestamos.", inventado: true, pauso: ["en pausa"] }, { de: "paciente", texto: "quiero una cita de prueba" }]);
juzga(!/12 de la noche/.test(L) && /"entonces el lunes", "quiero una cita de prueba"/.test(L), "sólo contesta lo que falta: el horario que ya se dijo que no queda cerrado");
juzga(m.alModelo.some((x) => /CONTESTA ESTO: .*cita de prueba/.test(x.system || "")), "y así le llega al modelo");
const van = m.aPacientes.length;
guion.push({ herramientas: [{ nombre: "reanudar", con: { telefono: "664 000 0006" } }] }, { texto: "Listo." });
await entra(webhook, mensajeDe(D, "sigue tú con 664 000 0006", "Dra."));
juzga(m.aPacientes.length === van, "si ya no debía nada, no le escribe de más");
console.log(`\n  ${ok}/${n}`);
process.exit(ok === n ? 0 : 1);
