/* LOS RECORDATORIOS: en la mañana, un dia antes, y con su liga. */
import { montaMundo, entorno } from "./mundo.mjs";
import { getStore } from "./blobs-falsos.mjs";
entorno();
const dia = (n) => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Tijuana" }).format(new Date(Date.now() + n * 864e5));
const VIEJA = new Date(Date.now() - 5 * 864e5).toISOString();
let k = 0;
const cita = (nombre, n, hora, extra = {}) => ({ id: "c" + ++k, nombre, telefono: `521664000000${k}`, fecha: dia(n), hora, estado: "pendiente",
  tratamiento: "Limpieza", doctora: "itzel", created_at: VIEJA, recordatorio_48_en: null, recordatorio_24_en: null, pago_estado: "no_aplica", ...extra });
const C = [
  cita("Cristian V", 1, "16:00", { tratamiento: "Limpieza (promoción de Navidad)" }),
  cita("Lejos T", 1, "17:00"),                                   // hace dias que no escribe: plantilla
  cita("Ya Confirmo", 1, "18:00", { estado: "confirmada" }),
  cita("Pasado M", 2, "10:00"),
  cita("Tres D", 3, "10:00"),
  cita("De Karina", 1, "19:00", { doctora: "karina", tratamiento: "Ajuste" }),
  cita("Recien A", 1, "20:00", { created_at: new Date().toISOString() }),
  cita("Ya Avisado", 1, "21:00", { recordatorio_24_en: VIEJA }),
  cita("Mary Us", 1, "15:00", { tratamiento: "Limpieza" }),
];
const m = montaMundo({ semilla: { citas_v2: C, agenda_tipos_v2: [{ id: "t3", nombre: "Limpieza", nombre_en: "Cleaning", duracion_min: 60, precio_promo: 599, activo: true, anticipo_pct: 100, orden: 1 }],
  agenda_reglas_v2: [{ id: 1, hora_ini: "09:00", hora_fin: "18:00", duracion_default_min: 120, limite_horas_antes: 0.01, cancela_sola: false }],
  config_v2: [], pacientes_v2: [{ id: "p9", nombre: "Mary", telefono: C[8].telefono, idioma: "en" }], mensajes_v2: [], staff_v2: [] } });
for (const c of C) if (c.nombre !== "Lejos T") await getStore({ name: "chats" }).setJSON(`chat/${c.telefono}`, { wa_id: c.telefono, nombre: c.nombre, mensajes: [], avisos: [], ultimoMensajePaciente: Date.now() - 18 * 36e5 });
const { correr } = await import("../netlify/functions/lib/recordatorios-logica.mjs");
const vuelta = async (h) => { process.env.AVISOS_DESDE = h ?? "0"; return (await correr(new Request("https://x/api/recordatorios"))).json(); };
let ok = 0, n = 0; const juzga = (c, q) => { n++; if (c) ok++; console.log(`${c ? " ok " : " MAL"} ${q}`); };
const a = (i) => m.aPacientes.filter((x) => String(x.a).slice(-10) === C[i].telefono.slice(-10));

await vuelta("24"); juzga(!m.aPacientes.length, "antes de la hora no sale nada");
const h = await vuelta();
juzga(/pago por adelantado de \$599 MXN/.test(a(0)[0]?.texto) && /https:\/\/pay\.clip\.mx/.test(a(0)[0]?.texto), "a Cristian le llega su recordatorio CON la liga de $599");
juzga(a(1)[0]?.tipo === "template", "a quien no ha escrito le va la plantilla, y la liga cuando conteste");
juzga(!a(2).length, "quien ya confirmó no recibe otro");
juzga(a(3).length === 1 && !/clip/.test(a(3)[0].texto), "dos días antes sale el primero");
juzga(!a(4).length, "tres días antes, nada");
juzga(a(5).length === 1 && /Karina/.test(a(5)[0].texto) && !/clip|pago/i.test(a(5)[0].texto), "a la paciente de Karina, a su nombre y sin dinero");
juzga(!a(6).length, "a quien acaba de agendar no se le recuerda");
juzga(!a(7).length, "ni dos veces el mismo");
juzga(/Your appointment is confirmed with your advance payment/.test(a(8)[0]?.texto) && !/horas antes/.test(a(8)[0]?.texto), "en inglés, todo en inglés");
juzga(m.aPacientes.every((x) => !/763.?91/.test(x.texto)), "sin tu 664");
juzga(m.aDoctora.some((x) => /Recordatorios de mañana/.test(x.texto) && /Cristian[\s\S]*Con su liga de \$599/.test(x.texto)), "y a la doctora le llega a quién se le mandó");
const van = m.aPacientes.length; await vuelta(); juzga(m.aPacientes.length === van, "la siguiente vuelta no repite");
juzga(h.errores === 0 && !m.base.rechazos.length, "sin errores");
console.log(m.aPacientes[0]?.texto); console.log(m.aDoctora.at(-1)?.texto);
console.log(`\n  ${ok}/${n}`); process.exit(ok === n ? 0 : 1);
