/* LO DE ANGELA (27 dic). Pidió "ya no des el lunes, ofrécele más
   espacios" y a la paciente le llegó la agenda entera escrita a mano. */
import { montaMundo, mensajeDe, entra, entorno } from "./mundo.mjs";
import { getStore } from "./blobs-falsos.mjs";
entorno();
const st = getStore({ name: "chats" }), HORA = 36e5, D = "5216647639146";
const hoy = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Tijuana" }).format(new Date());
const mas = (n) => { const d = new Date(hoy + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const ds = (f) => new Date(f + "T12:00:00Z").getUTCDay();
let L = 2; while (ds(mas(L)) !== 1) L++;             // el próximo lunes con más de 24 h
const LUN = mas(L), MAR = mas(L + 1), MIE = mas(L + 2);
const cita = (id, fecha, hora, dur, x = {}) => ({ id, nombre: id, telefono: "664", fecha, hora, duracion_min: dur, estado: "pendiente", doctora: "itzel", tratamiento: "x", pago_estado: "no_aplica", ...x });
const guion = [];
const m = montaMundo({ semilla: {
  agenda_reglas_v2: [{ id: 1, hora_ini: "09:00", hora_fin: "18:00", sabado_hora_ini: "08:00", sabado_hora_fin: "16:00", sabado_ultima_cita: "14:00", duracion_default_min: 120, anticipacion_horas: 24, ventana_dias: 14, min_citas_dia: 3 }],
  agenda_tipos_v2: [{ id: "t3", nombre: "Limpieza", nombre_en: "Cleaning", duracion_min: 60, precio_promo: 599, activo: true, anticipo_pct: 100, orden: 1 }],
  agenda_bloqueos_v2: [{ id: "com", fecha: null, dia_semana: null, hora_ini: "14:00", hora_fin: "15:00", motivo: "comida", doctora: "itzel", duro: false },
    /* como si hoy fuera domingo: nada antes de ese lunes */
    ...Array.from({ length: L }, (_, k) => ({ id: "com", fecha: mas(k), todo_el_dia: true, motivo: "antes", doctora: "itzel", duro: true }))],
  citas_v2: [cita("Cristian", LUN, "16:00", 120)], config_v2: [], pacientes_v2: [], mensajes_v2: [], staff_log_v2: [],
  staff_v2: [{ id: 1, nombre: "Dra.", telefono: D, activo: true, rol: "doctora" }] }, guion });
const agenda = await import("../netlify/functions/lib/agenda.mjs");
const { horariosPara, anotaOfrecidos } = await import("../netlify/functions/lib/horarios.mjs");
const { default: webhook } = await import("../netlify/functions/webhook.mjs");
let ok = 0, n = 0; const juzga = (c, q) => { n++; if (c) ok++; console.log(`${c ? " ok " : " MAL"} ${q}`); };
const citas = m.base.tablas.get("citas_v2"), bloq = m.base.tablas.get("agenda_bloqueos_v2");
const parte = (h) => (h < "12" ? "m" : h < "14" ? "d" : "t");
const v = (l) => l.map((o) => `${o.fecha.slice(5)} ${o.hora}`).join(" | ");

/* ── qué se ofrece ── */
let h = await horariosPara({ tipo: "Limpieza" }); let o = h.opciones; console.log("   ", v(o));
juzga(o.length === 3 && new Set(o.map((x) => x.fecha)).size === 3, "tres opciones, en tres días distintos");
juzga(new Set(o.map((x) => parte(x.hora))).size === 3, "cada una en otra parte del día");
juzga(o[0].fecha === LUN && o[0].hora === "15:00", "el lunes, pegado a Cristian: 3:00, no a las 11");
const chat = { mensajes: [] }; anotaOfrecidos(chat, o, h.duracion);
juzga(v((await horariosPara({ tipo: "Limpieza", chat })).opciones) === v(o), "si vuelve a preguntar, los mismos");
const vistas = [v(o)]; let rondas = 1;
for (;;) { h = await horariosPara({ tipo: "Limpieza", chat, mas: true }); if (h.consulta) break; rondas++; vistas.push(v(h.opciones)); anotaOfrecidos(chat, h.opciones, h.duracion); }
juzga(rondas === 3 && new Set(vistas.join(" | ").split(" | ")).size === chat.ofrecidos.vistos.length, `si pide otras, son otras; a la cuarta te pregunta a ti (${chat.ofrecidos.vistos.length} vistas)`);
juzga((await horariosPara({ tipo: "Limpieza", fecha: MAR })).opciones.length === 2, "si pide un día en especial, máximo dos horas");
h = await horariosPara({ tipo: "Limpieza", fecha: LUN }); juzga(h.opciones.every((x) => x.hora >= "13:00") && h.opciones.length <= 2, "y el lunes, cerca de Cristian: " + v(h.opciones));
juzga((await horariosPara({ tipo: "Limpieza", fecha: LUN, hora: "09:00" })).consulta, "si pide el lunes a las 9, que te deja un hueco, te pregunta a ti");
juzga((await horariosPara({ tipo: "Limpieza", fecha: MAR, hora: "11:00" })).exacta, "si pide una hora libre que conviene, se la da");
juzga((await horariosPara({ tipo: "Limpieza", fecha: MAR, hora: "20:00" })).fuera, "fuera de horario, se lo dice y ofrece otras");
citas.push(cita("b", LUN, "09:00", 60), cita("c", LUN, "10:00", 60));
juzga(!(await horariosPara({ tipo: "Limpieza" })).opciones.some((x) => x.fecha === LUN), "con tres pacientes el lunes ya no se ofrece");
citas.splice(1);
juzga(!(await horariosPara({ tipo: "Limpieza" })).opciones.some((x) => ds(x.fecha) === 5), "el viernes no sale habiendo otros días");
const { default: agendar } = await import("../netlify/functions/agendar.mjs");
const pag = await (await agendar(new Request("https://x/api/agendar", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ accion: "calendario", duracion: 60, por_dia: 4 }) }))).json();
juzga(pag.dias.length >= 5 && pag.dias.every((d) => d.horas.length === 1) && pag.dias[0].horas[0].hora === "15:00", `la página, igual: una hora por día (${pag.dias.map((d) => d.fecha.slice(5) + " " + d.horas[0].hora).join(", ")})`);

