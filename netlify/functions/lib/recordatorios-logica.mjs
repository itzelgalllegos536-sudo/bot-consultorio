// Los recordatorios de citas. Esto es lo que hoy hace Confirmafy.
//
// Corre solo cada hora. En cada vuelta revisa las citas de los próximos días y:
//   · 48 h antes  → manda el primer recordatorio
//   · 24 h antes  → si no ha confirmado, manda el segundo avisando que su
//                   lugar se abre para alguien más si no confirma
//   · pasado el límite → NO cancela sola: te deja el pendiente en la
//                        bandeja para que tú decidas. (Si prendes
//                        cancela_sola en las reglas, vuelve a cancelar.)
//
// Para escribirle a alguien que no nos ha escrito en las últimas 24 horas,
// WhatsApp exige una PLANTILLA aprobada por Meta. Mientras no exista, esta
// función no manda nada a esas personas: te deja el aviso en la bandeja
// para que tú les escribas. Nunca se queda callada fingiendo que mandó.
//
// Variables que hay que poner en Netlify:
//   SB_URL, SB_KEY            → la base del portal
//   WA_TEMPLATE_RECORDATORIO  → plantilla del primer recordatorio (48 h)
//   WA_TEMPLATE_SEGUNDO       → plantilla del segundo aviso (24 h, sin confirmar)
//   WA_TEMPLATE_LIBERADA      → plantilla de "tu cita quedó liberada"
//   WA_TEMPLATE_IDIOMA        → es_MX por omisión
//   WA_TEMPLATE_IDIOMA_EN     → en_US, para los pacientes marcados en inglés
//   CRON_SECRET               → opcional, para poder dispararla a mano

import {
  leerChat, guardarChat, enviarTexto, enviarPlantilla, ventanaAbierta, json,
} from "./comun.mjs";
import * as agenda from "./agenda.mjs";
import { destinoWa } from "./telefono.mjs";
import { copiaEnSuBase } from "./espejo.mjs";
import { avisaALaDoctora } from "./avisos-cita.mjs";

/* UNA sola logica. Habia dos copias: la programada traia la suya y los
   arreglos caian en la otra, la que solo se dispara a mano. */

// Una plantilla por tipo de mensaje. Meta pide que lo que se manda sea lo
// que se aprobó: no se vale usar la del recordatorio para avisar que se
// canceló. Si alguna no está puesta, ese mensaje no sale por plantilla y
// el pendiente te queda en la bandeja.
const PLANTILLAS = {
  primero: process.env.WA_TEMPLATE_RECORDATORIO || "",
  segundo: process.env.WA_TEMPLATE_SEGUNDO || "",
  liberada: process.env.WA_TEMPLATE_LIBERADA || "",
};
const PLANTILLA_IDIOMA = process.env.WA_TEMPLATE_IDIOMA || "es_MX";
const PLANTILLA_IDIOMA_EN = process.env.WA_TEMPLATE_IDIOMA_EN || "en_US";

const HORA = 60 * 60 * 1000;

/* ─────────── los textos ───────────
   Son los mismos que ella tenía en Confirmafy, nada más corregidos:
   todo de tú (antes mezclaba "tu cita" con "su portal"), y en lugar de
   "12 horas antes" va la hora límite real que calcula la agenda.        */

// La liga del portal sale por ahora: va a cambiar la forma de dar acceso.
const LINKTREE = "https://linktr.ee/draitzel";
const TEL = "(664) 763-91-46";

/* Quien lleva ESA cita. La agenda es compartida: a un paciente de la
   Dra. Karina le llegaba el recordatorio a nombre de la otra. */
const DRAS = {
  itzel : process.env.DRA_ITZEL  || "Dra. Itzel Gallegos",
  karina: process.env.DRA_KARINA || "Dra. Karina Castro",
};
const draDe = (cita) => DRAS[String(cita?.doctora || "").toLowerCase()] || DRAS.itzel;
/* En ingles se dice "Dr.", no "la Dra." */
const draEn = (d) => String(d).replace(/^Dra\.\s*/i, "Dr. ");

