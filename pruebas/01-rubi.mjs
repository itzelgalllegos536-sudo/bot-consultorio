/* LA CONVERSACION DE RUBI, ACTUADA.
   "Hola! Si, quiero agendar una cita" y el modelo no sabe que
   ofrecer. Lo que NO debe pasar: que la paciente se quede sin
   respuesta. Lo que SI: que a la doctora le llegue una pregunta. */
import { montaMundo, mensajeDe, entra, entorno } from "./mundo.mjs";
entorno();

const SEMILLA = {
  agenda_reglas_v2: [{ id: 1, hora_ini: "09:00", hora_fin: "18:30", sabado_hora_ini: "08:00",
    sabado_hora_fin: "16:00", sabado_ultima_cita: "14:00", duracion_default_min: 120,
    aprobar_antes: true, pago_conocidos: false }],
  agenda_tipos_v2: [],              // ← vacia a proposito: sin tipos que ofrecer
  config_v2: [], pacientes_v2: [], citas_v2: [], mensajes_v2: [], staff_v2: [],
};

const m = montaMundo({ semilla: SEMILLA, guion: [
  /* vuelta 1: el modelo registra que no sabe... y no dice nada,
     que es exactamente lo que paso de verdad */
  { herramientas: [{ nombre: "registrar_aviso", con: {
      tipo: "no_se",
      detalle: "quiere agendar, no tengo tipos de cita que ofrecerle",
      pregunta: "Rubi quiere agendar, ¿qué le ofrezco y a qué hora la meto?" } }] },
  { texto: "" },
]});

const { default: webhook } = await import("../netlify/functions/webhook.mjs");
await entra(webhook, mensajeDe("5216645602556", "Hola! Si, quiero agendar una cita"));

const bien = [], mal = [];
const juzga = (c, q) => (c ? bien : mal).push(q);

juzga(m.aPacientes.length > 0, "a Rubi se le contestó algo");
juzga(/momento|confirm/i.test(m.aPacientes[0]?.texto || ""), "y lo que se le dijo tiene sentido");
juzga(m.aDoctora.length > 0, "a la doctora le llegó aviso");
juzga(/❓/.test(m.aDoctora.map(x=>x.texto).join("")), "el aviso trae una PREGUNTA, no solo un reporte");
juzga(/Contéstame aquí/.test(m.aDoctora.map(x=>x.texto).join("")), "y le dice que puede contestar ahí");
const chat = await (await import("./blobs-falsos.mjs")).getStore({name:"chats"}).get("chat/5216645602556", {type:"json"});
juzga(chat?.esperando?.pregunta, "quedó anotado el pendiente, con su hora");
juzga(!chat?.pausado, "y la conversación sigue: preguntar no es soltarla");
const msjs = m.base.tablas.get("mensajes_v2") || [];
juzga(msjs.some(x => x.direccion === "entrante"), "lo que dijo Rubi se copió a mensajes_v2");
juzga(msjs.some(x => x.direccion === "saliente"), "lo que contestó Isabella también");

console.log("\n── lo que recibió Rubi ──");
for (const x of m.aPacientes) console.log(`   "${x.texto}"`);
console.log("\n── lo que recibió la doctora ──");
for (const x of m.aDoctora) console.log(x.texto.split("\n").map(l=>"   "+l).join("\n"));
console.log("\n── veredicto ──");
for (const q of bien) console.log("   ok   " + q);
for (const q of mal)  console.log("   MAL  " + q);
console.log(`\n   ${bien.length}/${bien.length+mal.length}`);
process.exit(mal.length ? 1 : 0);
