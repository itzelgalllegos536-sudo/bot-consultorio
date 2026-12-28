/* El consentimiento por mensaje: que formato toca, a quien le sale solo,
   que solo abre con su liga, que se firma una vez y que queda completo. */
import { montaMundo, mensajeDe, entra, entorno } from "./mundo.mjs";
import { getStore } from "./blobs-falsos.mjs";
import { readFileSync } from "node:fs";
entorno(); process.env.CRON_SECRET = "";
const D = "5216647639146", U = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ag = await import("../netlify/functions/lib/agenda.mjs"), hoy = ag.hoyISO(), f = (n) => ag.sumaDias(hoy, n);
const guion = [], cita = (id, p, trat, x = {}) => ({ id: U(id), paciente_id: U(p), nombre: "Ana", telefono: "6640000011", fecha: f(1), hora: "16:00", estado: "confirmada", doctora: "itzel", tratamiento: trat, consent_enviado_en: null, consent_firmado_en: null, ...x });
const m = montaMundo({ guion, semilla: {
  agenda_reglas_v2: [{ id: 1, hora_ini: "09:00", hora_fin: "18:00", consent_horas_antes: 48 }], agenda_tipos_v2: [], agenda_bloqueos_v2: [], mensajes_v2: [], mensajes_prog_v2: [], staff_log_v2: [], config_v2: [], criterios_v2: [], cerebro_v2: [], grupos_v2: [],
  staff_v2: [{ id: 1, nombre: "Dra.", telefono: D, activo: true, rol: "doctora" }], perfiles_v2: [{ id: "u1", rol: "dueña" }, { id: "u2", rol: "ortodoncista" }],
  catalogo_tratamientos: [{ id: U(901), nombre: "Resina" }, { id: U(902), nombre: "Limpieza dental", consent_clave: "no" }, { id: U(903), nombre: "Guarda", consent_plantilla_id: "f1" }],
  plantillas_consentimientos_v2: [{ id: "f1", titulo: "Guarda oclusal", texto: "Yo, [Nombre], acepto la guarda. Color: [Color]" }],
  pacientes_v2: [{ id: U(1), nombre: "Ana <b>", apellidos: "Ruiz", telefono: "6640000011", fecha_nacimiento: "1990-05-04" }, { id: U(2), nombre: "John", apellidos: "Doe", telefono: "6195550013", idioma: "en", fecha_nacimiento: "1980-01-02" }, { id: U(3), nombre: "Leo", apellidos: "Paz", telefono: "6640000014", fecha_nacimiento: f(-3000) }, { id: U(4), nombre: "Mar", apellidos: "Gil", telefono: "6640000015" }],
  planes_v2: [{ id: U(51), paciente_id: U(1), estado: "activo" }], tratamientos_v2: [{ id: U(61), plan_id: U(51), nombre: "Resina", pieza: "16", catalogo_id: U(901), completado: false }],
  citas_v2: [cita(11, 1, "Resina"), cita(12, 2, "Extracción de tercer molar"), cita(13, 3, "Resina + Endodoncia"), cita(14, 4, "Puente fijo"), cita(15, 4, "Limpieza dental"), cita(16, 4, "Resina", { doctora: "karina" }), cita(17, 4, "Resina", { pago_requerido: true, pago_estado: "pendiente" }), cita(18, 4, "Resina", { fecha: f(6) }), cita(19, 4, "Consulta de valoración")],
  ortodoncia_v2: [], consentimientos_v2: [], consentimientos_auditoria: [], consent_ligas_v2: [],
} });
const mundo = globalThis.fetch; let plantillas = [], sinPlantilla = false, sms = [];
globalThis.fetch = async (url, op = {}) => { const s = String(url);
  if (s.includes("/auth/v1/user")) { const k = /buena/.test(op.headers.Authorization) ? "u1" : /karina/.test(op.headers.Authorization) ? "u2" : null; return k ? Response.json({ id: k }) : new Response("{}", { status: 401 }); }
  if (s.includes("twilio.com")) { sms.push(new URLSearchParams(op.body)); return Response.json({ sid: "SM1" }, { status: 201 }); }
  if (s.includes("graph.facebook.com")) { const b = JSON.parse(op.body || "{}"); if (b.type === "template") { plantillas.push(b); if (sinPlantilla) return Response.json({ error: { message: "(#132001) Template name does not exist", code: 132001 } }, { status: 404 }); } }
  return mundo(url, op); };
