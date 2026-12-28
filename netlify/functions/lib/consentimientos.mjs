/* ═══════════════════════════════════════════════════════════════════
   EL CONSENTIMIENTO, POR MENSAJE

   El paciente recibe una liga, lee su documento, lo firma con el dedo y
   queda en su expediente. La firma de la doctora (y los testigos cuando
   tocan) se ponen en el consultorio, ya que le resolvio sus dudas.

   Un solo formato que no sea el correcto no sirve de nada, asi que solo
   sale el del tratamiento exacto. Lo que no tiene formato (implantes,
   carillas, ortodoncia...) no se manda: se le avisa a ella.
   ═══════════════════════════════════════════════════════════════════ */
import { createHash, randomBytes } from "node:crypto";
import * as agenda from "./agenda.mjs";
import * as T from "./consent-textos.mjs";
import { CUERPOS_EN, TITULOS_EN } from "./consent-en.mjs";
import { leerChat, guardarChat, enviarTexto, ventanaAbierta } from "./comun.mjs";
import { destinoWa } from "./telefono.mjs";
import { copiaEnSuBase } from "./espejo.mjs";
import { mandaEsta } from "./plantillas.mjs";
import { mandaCorreo, MARCO } from "./correos.mjs";
import { haySms, mandaSms, sinAcentos } from "./sms.mjs";
import { avisaALaDoctora } from "./avisos-cita.mjs";