/* ── lo que ella pide mandar ── */
const A = "5216640000077";
const pon = (x = {}) => st.setJSON(`chat/${A}`, { wa_id: A, nombre: "Angela R", avisos: [], avisoNuevoEnviado: Date.now(), ultimoMensajePaciente: Date.now() - HORA, mensajes: [{ de: "paciente", texto: "Quiero agendar una limpieza", ts: Date.now() - HORA }], ...x });
const dame = (w = A) => st.get(`chat/${w}`, { type: "json" });
const dice = (t) => entra(webhook, mensajeDe(D, t, "Dra."));
const toca = (id, title) => entra(webhook, { entry: [{ changes: [{ value: { metadata: { phone_number_id: "0" }, contacts: [{ profile: { name: "Dra." }, wa_id: D }], messages: [{ from: D, id: "w" + Math.random(), timestamp: "1", type: "interactive", interactive: { button_reply: { id, title } } }] } }] }] });
const usa = (nombre, con) => ({ herramientas: [{ nombre, con }] });
const aAngela = () => m.aPacientes.filter((x) => x.a === A);
await pon();
guion.push(usa("contestar_al_que_espera", { telefono: "6640000077", texto: "Tenemos el martes a las 9, 10, 11 am, 12, 1, 2, 3, 4 y 5 pm. ¿Cuál prefieres?" }),
  usa("contestar_al_que_espera", { telefono: "6640000077", texto: "¡Con gusto! También contamos con estos horarios. ¿Cuál prefieres?", con_horarios: true, tipo: "Limpieza", sin_dias: [LUN] }), { texto: "-" });
await dice("ofrecele mas espacios, sin el lunes");
juzga(!aAngela().length, "NADA le llega a Angela sin tu sí");
juzga(/nunca se le escriben varias horas/.test(JSON.stringify(m.alModelo.at(-2).messages)), "la lista de 9 horas se rechaza en el código");
let u = m.aDoctora.at(-1); console.log(u.texto.split("\n").map((x) => "      " + x).join("\n"));
juzga(/Para Angela/.test(u.texto) && /¿Lo mando\?/.test(u.texto) && u.botones.length === 2 && !new RegExp(`Lun ${Number(LUN.slice(8))}`).test(u.texto), "te lo enseña con botones, y sin el lunes");
guion.push(usa("contestar_al_que_espera", { telefono: "6640000077", texto: "Con gusto. Estos son por la tarde. ¿Cuál prefieres?", con_horarios: true, tipo: "Limpieza", franja: "tarde" }), { texto: "-" });
await dice("mejor en la tarde");
juzga(!aAngela().length && /por la tarde/.test(m.aDoctora.at(-1).texto) && (await dame(D)).borradores.length === 1, "si lo corriges, te enseña el nuevo y el viejo se tira");
const gasto = m.alModelo.length; await dice("sí");
juzga(aAngela().length === 1 && /por la tarde/.test(aAngela()[0].texto) && aAngela()[0].botones.length === 3 && m.alModelo.length === gasto, "con tu sí, sale tal cual y con botones");
let c = await dame(); juzga(!c.pausado && c.ofrecidos?.lista.length === 3 && c.mensajes.at(-1).de === "isabella", "e Isabella sigue con ella");
juzga(!(await dame(D)).borradores.length, "y ya no queda pendiente");
/* escribe mientras decides */
guion.push(usa("contestar_al_que_espera", { telefono: "6640000077", texto: "¿Te gustaría agendar una cita?" }), { texto: "" });
await dice("preguntale si quiere agendar"); c = await dame(); c.mensajes.push({ de: "paciente", texto: "ya no, gracias", ts: Date.now() }); c.ultimoMensajePaciente = Date.now() + 5; await st.setJSON(`chat/${A}`, c);
await dice("sí"); juzga(aAngela().length === 1 && /acaba de escribir: "ya no, gracias"/.test(m.aDoctora.at(-1).texto), "si ella escribe mientras decides, te avisa antes de mandar");
const id = (await dame(D)).borradores[0].id; await toca(`borrador|no|${id}`, "No lo mandes");
juzga(aAngela().length === 1 && /no le mandé nada/.test(m.aDoctora.at(-1).texto), "con el botón de no, no sale");
await toca(`borrador|si|${id}`, "Sí, mándalo"); juzga(aAngela().length === 1, "y un botón viejo ya no manda nada");