let ok = 0, n = 0; const juzga = (c, q, d) => { n++; if (c) ok++; console.log(`${c ? " ok " : " MAL"} ${q}${c ? "" : " " + JSON.stringify(d)?.slice(0, 900)}`); };
const T = (t) => m.base.tablas.get(t) || [];
const C = await import("../netlify/functions/lib/consentimientos.mjs"), X = await import("../netlify/functions/lib/consent-textos.mjs"), E = await import("../netlify/functions/lib/consent-en.mjs");
const reloj = ag.minutosDeAhora(), RD = Date, alas = async (h, fn) => { const dif = (h * 60 - reloj) * 6e4; globalThis.Date = class extends RD { constructor(...a) { a.length ? super(...a) : super(RD.now() + dif); } static now() { return RD.now() + dif; } }; try { return await fn(); } finally { globalThis.Date = RD; } };

/* 1. los textos */
let portal = null; for (const r of ["../../audit/nuevo.html", "../../consultorioitzel/nuevo.html"]) try { portal ||= readFileSync(new URL(r, import.meta.url), "utf8"); } catch { /* no esta aqui */ }
const src = readFileSync(new URL("../netlify/functions/lib/consent-textos.mjs", import.meta.url), "utf8"), bod = (s) => { const i = s.indexOf("const CONSENT_BODIES = {"); return s.slice(i, s.indexOf("\n};\n", i)); };
juzga(!portal || bod(portal) === bod(src), "los textos del servidor son los mismos del portal");
juzga(X.CONSENT_TEMPLATES.every((t) => { const a = X.CONSENT_BODIES[t.clave]({}), b = E.CUERPOS_EN[t.clave]({}), li = (s) => (s.match(/<li>/g) || []).length, h4 = (s) => (s.match(/<h4>/g) || []).length; if (li(a) !== li(b) || h4(a) !== h4(b)) console.log("   ", t.clave, li(a), li(b), h4(a), h4(b)); return E.TITULOS_EN[t.clave] && li(a) === li(b) && h4(a) === h4(b); }), "los trece están completos en inglés, punto por punto");
juzga([["Corona de zirconia", "zirconia"], ["Carillas de resina", "carilla"], ["Implante", "implante"], ["Corona sobre implante", "zirconia"], ["Implante con injerto", "implante"], ["Injerto óseo", "injerto"], ["Limpieza profunda", "periodoncia"], ["Raspado y alisado", "periodoncia"], ["Limpieza dental", "limpieza"], ["Incrustación", "incrustacion"], ["Colocación de brackets", "ortodoncia"], ["Retiro de brackets", null], ["Ajuste de ortodoncia", null], ["Alineadores", null], ["Alargamiento de corona", null], ["Blanqueamiento con limpieza", "blanq_limpieza"], ["Consulta de valoración", null], ["Extracción", "extraccion"], ["Endodoncia molar", "endodoncia"]].every(([a, b]) => C.sugerido(a) === b || console.log("   ", a, C.sugerido(a))), "a nadie le toca el formato de otro tratamiento");
juzga(X.CONSENT_TEMPLATES.length === 13 && ["zirconia", "carilla", "incrustacion", "implante"].every((k) => [X.CONSENT_BODIES[k]({}), E.CUERPOS_EN[k]({})].every((h) => /6 (meses|months): 100%/.test(h) && /12 (meses|months): 50%/.test(h) && /24 (meses|months): 25%/.test(h))), "son trece, y la garantía dice lo mismo en todos");
const or = { orto: X.ortoConsent({ aparato: "Brackets", meses: 24, colocacion: 6500, ajuste_valor: 1000 }, false) }; juzga(/\$6,500 MXN/.test(X.CONSENT_BODIES.ortodoncia(or)) && /\$1,000 MXN/.test(E.CUERPOS_EN.ortodoncia(or)) && !/\$6/.test(X.CONSENT_BODIES.ortodoncia({ orto: X.ortoConsent({ colocacion: 6500 }, true) })), "el de ortodoncia toma sus montos, y con aseguranza no lleva");