function primerAviso(nombre, cuando, limite, en, dra = DRAS.itzel) {
  const n = String(nombre || "").split(" ")[0];
  if (en) {
    return `Hi ${n}! Just a reminder that you have an appointment with ${draEn(dra)} \u{1F60A}\n\n\u{1F4DD} Date: ${cuando}\n\nIf we don't receive your confirmation ${limite}, it will be considered cancelled.\n\nYou can reach us on WhatsApp at ${TEL}. Could you confirm you'll be able to make it?`;
  }
  return `Hola ${n}, solo queríamos recordarte que tienes tu cita con la ${dra} \u{1F60A}\n\n\u{1F4DD} Fecha: ${cuando}\n\nSi no recibimos tu confirmación ${limite}, se considerará cancelada.\n\nImportante: puedes llamarnos o escribirnos por WhatsApp al ${TEL} \u{1F9B7} y consultar más información en ${LINKTREE}\n\n¿Podrías confirmar tu asistencia?`;
}

function segundoAviso(nombre, cuando, limite, en, dra = DRAS.itzel) {
  const n = String(nombre || "").split(" ")[0];
  if (en) {
    return `Hi ${n}, we still don't have your confirmation for your appointment with ${draEn(dra)}.\n\n\u{1F4DD} Date: ${cuando}\n\nIf we don't receive your confirmation ${limite}, it will be considered cancelled. Just reply and you're set.`;
  }
  return `Hola ${n}, todavía no tengo tu confirmación para tu cita con la ${dra}.\n\n\u{1F4DD} Fecha: ${cuando}\n\nSi no recibimos tu confirmación ${limite}, se considerará cancelada. Con que me contestes por aquí queda lista.`;
}

function avisoCancelada(nombre, cuando, en) {
  const n = String(nombre || "").split(" ")[0];
  if (en) {
    return `Hi ${n}, since we didn't get your confirmation, your appointment on ${cuando} was cancelled. If you'd still like to come, just let us know and we'll find you another time.`;
  }
  return `Hola ${n}, como no alcanzamos tu confirmación, tu cita del ${cuando} quedó cancelada. Si todavía quieres venir, escríbenos y con gusto te buscamos otro horario \u{1F9B7}`;
}

/* ─────────── mandar, por donde se pueda ───────────
   Devuelve 'texto' | 'plantilla' | 'no_se_pudo' */

async function avisar(waId, texto, cual, parametrosPlantilla, en = false, cita = null) {
  const chat = await leerChat(waId);
  /* De cual cita salio este aviso. Sin esto, cuando el paciente le pica a
     "Confirmo" o a "Reagendar" nadie sabe a que cita le dijo que si, y con
     varias citas apartadas se pone a adivinar. El mensaje ya traia la fecha
     y la hora: lo unico que faltaba era anotarlo de este lado. */
  if (cita?.id) {
    chat.citaDelAviso = { id: cita.id, fecha: cita.fecha, hora: cita.hora, ts: Date.now() };
  }
  if (ventanaAbierta(chat)) {
    await enviarTexto(waId, texto);
    chat.mensajes.push({ de: "isabella", texto, ts: Date.now() });
    await copiaEnSuBase(waId, chat.nombre || cita?.nombre, "saliente", texto, cita?.paciente_id, "sistema");
    await guardarChat(chat);
    return "texto";
  }
  const plantilla = PLANTILLAS[cual];
  if (plantilla) {
    /* El quinto dato es el encabezado: la plantilla de cita agendada
       lleva variable en el titulo. enviarPlantilla prueba con y sin el,
       asi que mandarlo no estorba a las que no lo llevan. */
    await enviarPlantilla(waId, plantilla, parametrosPlantilla,
      en ? PLANTILLA_IDIOMA_EN : PLANTILLA_IDIOMA, cita ? draDe(cita) : null);
    chat.mensajes.push({ de: "isabella", texto, ts: Date.now() });
    await copiaEnSuBase(waId, chat.nombre || cita?.nombre, "saliente", texto, cita?.paciente_id, "sistema");
    await guardarChat(chat);
    return "plantilla";
  }
  return "no_se_pudo";
}