/* ── "ya no agendes el lunes" ── */
guion.push(usa("bloquear", { fecha: LUN }), { texto: "Listo, el lunes ya no lo ofrezco." });
const van = m.aPacientes.length; await dice("ya no agendes el lunes"); agenda.olvidaReglas();
juzga(bloq.some((b) => b.fecha === LUN && b.duro && b.doctora === "itzel") && m.aPacientes.length === van, "cierra el lunes sólo para ti y no le escribe a nadie");
juzga(!(await horariosPara({ tipo: "Limpieza" })).opciones.some((x) => x.fecha === LUN) && citas[0].estado === "pendiente", "ya no se ofrece a nadie y Cristian se queda");
guion.push(usa("desbloquear", { fecha: LUN }), { texto: "Listo." }); await dice("siempre si voy el lunes"); agenda.olvidaReglas();
juzga(!bloq.some((b) => b.fecha === LUN) && m.base.tablas.get("agenda_bloqueos_v2").every((b) => b.id === "com"), "y se puede volver a abrir");

/* ── varios mensajes seguidos ── */
const antes = m.aDoctora.length, q = m.alModelo.length;
guion.push({ texto: "Una sola respuesta." });
await Promise.all([dice("eso estuvo mal"), new Promise((r) => setTimeout(r, 3000)).then(() => dice("cual fue tu regla?"))]);
juzga(m.aDoctora.length === antes + 1 && m.alModelo.length === q + 1, "dos mensajes tuyos seguidos: una sola respuesta");

/* ── el seguimiento a las dos horas ── */
const { default: sigue } = await import("../netlify/functions/seguimiento.mjs");
const B = (k) => `52166400001${k}`;
const of = (hace, x = {}) => ({ v: 2, ts: Date.now() - hace * HORA, duracion: 60, lista: [], vistos: [], ...x });
const p = (k, x) => st.setJSON(`chat/${B(k)}`, { wa_id: B(k), nombre: "Laura", avisos: [], mensajes: [], ultimoMensajePaciente: Date.now() - 4 * HORA, ...x });
await p("01", { ofrecidos: of(2.1) }); await p("02", { ofrecidos: of(1) }); await p("03", { ofrecidos: of(3), ultimoMensajePaciente: Date.now() - HORA });
await p("04", { ofrecidos: of(3), pausado: true, pausadoPor: "doctora" }); await p("05", { ofrecidos: of(3) }); citas.push(cita("ya", MAR, "10:00", 60, { telefono: B("05") }));
await p("06", { ofrecidos: of(3, { en: true }), nombre: "N" });
const de = (k) => m.aPacientes.filter((x) => x.a === B(k));
process.env.AVISOS_DESDE = "24"; await sigue(); juzga(!de("01").length, "de noche no sale"); process.env.AVISOS_DESDE = "0";
await sigue(); await sigue();
juzga(de("01").length === 1 && de("01")[0].texto === "Laura, si necesitas un horario distinto, por favor házmelo saber y con gusto reviso si contamos con alguna cancelación o espacio disponible.", "a las 2 horas sale tu texto, una sola vez");
console.log("   ", ["02","03","04","05"].map((k) => k + ":" + de(k).map((x) => x.texto).join("/")).join("  "));
juzga(!de("02").length && !de("03").length && !de("04").length && !de("05").length, "no antes, ni si contestó, ni si la tomaste tú, ni si ya agendó");
juzga(/^If you need a different time/.test(de("06")[0]?.texto), "en inglés si va en inglés, y sin llamarle \"N\"");
juzga(!m.base.rechazos.length, "tu base no rechaza nada " + m.base.rechazos);
console.log(`\n  ${ok}/${n}`); process.exit(ok === n ? 0 : 1);