/* 2. los que salen solos */
await alas(7, C.automaticos); juzga(!plantillas.length, "a las 7 de la mañana no molesta");
await alas(11, C.automaticos); const de = (id) => T("consent_ligas_v2").find((l) => l.cita_id === U(id));
juzga(plantillas.length === 3 && plantillas.every((p) => p.template.name === "consentimiento_firma"), "salen 3: ni el de Karina, ni el que no ha pagado, ni el de la otra semana, ni la valoración", plantillas.map((p) => [p.to, p.template.name]));
juzga(de(11).docs[0].diente === "16" && de(11).docs[0].tratamiento_id === U(61) && T("citas_v2")[0].consent_enviado_en, "sabe de qué diente y de qué tratamiento es", de(11));
juzga(de(13).docs.length === 2 && de(14)?.estado === "sin_formato" && !de(15) && !de(16) && !de(17) && !de(18), "dos tratamientos, una liga; el puente queda dicho que no tiene formato", [de(13)?.docs.length, de(14)]);
const pEn = plantillas.find((p) => p.to.startsWith("1619")); juzga(/^en/.test(pEn.template.language.code) && /appointment on/.test(pEn.template.components[0].parameters[1].text), "en inglés al de San Diego", pEn);
console.log("       ", C.textos(T("pacientes_v2")[3], T("citas_v2")[3], de(14)).largo.replace(/\n/g, " ⏎ ")); const corto = C.textos(T("pacientes_v2")[3], null, de(14)).sms; juzga(corto.length <= 160 && !/[^\x20-\x7e]/.test(corto), "el mensaje de texto cabe en uno solo", corto.length); console.log("       ", corto);
plantillas = []; await alas(12, C.automaticos); juzga(!plantillas.length, "una sola vez");