/** Deja el pendiente en la bandeja de la doctora Y SE LO DICE en el
 *  momento, por WhatsApp o por correo. "clave" es para no repetirle lo
 *  mismo cada hora: un problema de una cita se avisa una sola vez. */
async function paraLaDoctora(waId, nombre, detalle, clave) {
  const chat = await leerChat(waId);
  chat.avisos = chat.avisos || [];
  if (clave && chat.avisos.some((a) => a.clave === clave)) return;
  if (!chat.nombre && nombre) chat.nombre = nombre;
  chat.avisos.push({ tipo: "cita", detalle, clave, ts: Date.now(), resuelto: false });
  await guardarChat(chat);
  await avisaALaDoctora(`\u26A0\uFE0F Recordatorios\n\n${detalle}`);
}

/* Mandar sin tronar: si Meta rechaza el mensaje, se regresa el motivo.
   Antes el rechazo caia en un registro que nadie lee. */
async function intenta(...datos) {
  try { return { via: await avisar(...datos), porque: "falta la plantilla en Netlify" }; }
  catch (e) { return { via: "no_se_pudo", porque: `Meta dijo: ${String(e.message || e).slice(0, 160)}` }; }
}

/* ─────────── la vuelta de cada hora ─────────── */

/* A nadie se le escribe de noche. Lo que toque de noche sale en la
   mañana. Va en hora de Tijuana: el servidor vive en otra. */
function esHoraDeEscribir() {
  const h = Number(new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Tijuana", hour: "2-digit", hourCycle: "h23",
  }).format(new Date()));
  return h >= Number(process.env.AVISOS_DESDE ?? 8) && h < Number(process.env.AVISOS_HASTA ?? 21);
}

