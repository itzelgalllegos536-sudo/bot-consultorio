/* LA DOCTORA CONTESTA Y LA RESPUESTA LLEGA SOLA.
   Rubi quedó esperando. La doctora contesta por su WhatsApp, sin
   decir a quién. Isabella tiene que llevárselo a Rubi, quitar la
   pausa y cerrar el pendiente, sin que nadie se lo pida. */
import { montaMundo, mensajeDe, entra, entorno } from "./mundo.mjs";
import { getStore } from "./blobs-falsos.mjs";
entorno();

const DOCTORA = "5216647639146";
const SEMILLA = {
  agenda_reglas_v2: [{ id:1, hora_ini:"09:00", hora_fin:"18:30", sabado_hora_ini:"08:00",
    sabado_hora_fin:"16:00", sabado_ultima_cita:"14:00", duracion_default_min:120, aprobar_antes:true }],
  agenda_tipos_v2: [], config_v2: [], pacientes_v2: [], citas_v2: [], mensajes_v2: [],
  staff_v2: [{ id:1, nombre:"Dra. Itzel", telefono:DOCTORA, activo:true, rol:"doctora" }],
  staff_log_v2: [],
};

/* Rubi ya esta esperando desde hace rato */
const ANTES = Date.now() - 3 * 3600e3;
await getStore({name:"chats"}).setJSON("chat/5216645602556", {
  wa_id:"5216645602556", nombre:"Rubi J.", pausado:true, pausadoEn:ANTES,
  /* WhatsApp solo deja escribirle a alguien dentro de 24 h de su
     ultimo mensaje: sin este dato la ventana sale cerrada */
  ultimoMensajePaciente: ANTES,
  esperando:{ pregunta:"Rubi quiere agendar, ¿qué le ofrezco y a qué hora la meto?", desde:ANTES, dijo:"Hola! Si, quiero agendar una cita" },
  mensajes:[{de:"paciente", texto:"Hola! Si, quiero agendar una cita", ts:ANTES}],
});

const m = montaMundo({ semilla: SEMILLA, guion: [
  /* el modelo ve el pendiente en su contexto y usa la herramienta */
  { herramientas: [{ nombre:"contestar_al_que_espera", con: {
      telefono:"6645602556",
      texto:"¡Claro que sí! 🙂 Te puedo dar el lunes a la 1:30 para tu limpieza. ¿Te late?" } }] },
  /* '¿Te late?' no pasa: el corrector lo reescribe */
  { texto:"¡Claro que sí! Tenemos disponible el lunes a la 1:30 para tu limpieza. ¿Te gustaría agendar una cita?" },
  { texto: "Listo, ya le dije a Rubi." },
]});

const { default: webhook } = await import("../netlify/functions/webhook.mjs");
await entra(webhook, mensajeDe(DOCTORA, "el lunes a la 1:30, limpieza", "Dra. Itzel"));
const sinPermiso = m.aPacientes.length;
await entra(webhook, mensajeDe(DOCTORA, "sí", "Dra. Itzel"));

const bien = [], mal = [];
const juzga = (c,q) => (c?bien:mal).push(q);
const pedido = m.alModelo[0];
const contexto = pedido?.system || "";

juzga(/Quién está esperando/.test(contexto), "el contexto de la doctora trae a quien espera");
juzga(/Rubi/.test(contexto), "con su nombre");
juzga(/hace 3 h/.test(contexto), "y desde hace cuánto");
juzga(sinPermiso === 0, "no le llega nada antes de su sí");
juzga(m.aPacientes.some(x=>x.a==="5216645602556"), "a Rubi le llegó la respuesta con su sí");
juzga(/lunes a la 1:30/.test(m.aPacientes.map(x=>x.texto).join("")), "con el dato que dio la doctora");
const chat = await getStore({name:"chats"}).get("chat/5216645602556", {type:"json"});
juzga(chat?.pausado === false, "la pausa se quitó");
juzga(!chat?.esperando, "el pendiente se cerró");
juzga((m.base.tablas.get("mensajes_v2")||[]).some(x=>x.direccion==="saliente"), "quedó copiado en mensajes_v2");

console.log("── lo que le llegó a Rubi ──");
for (const x of m.aPacientes) console.log(`   "${x.texto}"`);
console.log("\n── el pedazo del contexto que lo hizo posible ──");
console.log((contexto.match(/# Quién está esperando[\s\S]{0,230}/)||[""])[0].split("\n").map(l=>"   "+l).join("\n"));
/* y el caso contrario: si ya pasaron mas de 24 h, NO debe mandar */
const { montaMundo: monta2 } = await import("./mundo.mjs");
await getStore({name:"chats"}).setJSON("chat/5216649998877", {
  wa_id:"5216649998877", nombre:"Vieja", pausado:true, pausadoEn:0,
  ultimoMensajePaciente: Date.now() - 30*3600e3,
  esperando:{ pregunta:"¿que le digo?", desde:Date.now()-30*3600e3, dijo:"hola" },
  mensajes:[{de:"paciente", texto:"hola", ts:Date.now()-30*3600e3}],
});
const m2 = monta2({ semilla: SEMILLA, guion:[
  { herramientas:[{ nombre:"contestar_al_que_espera", con:{ telefono:"6649998877", texto:"ahi te va" }}] },
  { texto:"No se lo pude mandar." },
]});
await entra(webhook, mensajeDe(DOCTORA, "dile que si", "Dra. Itzel"));
const vieja = await getStore({name:"chats"}).get("chat/5216649998877", {type:"json"});
juzga(!m2.aPacientes.some(x=>x.a==="5216649998877"), "fuera de 24 h NO le manda nada");
juzga(vieja?.pausado === true, "y no le quita la pausa por error");

console.log("\n── veredicto ──");
for (const q of bien) console.log("   ok   "+q);
for (const q of mal)  console.log("   MAL  "+q);
console.log(`\n   ${bien.length}/${bien.length+mal.length}`);
process.exit(mal.length?1:0);