/* 3. la página */
const api = (await import("../netlify/functions/firma.mjs")).default, ve = async (c) => (await api(new Request(`https://x/api/firma?c=${c}`))).json(), firma = async (b) => { const r = await api(new Request("https://x/api/firma", { method: "POST", headers: { "user-agent": "Mozilla iPhone" }, body: JSON.stringify(b) })); return { s: r.status, ...(await r.json()) }; };
juzga((await ve("nada")).estado === "no" && (await ve("A".repeat(18))).estado === "no" && (await ve("*")).estado === "no", "sin su código no enseña nada");
const v = await ve(de(11).codigo); juzga(v.estado === "abierta" && v.docs.length === 1 && !/<b> Ruiz/.test(v.docs[0].html) && /&lt;b&gt;/.test(v.docs[0].html) && /<b>16<\/b>/.test(v.docs[0].html) && !/6640000011/.test(JSON.stringify(v)) && de(11).estado === "abierta", "abre lo suyo, con su diente, sin datos de más", v.docs?.[0]?.html.slice(0, 300));
const tinta = "data:image/png;base64," + "A".repeat(900), buena = { c: de(11).codigo, firma: tinta, nombre: "Ana Ruiz", leidos: [true] };
const mal = [await firma({ ...buena, firma: "data:image/svg+xml,<svg onload=1>" }), await firma({ ...buena, nombre: "Ana" }), await firma({ ...buena, leidos: [] }), await firma({ ...buena, representa: true })];
juzga(mal.map((x) => x.error).join() === "firma,nombre,leer,parentesco" && !T("consentimientos_v2").length, "no se firma a medias", mal);
m.aDoctora.length = 0; const dos = await Promise.all([firma(buena), firma(buena)]), G = T("consentimientos_v2");
juzga(dos.every((x) => x.estado === "firmada") && G.length === 1, "dos toques, una firma", [dos, G.length]);
juzga(G[0].tratamiento_id === U(61) && G[0].estado === "vigente" && G[0].datos.falta_doctora && G[0].datos.firmas.paciente === tinta && /data-firma="doctora"/.test(G[0].datos.texto) && /a distancia/.test(G[0].datos.texto) && /iPhone/.test(G[0].datos.texto) && !/consultorio<\/b>.*iPhone/.test(G[0].datos.texto) && G[0].pdf_hash.length === 64, "queda en su expediente, dicho que fue a distancia y que falta la de ella", G[0]);
juzga(T("consentimientos_auditoria")[0]?.evento === "firmado_a_distancia" && T("citas_v2")[0].consent_firmado_en && m.aDoctora.some((x) => /firmó su consentimiento/.test(x.texto)), "con su bitácora, en la cita y con aviso a ella", m.aDoctora); console.log("       ", m.aDoctora[0]?.texto.replace(/\n/g, " ⏎ "));
juzga((await ve(de(11).codigo)).estado === "firmada" && (await ve(de(11).codigo)).docs === undefined, "la liga ya usada no vuelve a enseñar el documento");
const menor = { c: de(13).codigo, firma: tinta, nombre: "Rosa Paz", leidos: [true, true] }; juzga((await ve(de(13).codigo)).menor && (await firma(menor)).error === "menor", "un menor no firma solo");
await firma({ ...menor, representa: true, parentesco: "Madre" }); const L = G.filter((g) => g.paciente_id === U(3)); juzga(L.length === 2 && L.every((g) => /Rosa Paz \(Madre\), en representación de Leo Paz/.test(g.datos.texto)), "firma su mamá, los dos documentos", L.map((x) => x.datos.texto.slice(-900)));
await firma({ c: de(12).codigo, firma: tinta, nombre: "John Doe", leidos: [true] }); const J = G.find((g) => g.paciente_id === U(2)); juzga(/Consentimiento Informado para Extracción/.test(J.datos.texto) && /Informed Consent for Tooth Extraction/.test(J.datos.texto) && /January 2, 1980/.test(J.datos.texto), "el de EE. UU. queda en los dos idiomas");
const ven = { ...de(14), id: U(99), codigo: "B".repeat(18), estado: "enviada", vence_en: "2026-01-01" }; T("consent_ligas_v2").push(ven); juzga((await ve(ven.codigo)).estado === "vencida" && (await firma({ ...buena, c: ven.codigo })).error === "vencida", "vencida ya no firma");

