// La lógica de los recordatorios de citas. Esto es lo que hoy hace Confirmafy.
//
// Vive aquí, en lib/, y no como función propia, porque Netlify no deja que
// una función programada tenga su propia ruta. Hay dos envoltorios:
//   recordatorios.mjs         → corre solo cada hora
//   recordatorios-manual.mjs  → para dispararlo tú cuando quieras probar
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

/* De quien es la cita. Va SIN el articulo: la plantilla ya dice
   "con la {{2}}", y en ingles "with {{2}}". */
const FIRMA_DRA = { itzel: "Dra. Itzel Gallegos", karina: "Dra. Karina Castro" };
const FIRMA_DRA_EN = { itzel: "Dr. Itzel Gallegos", karina: "Dr. Karina Castro" };
const firmaDe = (cita, en) =>
  (en ? FIRMA_DRA_EN : FIRMA_DRA)[cita?.doctora] || (en ? FIRMA_DRA_EN : FIRMA_DRA).itzel;

function primerAviso(nombre, cuando, limite, en, dra) {
  const n = String(nombre || "").split(" ")[0];
  const d = dra || "Dra. Itzel Gallegos";
  if (en) {
    return `Hi ${n}! Just a reminder that you have an appointment with ${d} \u{1F60A}\n\n\u{1F4DD} Date: ${cuando}\n\nIf we don't receive your confirmation ${limite}, it will be considered cancelled.\n\nYou can reach us on WhatsApp at ${TEL}. Could you confirm you'll be able to make it?`;
  }
  return `Hola ${n}, solo queríamos recordarte que tienes tu cita con la ${d} \u{1F60A}\n\n\u{1F4DD} Fecha: ${cuando}\n\nSi no recibimos tu confirmación ${limite}, se considerará cancelada.\n\nImportante: puedes llamarnos o escribirnos por WhatsApp al ${TEL} \u{1F9B7} y consultar más información en ${LINKTREE}\n\n¿Podrías confirmar tu asistencia?`;
}

