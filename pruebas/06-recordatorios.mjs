/* QUE LOS RECORDATORIOS SALGAN.
   La doctora tenia citas de prueba a su nombre y no le llego ni una
   confirmacion. La ventana del primer aviso era de cuatro horas
   -entre 44 y 48- y se perdia sola. */
import { montaMundo, entorno } from "./mundo.mjs";
import { getStore } from "./blobs-falsos.mjs";
entorno();

/* La fecha y la hora se arman en la zona del consultorio, que es
   como las lee el bot. Armarlas en la del contenedor corria el
   calculo ocho horas y la prueba mentia: decia que una cita estaba
   a 47 horas cuando para el bot estaba a 55 y quedaba fuera. */
const ZONA = "America/Tijuana";
const enHoras = (h) => {
  const d = new Date(Date.now() + h * 36e5);
  const f = new Intl.DateTimeFormat("sv-SE", {
    timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(d);                      // "2026-12-28 16:00"
  const [fecha, hora] = f.split(" ");
  return { fecha, hora };
};

const cita = (n, h, extra = {}) => ({
  id: `c-${n}`, nombre: n, telefono: "5216647639146",
  ...enHoras(h), estado: "pendiente", tratamiento: "Limpieza",
  recordatorio_48_en: null, recordatorio_24_en: null, ...extra,
});

const SEMILLA = {
  agenda_reglas_v2: [{ id:1, hora_ini:"09:00", hora_fin:"18:30", duracion_default_min:120,
    recordatorio_1_horas:48, recordatorio_2_horas:24, limite_horas_antes:20, cancela_sola:false,
    sabado_hora_ini:"08:00", sabado_hora_fin:"16:00", sabado_ultima_cita:"14:00" }],
  citas_v2: [
    cita("A 47 horas", 47),    // dentro de la franja vieja
    cita("A 42 horas", 42),    // FUERA de la franja vieja: ésta nunca recibía nada
    cita("A 30 horas", 30),    // también fuera
    cita("A 22 horas", 22),    // antes del límite de 20 h: le toca el segundo
    cita("A 10 horas", 10),    // ya se le pasó el límite: va a la bandeja
  ],
  agenda_tipos_v2: [], config_v2: [], pacientes_v2: [], mensajes_v2: [], staff_v2: [],
};

const m = montaMundo({ semilla: SEMILLA });
/* la ventana de WhatsApp abierta, para que salga como texto */
for (const c of SEMILLA.citas_v2)
  await getStore({name:"chats"}).setJSON(`chat/5216647639146`, {
    wa_id:"5216647639146", nombre:"Prueba", mensajes:[], avisos:[],
    ultimoMensajePaciente: Date.now() });

const { correr } = await import("../netlify/functions/lib/recordatorios-logica.mjs");
const res = await correr(new Request("https://x/api/recordatorios"));
const hecho = await res.json();

const bien=[], mal=[];
const juzga=(c,q)=>(c?bien:mal).push(q);

juzga(hecho.primer >= 3, `las de 47, 42 y 30 horas reciben su aviso (salieron ${hecho.primer})`);
juzga(hecho.segundo >= 1, `la de 22 horas recibe el segundo aviso (salieron ${hecho.segundo})`);
juzga(hecho.sinConfirmar >= 1, "la de 10 horas, que ya pasó el límite, le queda a la doctora");
juzga(hecho.errores === 0, "sin errores");
juzga(m.aDoctora.some(x => /⚠️ Recordatorios/.test(x.texto)),
  "Y LO QUE NO SALE SE LE AVISA POR WHATSAPP, no se queda callado");

console.log("── lo que salió ──");
console.log("  ", JSON.stringify(hecho));
console.log("── mensajes que se mandaron ──");
for (const x of m.aPacientes.concat(m.aDoctora)) console.log(`   → ${String(x.texto).slice(0,70)}`);
console.log("\n── veredicto ──");
for (const q of bien) console.log("   ok   "+q);
for (const q of mal)  console.log("   MAL  "+q);
console.log(`\n   ${bien.length}/${bien.length+mal.length}`);
process.exit(mal.length?1:0);