const { sbGet, sbPost, sbPatch } = agenda;
export const PLANTILLA_CONSENT = process.env.WA_TEMPLATE_CONSENTIMIENTO || "consentimiento_firma";
const PAGINA = process.env.URL_FIRMA || "https://consultorio-ig.netlify.app/firma.html";
const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
const codigo = () => [...randomBytes(18)].map((b) => LETRAS[b % LETRAS.length]).join("");
const llano = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const larga = (iso) => { const [a, m, d] = String(iso || "").slice(0, 10).split("-").map(Number); return a ? `${d} de ${MESES[m - 1]} de ${a}` : ""; };
const largaEn = (iso) => iso ? new Date(String(iso).slice(0, 10) + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" }) : "";
const nombreCompleto = (p) => [p.nombre, p.apellidos].filter(Boolean).join(" ");
const corto = (p) => String(p.nombre_corto || p.nombre || "").trim().split(/\s+/)[0];

/* ── que formato le toca ── la regla es la del portal */
export const sugerido = T.consentSugerido;
export function claveDe(nombre, cat) {
  if (cat?.consent_clave === "no") return null;
  if (cat?.consent_clave) return cat.consent_clave;
  if (cat?.consent_plantilla_id) return `cust_${cat.consent_plantilla_id}`;
  return sugerido(nombre);
}

/** Lo que tiene que firmar para una cita: { docs, sinFormato, yaFirmados } */
export async function docsDeCita(cita, paciente) {
  const [cat, planes, hechos] = await Promise.all([
    sbGet("catalogo_tratamientos", "select=*"),
    sbGet("planes_v2", `paciente_id=eq.${paciente.id}&estado=eq.activo&select=id`),
    sbGet("consentimientos_v2", `paciente_id=eq.${paciente.id}&estado=eq.vigente&select=id,plantilla_clave,tratamiento_id,firmado_en`),
  ]);
  const trats = planes.length ? await sbGet("tratamientos_v2", `plan_id=in.(${planes.map((p) => p.id).join(",")})&completado=is.false&select=id,plan_id,nombre,pieza,catalogo_id`) : [];
  const lista = Array.isArray(cita.tratamientos) && cita.tratamientos.length
    ? cita.tratamientos.map((x) => (typeof x === "string" ? { nombre: x } : x))
    : String(cita.tratamiento || "").split(/\s*(?:\+|,| y )\s*/).filter(Boolean).map((nombre) => ({ nombre, catalogo_id: cita.catalogo_id }));
  const docs = [], sinFormato = [], yaFirmados = [], corte = Date.now() - 45 * 864e5;
  for (const x of lista) {
    const c = cat.find((k) => k.id === x.catalogo_id && (lista.length === 1 || llano(k.nombre) === llano(x.nombre))) || cat.find((k) => llano(k.nombre) === llano(x.nombre));
    const clave = claveDe(x.nombre || c?.nombre, c);
    if (!clave) { if (c?.consent_clave !== "no" && T.consentFalta(x.nombre)) sinFormato.push(x.nombre); continue; }
    const suyos = trats.filter((t) => t.id === x.id || t.id === x.tratamiento_id || (c && t.catalogo_id === c.id) || llano(t.nombre) === llano(x.nombre));
    const uno = suyos.length === 1 ? suyos[0] : suyos.find((t) => t.id === x.id || t.id === x.tratamiento_id) || null;
    const ya = hechos.find((h) => h.plantilla_clave === clave && (uno && h.tratamiento_id ? h.tratamiento_id === uno.id : +new Date(h.firmado_en) > corte));
    if (ya) { yaFirmados.push({ id: ya.id, nombre: x.nombre }); continue; }
    const diente = x.pieza || uno?.pieza || "", igual = docs.find((d) => d.clave === clave);
    if (igual) { if (diente) igual.diente = [...new Set([...igual.diente.split(", "), diente])].filter(Boolean).join(", "); igual.tratamiento_id = null; continue; }
    docs.push({ clave, nombre: x.nombre || c?.nombre, diente, tratamiento_id: uno?.id || null, plan_id: uno?.plan_id || null });
  }
  return { docs, sinFormato, yaFirmados };
}

/* ── los datos que van dentro del documento ── */
async function datosDe(p, doc = {}) {
  const cfg = Object.fromEntries((await sbGet("config_v2", "key=in.(clinica_dir,clinica_tel,clinica_email)&select=key,value").catch(() => [])).map((x) => [x.key, x.value]));
  return { pacienteNombre: nombreCompleto(p), fechaNac: larga(p.fecha_nacimiento), nacEn: largaEn(p.fecha_nacimiento), tel: p.telefono || "", diente: doc.diente || "", piezas: doc.diente || "",
    doctoraNombre: T.DOCTORA_NOMBRE, doctoraCedula: T.DOCTORA_CEDULA, lugar: "Tijuana, Baja California", fechaLarga: larga(agenda.hoyISO()), campos: { ...(doc.campos || {}) }, cfg };
}
/* El texto se congela al mandarlo: lo que el paciente leyo es lo que firma. */
async function congela(doc, p) {
  const d = await datosDe(p, doc);
  if (doc.clave === "ortodoncia") d.orto = T.ortoConsent((await sbGet("ortodoncia_v2", `paciente_id=eq.${p.id}&estado=eq.activo&limit=1`).catch(() => []))[0], p.tiene_seguro);
  if (doc.clave.startsWith("cust_")) {
    const [m] = await sbGet("plantillas_consentimientos_v2", `id=eq.${doc.clave.slice(5)}&limit=1`);
    if (!m) throw new Error("Ese formato ya no está");
    const campos = {}, faltan = [];
    for (const c of T.camposDe(m.texto)) { const v = T.campoSugerido(c, d); if (v) campos[c] = v; else faltan.push(c); }
    return { ...doc, titulo: m.titulo, crudo: m.texto, campos, faltan };
  }
  const tpl = T.CONSENT_TEMPLATES.find((t) => t.clave === doc.clave);
  if (!tpl) throw new Error("No encontré ese formato");
  return { ...doc, titulo: tpl.titulo, titulo_en: TITULOS_EN[doc.clave], cuerpo: T.CONSENT_BODIES[doc.clave](d), cuerpo_en: CUERPOS_EN[doc.clave](d) };
}
const cuerpoDe = (doc, campos) => doc.crudo ? T.cuerpoPropio({ texto: doc.crudo }, { campos: { ...doc.campos, ...campos } }) : doc.cuerpo;

export const ligaDe = (l) => `${PAGINA}?c=${l.codigo}`;

/** Crea la liga, o devuelve la que ya tenia sin firmar para lo mismo. */
export async function creaLiga({ paciente, cita = null, docs }) {
  if (!docs?.length) throw new Error("No hay nada que firmar");
  const llave = (l) => l.map((d) => `${d.clave}·${d.diente || ""}·${d.tratamiento_id || ""}`).sort().join("|");
  const vivas = await sbGet("consent_ligas_v2", `paciente_id=eq.${paciente.id}&estado=in.(lista,enviada,abierta,sin_mandar)&vence_en=gt.${encodeURIComponent(new Date().toISOString())}`);
  const misma = vivas.find((l) => (l.cita_id || null) === (cita?.id || null) && llave(l.docs) === llave(docs));
  if (misma) return misma;
  const listos = []; for (const d of docs) listos.push(await congela(d, paciente));
  const vence = Math.max(Date.now() + 7 * 864e5, cita ? +agenda.instanteDe(cita.fecha, "23:59") + 864e5 : 0);
  const l = await sbPost("consent_ligas_v2", { codigo: codigo(), paciente_id: paciente.id, cita_id: cita?.id || null, docs: listos, idioma: paciente.idioma === "en" ? "en" : "es", estado: "lista", vence_en: new Date(vence).toISOString() });
  return l;
}

/* ── lo que dice el mensaje ── */
export function textos(paciente, cita, liga) {
  const en = paciente.idioma === "en", n = corto(paciente), url = ligaDe(liga);
  const que = cita ? (en ? `appointment on ${agenda.fechaEnPalabras(cita.fecha, true)}` : `cita del ${agenda.fechaEnPalabras(cita.fecha)}`) : en ? "treatment" : "tratamiento";
  return { en, n, url, que,
    largo: en ? `Hello, ${n}. Before your ${que}, we need you to read and sign your informed consent. You can do it from your phone using this link:\n${url}\nIf you have any questions, please write to us here.`
      : `Hola, ${n}. Antes de su ${que} necesitamos que lea y firme su consentimiento informado. Puede hacerlo desde su celular en esta liga:\n${url}\nSi tiene alguna duda, escríbanos por aquí.`,
    sms: sinAcentos(en ? `Dr. Itzel Gallegos dental office: please read and sign your consent before your visit ${url}` : `Consultorio Dra. Itzel Gallegos: lea y firme su consentimiento antes de su visita ${url}`) };
}

/** Lo manda. por: whatsapp | sms | correo | liga (solo la da) */
export async function mandaLiga({ liga, paciente, cita = null, por = "whatsapp" }) {
  const t = textos(paciente, cita, liga), marca = async (canal) => {
    const ya = new Date().toISOString();
    await sbPatch("consent_ligas_v2", `id=eq.${liga.id}`, { estado: liga.estado === "abierta" ? "abierta" : "enviada", canal, enviado_en: ya, detalle: null });
    if (cita) await sbPatch("citas_v2", `id=eq.${cita.id}`, { consent_enviado_en: ya });
    return { ok: true, como: canal, ...t };
  };
  if (por === "liga") return { ok: true, como: "liga", ...t };
  if (por === "correo") {
    if (!paciente.email) throw new Error("No tiene correo en su expediente");
    await mandaCorreo({ para: paciente.email, asunto: t.en ? "Your informed consent · Dr. Itzel Gallegos" : "Su consentimiento informado · Dra. Itzel Gallegos",
      html: MARCO(t.en ? "Your informed consent" : "Su consentimiento informado", `<p style="font-size:15px;color:#241F1E;margin:0 0 20px;line-height:1.6">${T.esc(t.en ? `Hello, ${t.n}. Before your ${t.que}, we need you to read and sign your informed consent. It takes a few minutes and you can do it from your phone.` : `Hola, ${t.n}. Antes de su ${t.que} necesitamos que lea y firme su consentimiento informado. Toma unos minutos y puede hacerlo desde su celular.`)}</p><p style="text-align:center;margin:0"><a href="${t.url}" style="display:inline-block;background:#1B1A1A;color:#fff;text-decoration:none;border-radius:99px;padding:13px 26px;font-size:15px;font-weight:600">${t.en ? "Read and sign" : "Leer y firmar"}</a></p>`) });
    return marca("correo");
  }
  if (!paciente.telefono) throw new Error("No tiene teléfono en su expediente");
  const wa = await destinoWa(paciente.telefono);
  if (!wa) throw new Error("Su teléfono está incompleto");
  const chat = await leerChat(wa);
  if (por === "sms" || chat.canal === "sms") {
    if (!haySms()) throw new Error(por === "sms" ? "Los mensajes de texto todavía no están conectados" : "No usa WhatsApp: mándaselo por mensaje de texto");
    await mandaSms(wa, t.sms); return marca("sms");
  }
  if (ventanaAbierta(chat)) await enviarTexto(wa, t.largo);
  else await mandaEsta(wa, PLANTILLA_CONSENT, [t.n, t.que, t.url], t.en);
  chat.mensajes.push({ de: "isabella", texto: t.largo, ts: Date.now() }); chat.actualizado = Date.now();
  await guardarChat(chat);
  await copiaEnSuBase(wa, chat.nombre || nombreCompleto(paciente), "saliente", t.largo, paciente.id, "sistema");
  return marca("whatsapp");
}

/* ── lo que ve el paciente ── */
const deCodigo = async (c) => /^[A-Za-z0-9]{18}$/.test(String(c || "")) ? (await sbGet("consent_ligas_v2", `codigo=eq.${c}&limit=1`))[0] || null : null;
const edad = (nac) => nac ? Math.floor((Date.now() - +new Date(String(nac).slice(0, 10) + "T12:00Z")) / 31557600000) : null;
export async function paraFirmar(c) {
  const l = await deCodigo(c);
  if (!l || l.estado === "cancelada") return { estado: "no" };
  if (l.estado === "firmada" || l.estado === "firmando") return { estado: "firmada", idioma: l.idioma };
  if (+new Date(l.vence_en) < Date.now()) return { estado: "vencida", idioma: l.idioma };
  const [p] = await sbGet("pacientes_v2", `id=eq.${l.paciente_id}&limit=1`);
  if (!p) return { estado: "no" };
  if (!l.abierto_en) await sbPatch("consent_ligas_v2", `id=eq.${l.id}`, { estado: "abierta", abierto_en: new Date().toISOString() });
  const e = edad(p.fecha_nacimiento);
  return { estado: "abierta", idioma: l.idioma, nombre: corto(p), completo: nombreCompleto(p), menor: e !== null && e < 18, sms: p.canal === "sms",
    docs: l.docs.map((d) => ({ titulo: d.titulo, titulo_en: d.titulo_en || null, html: cuerpoDe(d, {}), html_en: d.cuerpo_en || null, faltan: d.faltan || [] })) };
}
const aparato = (ua) => /iPhone/i.test(ua) ? "iPhone" : /iPad/i.test(ua) ? "iPad" : /Android/i.test(ua) ? "teléfono Android" : /Mac|Windows/i.test(ua) ? "computadora" : "su dispositivo";
const hoyHora = () => { const h = agenda.hhmmDeAhora(); return `${larga(agenda.hoyISO())} · ${agenda.horaEnPalabras(h)}`; };

export async function firma(c, b, { ua = "", ip = "" } = {}) {
  const l = await deCodigo(c);
  if (!l || l.estado === "cancelada") return { error: "no" };
  if (["firmada", "firmando"].includes(l.estado)) return { estado: "firmada" };
  if (+new Date(l.vence_en) < Date.now()) return { error: "vencida" };
  const trazo = String(b.firma || ""), nombre = String(b.nombre || "").replace(/\s+/g, " ").trim().slice(0, 90), parentesco = String(b.parentesco || "").trim().slice(0, 40);
  if (!/^data:image\/png;base64,[A-Za-z0-9+/=]{400,400000}$/.test(trazo)) return { error: "firma" };
  if (nombre.length < 4 || !/\s/.test(nombre)) return { error: "nombre" };
  const [p] = await sbGet("pacientes_v2", `id=eq.${l.paciente_id}&limit=1`); if (!p) return { error: "no" };
  const e = edad(p.fecha_nacimiento), repre = Boolean(b.representa);
  if (e !== null && e < 18 && !repre) return { error: "menor" };
  if (repre && !parentesco) return { error: "parentesco" };
  if (!Array.isArray(b.leidos) || l.docs.some((_, i) => b.leidos[i] !== true)) return { error: "leer" };
  const campos = l.docs.map((d, i) => Object.fromEntries((d.faltan || []).map((k) => [k, String(b.campos?.[i]?.[k] || "").trim().slice(0, 200)])));
  if (l.docs.some((d, i) => (d.faltan || []).some((k) => !campos[i][k]))) return { error: "campos" };
  /* dos toques al boton no firman dos veces */
  const mia = await sbPatch("consent_ligas_v2", `id=eq.${l.id}&estado=in.(lista,enviada,abierta,sin_mandar)`, { estado: "firmando" });
  if (!mia) return { estado: "firmada" };
  const ya = new Date().toISOString(), firmas = { paciente: trazo }, ids = [];
  try {
    for (const [i, doc] of l.docs.entries()) {
      const d = { ...(await datosDe(p, doc)), pacienteNombre: repre ? `${nombre} (${parentesco}), en representación de ${nombreCompleto(p)}` : nombreCompleto(p) };
      const texto = `${T.membreteConsent(d)}\n<h2 class="cf-titulo">${T.esc(doc.titulo)}</h2>\n${cuerpoDe(doc, campos[i])}`
        + (l.idioma === "en" && doc.cuerpo_en ? `<div class="cf-ingles"><h2 class="cf-titulo">${T.esc(doc.titulo_en)}</h2><p><b>English version read by the patient before signing.</b></p>${doc.cuerpo_en}</div>` : "")
        + T.bloqueFirmas(d) + T.selloConsent({ lugar: "Firmado a distancia por el paciente", selloTexto: `${hoyHora()} · desde ${aparato(ua)}` });
      const g = await sbPost("consentimientos_v2", { paciente_id: p.id, plantilla_clave: doc.clave, titulo: doc.titulo, paciente_nombre: nombreCompleto(p), paciente_fecha_nac: larga(p.fecha_nacimiento) || null,
        diente: doc.diente || null, piezas: doc.diente || null, tratamiento_id: doc.tratamiento_id || null, plan_id: doc.plan_id || null, especialista_nombre: T.DOCTORA_NOMBRE, especialista_cedula: T.DOCTORA_CEDULA,
        datos: { firmas, a_distancia: true, falta_doctora: true, aparato: aparato(ua), firmo: nombre, parentesco: repre ? parentesco : null, idioma: l.idioma, campos: { ...doc.campos, ...campos[i] }, testigos: ["", ""], testigos_cedula: ["", ""], fotos: [], nota: "", lugar: "A distancia", texto },
        pdf_hash: createHash("sha256").update(texto + JSON.stringify(firmas)).digest("hex"), dispositivo: ua.slice(0, 180), firmado_en: ya, estado: "vigente" });
      ids.push(g.id);
      await sbPost("consentimientos_auditoria", { consentimiento_id: g.id, evento: "firmado_a_distancia", detalle: { liga: l.id, canal: l.canal, enviado_en: l.enviado_en, abierto_en: l.abierto_en, ip, firmo: nombre, parentesco: repre ? parentesco : null }, dispositivo: ua.slice(0, 180) }).catch((x) => console.error("Bitácora:", x.message));
    }
    await sbPatch("consent_ligas_v2", `id=eq.${l.id}`, { estado: "firmada", firmado_en: ya });
  } catch (x) {
    console.error("Firma a distancia:", x.message);
    /* si ya entro alguno no se reabre: firmaria dos veces el primero */
    await sbPatch("consent_ligas_v2", `id=eq.${l.id}`, ids.length ? { estado: "firmada", firmado_en: ya, detalle: `faltaron ${l.docs.length - ids.length}` } : { estado: "abierta" }).catch(() => {});
    if (!ids.length) return { error: "guardar" };
  }
  if (l.cita_id) await sbPatch("citas_v2", `id=eq.${l.cita_id}`, { consent_firmado_en: ya, consentimiento_id: ids[0] }).catch(() => {});
  await avisaALaDoctora(`✍️ ${nombreCompleto(p)} firmó su consentimiento${ids.length < l.docs.length ? " (uno no se guardó, que lo firme contigo)" : ""}:\n${l.docs.slice(0, ids.length).map((d) => `• ${d.nombre || d.titulo}${d.diente ? ` · ${d.diente}` : ""}`).join("\n")}\n\nFalta tu firma: la pones en el portal el día de su cita.`).catch(() => {});
  return { estado: "firmada" };
}

/* ── los que salen solos ──
   Entre 9 y 7, solo de citas de ella, apartadas de verdad (si hay anticipo,
   ya pagado) y de quien ya tiene expediente. */
export async function automaticos() {
  const { reglas } = await agenda.cargar(), hora = Math.floor(agenda.minutosDeAhora() / 60) % 24, hechos = [];
  if (reglas.consent_auto === false || hora < 9 || hora >= 19) return hechos;
  const horas = Number(reglas.consent_horas_antes ?? 48), tope = Date.now() + horas * 36e5, hoy = agenda.hoyISO();
  const citas = await sbGet("citas_v2", `fecha=gte.${hoy}&fecha=lte.${agenda.sumaDias(hoy, Math.ceil(horas / 24) + 1)}&estado=in.(pendiente,confirmada)&consent_enviado_en=is.null&consent_firmado_en=is.null&paciente_id=not.is.null&limit=60`);
  const avisos = [];
  for (const c of citas) {
    const cuando = +agenda.instanteDe(c.fecha, c.hora);
    if (cuando > tope || cuando < Date.now() || (c.doctora && c.doctora !== "itzel") || (c.pago_requerido && c.pago_estado !== "pagado")) continue;
    try {
      const [ya] = await sbGet("consent_ligas_v2", `cita_id=eq.${c.id}&limit=1`); if (ya) continue;
      const [p] = await sbGet("pacientes_v2", `id=eq.${c.paciente_id}&limit=1`); if (!p) continue;
      const { docs, sinFormato } = await docsDeCita(c, p);
      if (!docs.length) { if (sinFormato.length) await sbPost("consent_ligas_v2", { codigo: codigo(), paciente_id: p.id, cita_id: c.id, docs: [], estado: "sin_formato", detalle: sinFormato.join(", "), vence_en: new Date(cuando + 864e5).toISOString() }); continue; }
      const l = await creaLiga({ paciente: p, cita: c, docs });
      try { await mandaLiga({ liga: l, paciente: p, cita: c }); hechos.push({ cita: c.id, estado: "enviado" }); }
      catch (e) {
        let salio = false;
        if (haySms() && p.telefono) try { await mandaLiga({ liga: l, paciente: p, cita: c, por: "sms" }); salio = true; } catch (e2) { console.error("Consentimiento por SMS:", e2.message); }
        if (!salio) {
          await sbPatch("consent_ligas_v2", `id=eq.${l.id}`, { estado: "sin_mandar", detalle: /132001|does not exist/i.test(e.message) ? "Meta todavía no aprueba la plantilla" : String(e.message).slice(0, 160) });
          avisos.push(nombreCompleto(p));
        }
        hechos.push({ cita: c.id, estado: salio ? "sms" : "no salió" });
      }
    } catch (e) { console.error("Consentimiento de la cita", c.id, e.message); }
  }
  if (avisos.length) await avisaALaDoctora(`📄 No pude mandar el consentimiento de ${avisos.join(", ")}. En Hoy lo puedes mandar por mensaje de texto, correo o WhatsApp.`).catch(() => {});
  return hechos;
}
