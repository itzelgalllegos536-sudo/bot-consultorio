/* ═══════════════════════════════════════════════════════════════════
   AVISAR QUE HAY CITA

   Faltaba esto: alguien agendaba desde la página, pagaba su liga de
   Clip, y no pasaba nada más. Ni al paciente le llegaba confirmación
   ni a la doctora le avisaba nadie. La única señal era la pantalla
   del navegador, que se cierra y se acabó.

   Dos avisos, por caminos distintos a propósito:

     Al PACIENTE · nunca nos ha escrito —llegó por la web—, así que
       la ventana de 24 horas de WhatsApp está cerrada y Meta solo
       deja plantilla aprobada. Se prueban las que haya configuradas,
       en los idiomas con los que Meta las registra, igual que los
       recordatorios. Si ninguna pega, NO se finge que se mandó: se
       devuelve "no_se_pudo" y la doctora se entera para escribirle.

     A la DOCTORA · texto libre a su número, que sí nos escribe.

   Nada de aquí tira un error hacia arriba: si el aviso falla, la cita
   y el pago ya quedaron guardados y eso es lo que no se puede perder.
   ═══════════════════════════════════════════════════════════════════ */

import * as agenda from "./agenda.mjs";
import {
  leerChat, guardarChat, enviarTexto, enviarPlantilla, ventanaAbierta,
} from "./comun.mjs";
import { mandaCorreo, correoParaPaciente } from "./correos.mjs";
import { politicaDeCitas } from "./tipos.mjs";
import { destinoWa } from "./telefono.mjs";
import { copiaEnSuBase } from "./espejo.mjs";

const WA_AVISOS = (process.env.WA_AVISOS || "5216647639146").replace(/\D/g, "");
const DRA = "Dra. Itzel Gallegos";
/* Quien lleva ESA cita. Las plantillas de Meta traen la variable de
   doctora justo para esto, pero el codigo mandaba siempre la misma:
   a un paciente de la Dra. Karina le llegaba su confirmacion a nombre
   de la otra. La agenda es compartida, asi que la cita ya dice de
   quien es; de ahi sale. */
const DRAS = {
  itzel : process.env.DRA_ITZEL  || "Dra. Itzel Gallegos",
  karina: process.env.DRA_KARINA || "Dra. Karina Castro",
};
const draDe = (cita) => DRAS[String(cita?.doctora || "").toLowerCase()] || DRA;

/* La de confirmación primero; si no está puesta, la del recordatorio
   sirve igual porque lleva los mismos tres datos. */
const PLANTILLAS = [
  process.env.WA_TEMPLATE_CONFIRMA,
  process.env.WA_TEMPLATE_RECORDATORIO,
].filter(Boolean);

/* Para el momento de pagar: solo la de cita confirmada, sin caerse a
   la del recordatorio, que dice otra cosa. */
const SOLO_CONFIRMA = [process.env.WA_TEMPLATE_CONFIRMA].filter(Boolean);

const IDIOMA = process.env.WA_TEMPLATE_IDIOMA || "es_MX";
const IDIOMA_EN = process.env.WA_TEMPLATE_IDIOMA_EN || "en_US";
const idiomasDe = (base) => [...new Set([base, "es", "es_MX", "es_ES"])];


const dinero = (n, m) =>
  (m || "MXN").toUpperCase() === "USD" ? `US$${n}` : `$${n}`;

/* ── el texto, cuando sí se puede escribir libre ─────────────────── */
const MAPA = "https://share.google/cOq4crKpGiykG6nUD";
const DIRECCION = "Calz. Defensores de Baja California 40, Buena Vista, Tijuana";