/* 4. desde el portal */
const p2 = (await import("../netlify/functions/consentimiento.mjs")).default, pide = async (b, k = "buena") => { const r = await p2(new Request("https://x/api/consentimiento", { method: "POST", headers: { authorization: `Bearer ${k}` }, body: JSON.stringify(b) })); return { s: r.status, ...(await r.json()) }; };
juzga((await pide({ accion: "propone", cita_id: U(18) }, "mala")).s === 401 && (await pide({ accion: "propone", cita_id: U(18) }, "karina")).s === 401, "sólo ella");
juzga((await pide({ cita_id: U(18), paciente_id: U(1), docs: [{ clave: "resina" }] })).s === 400, "no mezcla la cita de uno con otro paciente");
let r = await pide({ accion: "propone", cita_id: U(18) }); juzga(r.docs.length === 1 && r.docs[0].clave === "resina" && r.sms === false, "propone el que toca", r);
r = await pide({ cita_id: U(18), docs: [{ clave: "cust_f1", diente: "" }], por: "liga" }); const vc = await ve(new URL(r.url).searchParams.get("c")); juzga(vc.docs[0].faltan.join() === "Color" && /Mar Gil/.test(vc.docs[0].html) && (await firma({ c: r.url.split("c=")[1], firma: tinta, nombre: "Mar Gil", leidos: [true] })).error === "campos", "sus propios formatos: le pide lo que falta", vc);
await firma({ c: r.url.split("c=")[1], firma: tinta, nombre: "Mar Gil", leidos: [true], campos: [{ Color: "<i>azul" }] }); juzga(G.some((g) => /Color: &lt;i&gt;azul/.test(g.datos.texto)), "y queda escrito lo que puso, sin colarse nada");
r = await pide({ cita_id: U(18), docs: [{ clave: "resina", diente: "24" }], por: "sms" }); juzga(!r.ok && /conectados/.test(r.error), "sin Twilio lo dice", r);
Object.assign(process.env, { TWILIO_ACCOUNT_SID: "AC1", TWILIO_AUTH_TOKEN: "x", TWILIO_SMS_NUMBER: "+16195550000" }); r = await pide({ cita_id: U(18), docs: [{ clave: "resina", diente: "24" }], por: "sms" }); juzga(r.ok && sms[0].get("To") === "+526640000015" && sms[0].get("Body").length <= 160, "con Twilio sale por mensaje de texto", [r, sms.map(String)]);
sinPlantilla = true; T("citas_v2").push(cita(21, 4, "Endodoncia", { fecha: f(1) })); await alas(11, C.automaticos); juzga(sms.length === 2 && de(21).canal === "sms", "si WhatsApp no lo deja, sale por mensaje de texto", de(21));
delete process.env.TWILIO_SMS_NUMBER; T("citas_v2").push(cita(22, 4, "Extracción", { fecha: f(1) })); m.aDoctora.length = 0; await alas(11, C.automaticos); juzga(de(22).estado === "sin_mandar" && m.aDoctora.length === 1 && !T("citas_v2").at(-1).consent_enviado_en, "y si no hay por dónde, le avisa a ella", [de(22), m.aDoctora]);
T("agenda_reglas_v2")[0].consent_auto = false; ag.olvidaReglas(); T("citas_v2").push(cita(23, 4, "Resina", { fecha: f(1) })); await alas(11, C.automaticos); juzga(!de(23), "apagado no manda nada");

/* 5. pedirselo a Isabella */
const { default: webhook } = await import("../netlify/functions/webhook.mjs"), u = (nombre, con) => ({ herramientas: [{ nombre, con }] }), dice = (wa, t, g) => { guion.push(...g); return entra(webhook, mensajeDe(wa, t, "X")); };
sinPlantilla = false; await dice("5216640000015", "hola", [{ texto: "Hola." }]); T("citas_v2").forEach((c) => { if (c.id !== U(23) && c.paciente_id === U(4)) c.estado = "cancelada"; }); m.aPacientes.length = 0;
await dice(D, "mándale su consentimiento a Mar Gil", [u("mandar_al_paciente", { paciente_id: U(4), que: "consentimiento" }), { texto: "Listo." }]); juzga(!m.aPacientes.length && m.aDoctora.some((x) => /firma\.html\?c=/.test(x.texto)), "primero se lo enseña a ella, ya con la liga", m.aDoctora.map((x) => x.texto));
await dice(D, "sí", []); juzga(m.aPacientes.some((x) => /firma\.html\?c=/.test(x.texto)) && de(23)?.estado === "enviada" && T("citas_v2").at(-1).consent_enviado_en, "con su sí sale y queda anotado", [m.aPacientes, de(23)]);