function segundoAviso(nombre, cuando, limite, en, dra) {
  const n = String(nombre || "").split(" ")[0];
  const d = dra || "Dra. Itzel Gallegos";
  if (en) {
    return `Hi ${n}, we still don't have your confirmation for your appointment with ${d}.\n\n\u{1F4DD} Date: ${cuando}\n\nIf we don't receive your confirmation ${limite}, it will be considered cancelled. Just reply and you're set.`;
  }
  return `Hola ${n}, todavía no tengo tu confirmación para tu cita con la ${d}.\n\n\u{1F4DD} Fecha: ${cuando}\n\nSi no recibimos tu confirmación ${limite}, se considerará cancelada. Con que me contestes por aquí queda lista.`;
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

async function avisar(waId, texto, cual, parametrosPlantilla, en = false) {
  const chat = await leerChat(waId);
  if (ventanaAbierta(chat)) {
    await enviarTexto(waId, texto);
    chat.mensajes.push({ de: "isabella", texto, ts: Date.now() });
    await guardarChat(chat);
    return "texto";
  }
  const plantilla = PLANTILLAS[cual];
  if (plantilla) {
    await enviarPlantilla(waId, plantilla, parametrosPlantilla, en ? PLANTILLA_IDIOMA_EN : PLANTILLA_IDIOMA);
    chat.mensajes.push({ de: "isabella", texto, ts: Date.now() });
    await guardarChat(chat);
    return "plantilla";
  }
  return "no_se_pudo";
}

/** Deja el pendiente en la bandeja de la doctora Y SE LO DICE.
 *
 *  Antes esto solo lo apuntaba en un rincon del almacen que ella no
 *  ve. Un recordatorio que no salia se quedaba ahi callado: la
 *  paciente sin aviso, la doctora sin enterarse. Dijo que cualquier
 *  error lo quiere en el momento, y tiene razon: un sistema que
 *  falla en silencio se ve igual que uno que funciona. */
async function paraLaDoctora(waId, nombre, detalle) {
  const chat = await leerChat(waId);
  if (!chat.nombre && nombre) chat.nombre = nombre;
  chat.avisos.push({ tipo: "cita", detalle, ts: Date.now(), resuelto: false });
  await guardarChat(chat);

  const aLaDoctora = process.env.WA_AVISOS || process.env.DOCTORA_WA;
  if (!aLaDoctora) return;
  try {
    await enviarTexto(aLaDoctora, `⚠️ Recordatorios\n\n${detalle}`);
  } catch (e) {
    console.error("No pude avisarle a la doctora:", e.message);
  }
}

/* ─────────── la vuelta de cada hora ─────────── */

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
    const h1 = Number(reglas.recordatorio_1_horas || 48);
    const h2 = Number(reglas.recordatorio_2_horas || 24);

    for (const cita of citas) {
      const waId = agenda.diezDigitos(cita.telefono);
      if (waId.length < 10) continue;            // sin teléfono utilizable
      const destino = "52" + waId;               // México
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
              Se manda solo entre las 48 y las 44 horas para que el texto
              "en 2 días" sea cierto. Como esto corre cada hora, hay cuatro
              oportunidades de agarrarlo. Si la cita se creó con menos de
              44 h de anticipación, se salta este y va directo al segundo. */
        /* ── LA VENTANA ERA DE CUATRO HORAS ───────────────────
           Antes el primer recordatorio solo salia si faltaban entre
           44 y 48 horas. Si esa vuelta no corria, o si la cita se
           aparto ya adentro de esa franja, el recordatorio no salia
           NUNCA: a las 43 horas ya estaba fuera y nadie lo retomaba.
           Por eso la doctora no recibio ni una confirmacion en sus
           citas de prueba.

           Ahora el primero cubre de 24 a 48 horas: si una vuelta se
           pierde, la siguiente lo recoge. Abajo de 24 toma el
           segundo, asi que no se enciman. */
        if (!cita.recordatorio_48_en && faltan <= h1 && faltan > h2) {
          const limite = agenda.limiteEnPalabras(cita, reglas);
          const dra = firmaDe(cita, en);
          const via = await avisar(destino, primerAviso(cita.nombre, cuando, limite, en, dra), "primero",
            [String(cita.nombre || "").split(" ")[0], dra, cuando], en);
          if (via === "no_se_pudo") {
            hecho.sinPlantilla++;
            await paraLaDoctora(destino, cita.nombre,
              `No pude mandar el recordatorio de ${cita.nombre} (${cuando}): hace más de 24 h que no escribe y falta la plantilla aprobada en Meta. Escríbele tú.`);
          } else {
            hecho.primer++;
            await agenda.marcarRecordatorio(cita.id, 1);
          }
          continue;
        }

        /* 2 · el segundo, 24 h antes, solo a quien no ha confirmado.
              Si el límite ya pasó no se manda: sería pedirle que confirme
              algo que en un segundo se va a cancelar. */
        if (cita.estado === "pendiente" && !cita.recordatorio_24_en && faltan <= h2 && !yaVencio) {
          const limite = agenda.limiteEnPalabras(cita, reglas);
          const dra = firmaDe(cita, en);
          const via = await avisar(destino, segundoAviso(cita.nombre, cuando, limite, en, dra), "segundo",
            [String(cita.nombre || "").split(" ")[0], dra, cuando], en);
          if (via === "no_se_pudo") {
            hecho.sinPlantilla++;
            await paraLaDoctora(destino, cita.nombre,
              `${cita.nombre} no ha confirmado su cita del ${cuando} y no pude escribirle (sin plantilla aprobada). Revísalo.`);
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
              [String(cita.nombre || "").split(" ")[0], cuando], en).catch(() => {});
            /* la de "tu cita quedó liberada" no cambió: sigue con dos */
            await paraLaDoctora(destino, cita.nombre,
              `Se canceló sola la cita de ${cita.nombre} del ${cuando}: no confirmó antes del límite. Ese horario ya está libre.`);
          } else if (!cita.aviso_sin_confirmar_en) {
            hecho.sinConfirmar++;
            await paraLaDoctora(destino, cita.nombre,
              `${cita.nombre} no confirmó su cita del ${cuando} y ya se pasó el límite. Tú decides: la dejas o la cancelas desde la agenda.`);
            await agenda.marcarAvisoSinConfirmar(cita.id).catch(() => {});
          }
        }
      } catch (e) {
        hecho.errores++;
        console.error("Cita", cita.id, "falló:", e.message);
      }
    }
  } catch (e) {
    console.error("Recordatorios falló:", e.message);
    return json({ error: e.message, hecho }, 500);
  }

  console.log("Recordatorios:", JSON.stringify(hecho));
  return json({ ok: true, ...hecho });
}