function textoParaPaciente({ nombre, cuando, pagado, monto, moneda, en, dra = DRA, tratamiento = "" }) {
  const n = String(nombre || "").trim().split(/\s+/)[0];
  const $ = `${dinero(monto, moneda)}${String(moneda || "MXN").toUpperCase() === "USD" ? "" : " MXN"}`;
  const Cuando = cuando.charAt(0).toUpperCase() + cuando.slice(1);
  const que = tratamiento ? `🦷 ${tratamiento}\n` : "";
  if (en) {
    const d = String(dra).replace(/^Dra\.\s*/i, "Dr. ");
    return (pagado
      ? `Thank you, ${n}. We received your payment of ${$} and your appointment with ${d} is confirmed.`
      : `Hi ${n}, your appointment with ${d} is scheduled.`) +
      `\n\n${que}📅 ${Cuando}\n📍 ${DIRECCION}\n${MAPA}\n\n` +
      `There is a 15-minute grace period.` +
      (pagado ? ` You can reschedule with 24 hours' notice.` : "") +
      `\nIf you have any questions, message us here.` + (pagado ? " See you soon!" : "");
  }
  return (pagado
    ? `Gracias, ${n}. Recibimos tu pago de ${$} y tu cita con la ${dra} quedó confirmada.`
    : `Hola, ${n}. Tu cita con la ${dra} quedó agendada.`) +
    `\n\n${que}📅 ${Cuando}\n📍 ${DIRECCION}\n${MAPA}\n\n` +
    `Contamos con 15 minutos de tolerancia.` +
    (pagado ? ` Puedes cambiar tu cita avisando con 24 horas de anticipación.` : "") +
    `\nSi tienes alguna duda, escríbenos por aquí.` + (pagado ? " ¡Te esperamos!" : "");
}

/* Por que no se pudo mandar la ultima plantilla. Se guarda para que
   el aviso a la doctora diga el motivo y no solo "no pego": sin el
   motivo, una plantilla que falla se ve igual que una que no existe,
   y no hay manera de saber que arreglar. */
let ultimoMotivo = null;

async function plantillaComoSea(destino, params, en, cuales = PLANTILLAS, dra = DRA) {
  const idiomas = en ? [...new Set([IDIOMA_EN, "en", "en_US"])] : idiomasDe(IDIOMA);
  ultimoMotivo = cuales.length ? null : "no hay plantilla configurada";
  for (const nombre of cuales) {
    for (const idioma of idiomas) {
      try {
        /* El quinto dato es el encabezado. La plantilla de cita
           agendada lleva variable en el TITULO -"Cita agendada con la
           {{1}}"- ademas de las del cuerpo, y sin el Meta rechaza el
           mensaje entero. enviarPlantilla prueba con y sin el, asi que
           mandarlo aqui no estorba a las plantillas que no lo llevan. */
        await enviarPlantilla(destino, nombre, params, idioma, dra);
        return true;
      } catch (e) {
        ultimoMotivo = `${nombre} (${idioma}): ${String(e.message || e).slice(0, 160)}`;
        /* nombre o idioma que no existe: se sigue probando. Cualquier
           otra cosa (token, número, límite de Meta) no se arregla
           probando más, así que se corta. */
        if (!/132001|132000|does not exist|no existe/i.test(String(e.message || ""))) {
          console.error("Plantilla falló:", e.message);
          return false;
        }
      }
    }
  }
  return false;
}

/** Confirma al paciente. Devuelve 'texto' | 'plantilla' | 'no_se_pudo'. */
/* De cual cita salio el ultimo aviso que le mandamos.
   La confirmacion de cita nueva usa la MISMA plantilla con los botones
   Confirmo y Reagendar que el recordatorio, asi que si no se anota,
   cuando el paciente le pica no hay de donde saber a que cita le dijo
   que si: con varias apartadas se cae al respaldo -la mas proxima- y
   puede no ser la suya. El recordatorio ya lo anotaba; faltaba aqui. */
async function anotaLaCita(destino, cita) {
  if (!destino || !cita?.id) return;
  try {
    const chat = await leerChat(destino);
    chat.citaDelAviso = { id: cita.id, fecha: cita.fecha, hora: cita.hora, ts: Date.now() };
    if (!chat.nombre && cita.nombre) chat.nombre = cita.nombre;
    await guardarChat(chat);
  } catch (e) {
    /* Anotarlo es una ayuda, no un requisito: si falla, el aviso sale igual. */
    console.error("No pude anotar la cita del aviso:", e.message);
  }
}