/* 6. Bree: no usa WhatsApp */
const com = await import("../netlify/functions/lib/comun.mjs"), avi = await import("../netlify/functions/lib/avisos-cita.mjs"), { createHmac } = await import("node:crypto"), puerta = (await import("../netlify/functions/sms.mjs")).default;
delete process.env.TWILIO_SMS_NUMBER; T("agenda_reglas_v2")[0].consent_auto = true; ag.olvidaReglas(); T("pacientes_v2").push({ id: U(5), nombre: "Bree", apellidos: "Hall", telefono: "+1 3125550147", idioma: "en", canal: "sms", fecha_nacimiento: "1988-03-02" }); com.olvidaSms(); T("citas_v2").push(cita(31, 5, "Resina", { nombre: "Bree Hall", telefono: "+1 3125550147" })); plantillas = []; sms = []; m.aPacientes.length = 0; m.aDoctora.length = 0;
let fue = await avi.confirmaAlPaciente(T("citas_v2").at(-1), {}); juzga(/no_se_pudo/.test(fue) && !plantillas.length && !m.aPacientes.length, "sin Twilio no finge que le mandó WhatsApp", fue);
await alas(11, C.automaticos); juzga(de(31).estado === "sin_mandar" && /No usa WhatsApp/.test(de(31).detalle) && !plantillas.length && m.aDoctora.length === 1, "su consentimiento queda pendiente y te avisa", de(31));
const mj = (await import("../netlify/functions/mensaje.mjs")).default, rr = await mj(new Request("https://x/api/mensaje", { method: "POST", headers: { authorization: "Bearer buena" }, body: JSON.stringify({ telefono: "+1 3125550147", nombre: "Bree", texto: "Hi" }) })); juzga(rr.status === 409 && (await rr.json()).motivo === "sms", "el portal ofrece abrir Mensajes");
process.env.TWILIO_SMS_NUMBER = "+16195550000"; fue = await avi.confirmaAlPaciente(T("citas_v2").at(-1), {}); juzga(fue === "texto" && sms.length === 1 && sms[0].get("To") === "+13125550147" && !/\p{Extended_Pictographic}/u.test(sms[0].get("Body")) && !plantillas.length && !m.aPacientes.length, "con Twilio, su confirmación sale por mensaje de texto", [fue, sms.map(String), plantillas]); console.log("       ", sms[0]?.get("Body").replace(/\n/g, " ⏎ "));
const tw = async (o, mala) => { const url = "https://x/api/sms", b = { From: "+13125550147", MessageSid: "SM" + Math.random(), Body: "Hi, can I move my appointment?", ...o }, sello = createHmac("sha1", "x").update(url + Object.keys(b).sort().map((k) => k + b[k]).join("")).digest("base64"); return puerta(new Request(url, { method: "POST", headers: { "x-twilio-signature": mala ? "no" : sello }, body: new URLSearchParams(b).toString() })); };
sms = []; juzga((await tw({}, true)).status === 401, "nadie se hace pasar por ella"); guion.push({ texto: "Of course, Bree. What day works for you?" }); await tw({}); juzga(sms.some((x) => /What day works/.test(x.get("Body")) && x.get("To") === "+13125550147") && !m.aPacientes.length, "contesta y Isabella le responde por ahí mismo", [sms.map(String), m.aPacientes]);
sms = []; await tw({ Body: "STOP" }); juzga(!sms.length, "si pide baja, se respeta"); guion.push({ texto: "Hello! How can we help?" }); await tw({ From: "+17735550188", Body: "hello" }); juzga(sms.length === 1 && sms[0].get("To") === "+17735550188", "a quien escribe por texto se le contesta por texto, aunque no tenga expediente", sms.map(String));
sms = []; guion.push({ texto: "Hola, con gusto." }); await entra(webhook, mensajeDe("5216640000077", "hola", "Z")); juzga(!sms.length && m.aPacientes.some((x) => /con gusto/.test(x.texto)), "y los de WhatsApp siguen en WhatsApp", [sms.length, m.aPacientes.map((x) => x.texto)]);
juzga(!m.base.rechazos.length, "la base no rechazó nada", m.base.rechazos);
console.log(`\n  ${ok}/${n}`); await new Promise((r) => setTimeout(r, 50)); process.exit(ok === n ? 0 : 1);