export async function correr(req) {
  // si se dispara a mano, se pide la clave
  if (req && req.method === "GET") {
    const clave = new URL(req.url).searchParams.get("clave");
    if (process.env.CRON_SECRET && clave !== process.env.CRON_SECRET) {
      return json({ error: "Clave incorrecta" }, 401);
    }
  }

  if (!agenda.hayAgenda()) {
    console.error("Faltan SB_URL y SB_KEY: no puedo leer la agenda");
    return json({ error: "Falta configurar SB_URL y SB_KEY" }, 500);
  }

  const hecho = { primer: 0, segundo: 0, canceladas: 0, sinConfirmar: 0, sinPlantilla: 0, errores: 0 };

  try {
    const { reglas } = await agenda.cargar();
    const citas = await agenda.citasParaRevisar(3);
    // el idioma de cada paciente, para mandarle la plantilla que le toca
    const idiomas = await agenda.idiomasPorTelefono();
    const ahora = Date.now();
    const deDia = esHoraDeEscribir();
    const h1 = Number(reglas.recordatorio_1_horas || 48);
    const h2 = Number(reglas.recordatorio_2_horas || 24);

    for (const cita of citas) {
      const waId = agenda.diezDigitos(cita.telefono);
      if (waId.length < 10) continue;            // sin teléfono utilizable
      const destino = await destinoWa(cita.telefono);
      if (!destino) continue;
      const cuandoEmpieza = agenda.instanteDe(cita.fecha, cita.hora).getTime();
      const faltan = (cuandoEmpieza - ahora) / HORA;
      if (faltan <= 0) continue;                 // ya pasó

      const en = idiomas.get(waId) === "en";   // del expediente; si no dice nada, español
      const cuando = en
        ? `${agenda.fechaEnPalabras(cita.fecha, true)} at ${agenda.horaEnPalabras(cita.hora)}`
        : `${agenda.fechaEnPalabras(cita.fecha)} a las ${agenda.horaEnPalabras(cita.hora)}`;
      const limiteMs = agenda.limiteDe(cita, reglas).getTime();
      const yaVencio = ahora > limiteMs;

      try {
        /* 1 · el primero, 48 h antes.
              La plantilla dice "en 2 dias", asi que solo sale mientras
              eso sea cierto en el calendario. Antes la ventana era de
              cuatro horas y una cita apartada ya adentro se quedaba
              sin aviso. Si la cita es mañana, le toca el segundo. */
        if (deDia && !cita.recordatorio_48_en && faltan <= h1 && faltan > h2 &&
            cita.fecha >= agenda.sumaDias(agenda.hoyISO(), 2)) {
          const limite = agenda.limiteEnPalabras(cita, reglas);
          const { via, porque } = await intenta(destino, primerAviso(cita.nombre, cuando, limite, en, draDe(cita)), "primero",
            [String(cita.nombre || "").split(" ")[0], draDe(cita), cuando], en, cita);
          if (via === "no_se_pudo") {
            hecho.sinPlantilla++;
            await paraLaDoctora(destino, cita.nombre,
              `No le llegó el recordatorio a ${cita.nombre} (${cuando}). ${porque}. Lo sigo intentando cada hora; si urge, escríbele tú.`,
              `${cita.id}:primero`);
          } else {
            hecho.primer++;
            await agenda.marcarRecordatorio(cita.id, 1);
          }
          continue;
        }

        /* 2 · el segundo, 24 h antes, solo a quien no ha confirmado.
              Si el límite ya pasó no se manda: sería pedirle que confirme
              algo que en un segundo se va a cancelar. */
        if (deDia && cita.estado === "pendiente" && !cita.recordatorio_24_en && faltan <= h2 && !yaVencio) {
          const limite = agenda.limiteEnPalabras(cita, reglas);
          const { via, porque } = await intenta(destino, segundoAviso(cita.nombre, cuando, limite, en, draDe(cita)), "segundo",
            [String(cita.nombre || "").split(" ")[0], draDe(cita), cuando], en, cita);
          if (via === "no_se_pudo") {
            hecho.sinPlantilla++;
            await paraLaDoctora(destino, cita.nombre,
              `${cita.nombre} no ha confirmado su cita del ${cuando} y no le llegó el segundo recordatorio. ${porque}.`,
              `${cita.id}:segundo`);
          } else {
            hecho.segundo++;
            await agenda.marcarRecordatorio(cita.id, 2);
          }
        }

        /* 3 · ya se pasó del límite y sigue sin confirmar.
              Por decisión de la doctora, el sistema NO cancela solo:
              le deja el pendiente en la bandeja y ella decide si la deja
              o la cancela desde la agenda. Si algún día prende
              cancela_sola en las reglas, vuelve a cancelar automático. */
        if (cita.estado === "pendiente" && yaVencio) {
          if (reglas.cancela_sola === true) {
            await agenda.cancelar(cita.id, "no confirmó antes del límite");
            hecho.canceladas++;
            await avisar(destino, avisoCancelada(cita.nombre, cuando, en), "liberada",
              [String(cita.nombre || "").split(" ")[0], draDe(cita), cuando], en).catch(() => {});
            await paraLaDoctora(destino, cita.nombre,
              `Se canceló sola la cita de ${cita.nombre} del ${cuando}: no confirmó antes del límite. Ese horario ya está libre.`);
          } else if (!cita.aviso_sin_confirmar_en) {
            hecho.sinConfirmar++;
            await paraLaDoctora(destino, cita.nombre,
              `${cita.nombre} no confirmó su cita del ${cuando} y ya se pasó el límite. Tú decides: la dejas o la cancelas desde la agenda.`,
              `${cita.id}:limite`);
            await agenda.marcarAvisoSinConfirmar(cita.id).catch(() => {});
          }
        }
      } catch (e) {
        hecho.errores++;
        console.error("Cita", cita.id, "falló:", e.message);
        await paraLaDoctora(destino, cita.nombre,
          `Algo falló con el recordatorio de ${cita.nombre} (${cuando}): ${String(e.message).slice(0, 160)}`,
          `${cita.id}:error`).catch(() => {});
      }
    }
  } catch (e) {
    console.error("Recordatorios falló:", e.message);
    return json({ error: e.message, hecho }, 500);
  }

  console.log("Recordatorios:", JSON.stringify(hecho));
  return json({ ok: true, ...hecho });
}