export async function confirmaAlPaciente(cita, { pagado = false, monto = null, moneda = "MXN" } = {}) {
  const destino = await destinoWa(cita?.telefono);
  if (!destino) return "no_se_pudo";
  await anotaLaCita(destino, cita);

  let en = false;
  try {
    const mapa = await agenda.idiomasPorTelefono();
    en = (mapa.get(agenda.diezDigitos(cita.telefono)) || "").startsWith("en");
  } catch {
    /* sin el mapa se asume español, que es lo más común */
  }

  const cuando = en
    ? `${agenda.fechaEnPalabras(cita.fecha, true)} at ${agenda.horaEnPalabras(cita.hora)}`
    : `${agenda.fechaEnPalabras(cita.fecha)} a las ${agenda.horaEnPalabras(cita.hora)}`;
  /* La política va en el WhatsApp solo cuando ya pagó: es el momento
     en que el dinero ya cambió de manos y donde de verdad importa que
     la haya leído. Antes de pagar la lee en la página. */
  const politica = "";   // la completa va en el correo; aqui solo lo de las 24 horas
  const dra = draDe(cita);
  /* con la ventana abierta la liga va de una vez; con la plantilla no
     cabe, y sale en cuanto conteste */
  let porPagar = "";
  const ligaSuya = async () => {
    if (pagado || !cita.id) return "";
    try {
      const { cobroPendiente, enDinero } = await import("./cobro.mjs");
      const c = await cobroPendiente(cita);
      if (!c?.liga) return "";
      return en
        ? `\n\nTo secure your spot, pay ${enDinero(c.monto, c.moneda)} here:\n${c.liga}`
        : `\n\nLa cita se confirma con tu pago por adelantado de ${enDinero(c.monto, c.moneda)}. Puedes realizarlo aquí:\n${c.liga}`;
    } catch (e) { console.error("Liga en la confirmación:", e.message); return ""; }
  };
  const texto = textoParaPaciente({ nombre: cita.nombre, cuando, pagado, monto, moneda, en, dra, tratamiento: cita.tratamiento }) +
    (politica ? `\n\n${politica}` : "");

  try {
    const chat = await leerChat(destino);
    if (ventanaAbierta(chat)) {
      porPagar = await ligaSuya();
      await enviarTexto(destino, texto + porPagar);
      chat.mensajes.push({ de: "isabella", texto: texto + porPagar, ts: Date.now() });
      if (!chat.nombre && cita.nombre) chat.nombre = cita.nombre;
      await guardarChat(chat);
      await copiaEnSuBase(destino, chat.nombre, "saliente", texto + porPagar, cita.paciente_id, "sistema");
      return "texto";
    }
  } catch (e) {
    console.error("No pude leer el chat:", e.message);
  }

  /* ── la plantilla correcta para este momento ───────────────────
     WhatsApp no deja texto libre a quien no nos ha escrito en 24
     horas: solo plantillas aprobadas por Meta.

     Cuando ya pago, la que va es la de cita confirmada, y SOLO esa.
     Antes se caia a la del recordatorio si la primera no estaba
     puesta, y eso le mandaba al paciente "tienes cita en 2 dias,
     confirma o reagenda" en el momento de pagar: no confirma el
     pago, le pide confirmar una cita que puede ser de la proxima
     semana, y arranca el flujo de confirmacion dias antes de tiempo.

     Mejor que no salga nada -el correo lleva la confirmacion
     completa- que mandar el mensaje equivocado. */
  const primerNombre = String(cita.nombre || "").split(" ")[0];
  /* Siempre la de cita agendada, pague o no. Antes, cuando no habia
     pagado, se permitia caer a la del recordatorio -"tienes cita en 2
     dias, confirma o reagenda"- y eso le llegaba al paciente en el
     momento de agendar: le pide confirmar una cita que puede ser de la
     proxima semana y arranca el flujo de confirmacion dias antes de
     tiempo. Esa plantilla es del trabajo de las 48 horas, no de aqui.
     Si la de cita agendada no esta puesta, mejor que no salga nada por
     WhatsApp: el correo lleva la confirmacion completa. */
  const cuales = SOLO_CONFIRMA;
  const fue = await plantillaComoSea(destino, [primerNombre, dra, cuando], en, cuales, dra);
  if (fue) {
    /* que se vea en la bandeja y que Isabella sepa que ya se mando */
    try {
      const chat = await leerChat(destino);
      chat.mensajes.push({ de: "isabella", texto, ts: Date.now() });
      await guardarChat(chat);
    } catch (e) { console.error("No pude anotar la confirmación:", e.message); }
    await copiaEnSuBase(destino, cita.nombre, "saliente", texto, cita.paciente_id, "sistema");
    return "plantilla";
  }
  return `no_se_pudo:${ultimoMotivo || "sin motivo"}`;
}

/* El correo va además del WhatsApp, no en su lugar. El WhatsApp puede
   no salir —ventana cerrada, plantilla que no pega—; el correo no
   depende de nada de eso, y al paciente le queda algo que puede volver
   a abrir el día de su cita para ver la dirección. */
