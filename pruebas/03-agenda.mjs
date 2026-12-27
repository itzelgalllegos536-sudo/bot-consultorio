/* LA CITA DE CRISTIAN.
   Alguien que la doctora no conoce aparta por WhatsApp. Lo que paso
   de verdad: la cita quedo sin expediente y a la doctora nunca le
   sono nada. Las dos cosas se verifican aqui. */
import { montaMundo, mensajeDe, entra, entorno, yaLeDijoDelPago } from "./mundo.mjs";
entorno();

const SEMILLA = {
  agenda_reglas_v2: [{ id:1, hora_ini:"09:00", hora_fin:"18:30", sabado_hora_ini:"08:00",
    sabado_hora_fin:"16:00", sabado_ultima_cita:"14:00", duracion_default_min:120,
    aprobar_antes:true, pago_conocidos:false }],
  /* como de verdad vienen de la tabla: el anticipo se calcula de
     anticipo_fijo o del porcentaje, no viene dado */
  agenda_tipos_v2: [{ id:"tipo-limpieza", nombre:"Limpieza", nombre_en:"Cleaning", activo:true,
                      orden:1, precio_usd:null, duracion_min:60, franja:"cualquiera",
                      requiere_aprobacion:true, pago_requerido:true, anticipo_fijo:599,
                      anticipo_pct:null, catalogo_id:null, precio_promo:900 }],
  config_v2: [], pacientes_v2: [], citas_v2: [], mensajes_v2: [], staff_v2: [],
};

/* una fecha que siempre cae en lunes y nunca en el pasado */
const d = new Date(); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7));
const LUNES = d.toISOString().slice(0, 10);

const m = montaMundo({ semilla: SEMILLA, guion: [
  { herramientas: [{ nombre:"apartar_cita", con: {
      nombre:"Cristian Rafael Valenzuela Medina", fecha:LUNES, hora:"16:00",
      motivo:"Limpieza (promoción de Navidad)", tipo:"Limpieza" } }] },
  { texto:"Listo, te aparté el lunes a las 4. La doctora te la confirma por aquí 🙂" },
]});

const { default: webhook } = await import("../netlify/functions/webhook.mjs");
await yaLeDijoDelPago("5216641234567");
await entra(webhook, mensajeDe("5216641234567", "si, el lunes a las 4 porfa", "Cristian V."));

const bien=[], mal=[];
const juzga=(c,q)=>(c?bien:mal).push(q);

const citas = m.base.tablas.get("citas_v2") || [];
const pacientes = m.base.tablas.get("pacientes_v2") || [];
const cita = citas[0];

juzga(citas.length === 1, "se apartó la cita");
juzga(pacientes.length === 1, "SE LE ABRIÓ EXPEDIENTE aunque no la conocían");
juzga(pacientes[0]?.nombre === "Cristian", "con su nombre");
juzga(pacientes[0]?.apellidos === "Rafael Valenzuela Medina", "y sus apellidos");
juzga(pacientes[0]?.telefono === "5216641234567", "y su teléfono, para poder buscarla");
juzga(cita?.paciente_id === pacientes[0]?.id, "LA CITA QUEDÓ COLGADA DE ESE EXPEDIENTE");
juzga(cita?.duracion_min === 60, `DURA LO QUE DICE EL TIPO, 60 min, no los 120 de default (quedó en ${cita?.duracion_min})`);
juzga(cita?.pago_requerido === true, "pide anticipo, por ser desconocido");
juzga(Number(cita?.pago_monto) === 599, `Y CON EL MONTO DEL TIPO (quedó en ${cita?.pago_monto})`);
juzga(/clip|http/i.test(String(cita?.pago_liga||"")), `Y CON SU LIGA DE PAGO (${String(cita?.pago_liga||"ninguna").slice(0,40)})`);
juzga(cita?.pago_estado === "pendiente", "marcada como esperando el pago");

juzga(m.base.tablas.get("citas_v2").some((c) => /Limpieza/.test(c.tratamiento) && Number(c.pago_monto) > 0), "y con su tipo y su costo apuntados");
juzga(m.aDoctora.some(x=>/📅/.test(x.texto)), "A LA DOCTORA LE SONÓ EL AVISO DE AGENDA");
juzga(/Cristian/.test(m.aDoctora.map(x=>x.texto).join("")), "con quién");
juzga(/Limpieza/.test(m.aDoctora.map(x=>x.texto).join("")), "y de qué");
juzga(m.aPacientes.length > 0, "y a Cristian se le contestó");
juzga(!m.aDoctora.some(x=>/^💬/.test(x.texto)), "sin mandarle además el eco repetido");

console.log("── lo que recibió la doctora ──");
for (const x of m.aDoctora) console.log(x.texto.split("\n").map(l=>"   "+l).join("\n") + "\n");
console.log("── el expediente que se abrió ──");
console.log("  ", JSON.stringify(pacientes[0]));
console.log("── la cita ──");
console.log("  ", JSON.stringify({ nombre:cita?.nombre, paciente_id:cita?.paciente_id, fecha:cita?.fecha, hora:cita?.hora, duracion_min:cita?.duracion_min }));
console.log("\n── veredicto ──");
for (const q of bien) console.log("   ok   "+q);
for (const q of mal)  console.log("   MAL  "+q);
console.log(`\n   ${bien.length}/${bien.length+mal.length}`);
process.exit(mal.length?1:0);