export async function correoDe(cita) {
  const suyo = String(cita?.email || "").trim();
  if (suyo || !cita?.paciente_id) return suyo;
  try {
    const [p] = await agenda.sbGet("pacientes_v2", `id=eq.${cita.paciente_id}&select=correo&limit=1`);
    return String(p?.correo || "").trim();
  } catch { return ""; }
}

export async function correoAlPaciente(cita, opciones = {}) {
  const para = await correoDe(cita);
  if (!para || !para.includes("@")) return false;
  try {
    let en = false;
    try {
      const mapa = await agenda.idiomasPorTelefono();
      en = (mapa.get(agenda.diezDigitos(cita.telefono || "")) || "").startsWith("en");
    } catch {}
    const politica = await politicaDeCitas(en).catch(() => "");
    const { asunto, html } = correoParaPaciente(cita, { ...opciones, en, politica });
    await mandaCorreo({ para, asunto, html });
    return true;
  } catch (e) {
    console.error("No pude mandarle el correo al paciente:", e.message);
    return false;
  }
}

/* ── avisarle a la doctora, por donde se pueda ────────────────────
   WhatsApp no deja que un número de empresa le escriba a alguien que
   no ha escrito en las últimas 24 horas. Como ella casi no le escribe
   a Isabella —habla con los pacientes desde otro teléfono—, esa
   ventana se cierra sola y Meta rebota los avisos. Pasaba en silencio:
   el sistema creía que avisó y ella no recibía nada.

   Por eso el correo. No depende de ninguna ventana, y es el único
   canal que siempre va a llegar. El WhatsApp se intenta primero
   porque es donde lo va a ver al momento; el correo entra cuando el
   WhatsApp no se pudo. */
const CORREO_AVISOS = process.env.CORREO_AVISOS || "itzelgalllegos536@gmail.com";

export async function avisaALaDoctora(texto) {
  let porWhats = false;
  if (WA_AVISOS) {
    try {
      await enviarTexto(WA_AVISOS, texto);
      porWhats = true;
    } catch (e) {
      console.error("No pude avisarle por WhatsApp:", e.message);
    }
  }
  if (porWhats) return true;

  try {
    const { mandaCorreo } = await import("./correos.mjs");
    const titulo = String(texto).split("\n")[0].slice(0, 80);
    await mandaCorreo({
      para: CORREO_AVISOS,
      asunto: titulo,
      html:
        `<pre style="font-family:system-ui,-apple-system,sans-serif;font-size:15px;` +
        `color:#241F1E;white-space:pre-wrap;margin:0">${String(texto)
          .replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>` +
        `<p style="font-family:system-ui;font-size:12.5px;color:#857B79;margin-top:22px">` +
        `Te llegó por correo porque WhatsApp no dejó mandártelo: no le has escrito a Isabella ` +
        `en las últimas 24 horas. Mándale cualquier mensaje y vuelven a llegarte por ahí.</p>`,
    });
    return true;
  } catch (e) {
    console.error("Tampoco pude avisarle por correo:", e.message);
    return false;
  }
}

/** El aviso de que entró una cita, con lo que la doctora necesita ver. */
export async function avisaCitaNueva(cita, { pagado, monto, moneda, via }) {
  const cuando = `${agenda.fechaEnPalabras(cita.fecha)} a las ${agenda.horaEnPalabras(cita.hora)}`;
  const cabeza = pagado ? "💳 Cita pagada" : "🗓️ Cita nueva (falta el pago)";
  const porQue = String(via || "").startsWith("no_se_pudo:")
    ? String(via).slice("no_se_pudo:".length)
    : null;
  const avisado = porQue
    ? `\n\n⚠️ No le llegó por WhatsApp. Le mandé el correo con su confirmación; si quieres que le llegue por WhatsApp, escríbele tú.\n\nMeta dijo:\n${porQue}`
    : via === "no_se_pudo"
      ? "\n\n⚠️ No pude mandarle la confirmación: no nos ha escrito y la plantilla de Meta no pegó. Escríbele tú."
      : via
        ? "\n\nYa le confirmé por WhatsApp."
        : "";
  return avisaALaDoctora(
    `${cabeza}\n\n${cita.nombre || "Sin nombre"}\n${cita.telefono || "sin teléfono"}\n${cuando}` +
      (cita.tratamiento ? `\n${cita.tratamiento}` : "") +
      (pagado && monto ? `\nPagó ${dinero(monto, moneda)}` : "") +
      avisado
  );
}
