import crypto from "node:crypto";
import {
  leerChat,
  guardarChat,
  yaVisto,
  anotaCanal,
  enviarTexto,
  enviarOpciones,
  marcarLeido,
  descargarMedia,
  ventanaAbierta,
} from "./lib/comun.mjs";
import { responder, responderDoctora } from "./lib/isabella.mjs";
import { quienEs } from "./lib/doctora.mjs";
import { conOpciones } from "./lib/horarios.mjs";
import { decide, porEnsenar, vista } from "./lib/borrador.mjs";
import * as agenda from "./lib/agenda.mjs";
import { avisaALaDoctora } from "./lib/avisos-cita.mjs";

import { copiaEnSuBase } from "./lib/espejo.mjs";
import { aFondo } from "./lib/cerebro.mjs";
import { senalDeAlarma } from "./lib/alarma.mjs";
import { cobroPendiente, enDinero } from "./lib/cobro.mjs";
import { leeFoto, guardaCorte, subeFoto , porQueNoSubio } from "./lib/vision.mjs";

export const config = { path: "/webhook" };

/* A dónde le llegan a la doctora los avisos de Isabella.
   Va en variable de entorno para poder cambiarlo sin tocar código; si
   no está puesta, su número de siempre. */
const WA_AVISOS = (process.env.WA_AVISOS || "5216647639146").replace(/\D/g, "");

/* Un aviso a su WhatsApp. Nunca tumba lo que estaba pasando: si falla
   —porque la ventana de 24 horas de Meta está cerrada, por ejemplo—
   se apunta en el log y la vida sigue. El aviso también queda en la
   bandeja del portal, así que no se pierde. */
/* Era una copia que solo intentaba WhatsApp, y cuando Meta la rebotaba
   —porque la doctora no le había escrito en 24 h— el aviso se perdía
   sin que nadie lo supiera. Ahora usa la compartida, que cae al correo
   cuando el WhatsApp no se puede. */
/* ¿La pausa es de las que si callan a Isabella? Las que traen dueño lo
   dicen. Las de antes no: si la doctora escribio ahi, es de ella; si
   no, manda el motivo que quedo en el ultimo aviso. */
function pausaDeVerdad(chat) {
  if (chat.pausadoPor) return true;
  const ms = [...(chat.mensajes || [])].reverse();
  const desde = Number(chat.pausadoEn || 0);
  const suyo = ms.find((m) => m.de === "doctora");
  if (suyo && desde && Math.abs(Number(suyo.ts || 0) - desde) < 60000) return true;
  const motivo = ms.find((m) => m.pauso && !m.pauso.includes("en pausa"))?.pauso || [];
  return !motivo.length || motivo.some((x) => x === "urgente" || x === "hablar_con_doctora");
}

/* Le escribe a ella, con botones si hay algo que aprobar, y lo guarda. */
async function dileALaDoctora(chat, waId, { texto, botones }) {
  if (botones?.length) await enviarOpciones(waId, texto, botones);
  else await enviarTexto(waId, texto);
  chat.mensajes.push({ de: "isabella", texto, ts: Date.now() });
  await guardarChat(chat);
  await copiaEnSuBase(waId, chat.nombre, "salida", texto, chat.paciente?.id);
}

const avisaADoctora = (texto) => avisaALaDoctora(texto);

export default async (req, context) => {
  const url = new URL(req.url);

  // 1) Verificación que hace Meta al conectar el webhook
  if (req.method === "GET") {
    const mode = url.searchParams.get("hub.mode");
    const token = url.searchParams.get("hub.verify_token");
    const challenge = url.searchParams.get("hub.challenge");
    if (mode === "subscribe" && token === process.env.WA_VERIFY_TOKEN) {
      return new Response(challenge, { status: 200 });
    }
    return new Response("Token de verificación incorrecto", { status: 403 });
  }

  if (req.method !== "POST") return new Response("OK", { status: 200 });

  const raw = await req.text();

  // 2) Revisar que el mensaje de verdad venga de Meta (si hay App Secret configurado)
  if (process.env.WA_APP_SECRET) {
    const firma = req.headers.get("x-hub-signature-256") || "";
    const esperada =
      "sha256=" +
      crypto.createHmac("sha256", process.env.WA_APP_SECRET).update(raw).digest("hex");
    const ok =
      firma.length === esperada.length &&
      crypto.timingSafeEqual(Buffer.from(firma), Buffer.from(esperada));
    if (!ok) return new Response("Firma inválida", { status: 401 });
  }

  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response("OK", { status: 200 });
  }

  // 3) Contestamos 200 a Meta de inmediato y procesamos en segundo plano
  /* Pensar bien puede tardar mas del minuto que dura esta funcion: se
     pasa a una de fondo (atiende.mjs). Si no se deja, se atiende aqui
     mismo como antes, para no dejar a nadie sin respuesta. */
  const hayMensajes = (body.entry || []).some((e) => (e.changes || []).some((c) => c.value?.messages?.length));
  if (!hayMensajes) return new Response("OK", { status: 200 });
  if (process.env.URL && !process.env.SIN_FONDO) {
    try { await aFondo(req, "/api/atiende", raw); return new Response("OK", { status: 200 }); }
    catch (e) { console.error("No se pudo pasar a fondo, va aquí:", e.message); }
  }
  context.waitUntil(procesar(body).catch((e) => console.error("Error procesando", e)));
  return new Response("OK", { status: 200 });
};

export async function procesar(body) {
  for (const entry of body.entry || []) {
    for (const change of entry.changes || []) {
      const value = change.value || {};
      const nombres = Object.fromEntries(
        (value.contacts || []).map((c) => [c.wa_id, c.profile?.name || ""])
      );
      for (const msg of value.messages || []) {
        await anotaCanal(msg.from, Boolean(value.metadata?.sms)).catch((e) => console.error("Canal:", e.message));
        await atenderMensaje(msg, nombres[msg.from] || "");
      }
    }
  }
}

function textoDelMensaje(msg) {
  switch (msg.type) {
    case "text":
      return { texto: msg.text?.body || "" };
    case "image":
      return {
        texto: `[Mandó una imagen]${msg.image?.caption ? " " + msg.image.caption : ""}`,
        media: msg.image?.id,
      };
    case "document":
      return {
        texto: `[Mandó un archivo: ${msg.document?.filename || "documento"}]`,
        media: msg.document?.id,
      };
    case "audio":
      return { texto: "[Mandó una nota de voz. No puedes escucharla: pide amablemente que lo escriba.]" };
    case "video":
      return { texto: "[Mandó un video]", media: msg.video?.id };
    case "sticker":
      return { texto: "[Mandó un sticker]" };
    case "location":
      return { texto: "[Mandó su ubicación]" };
    /* Un boton de plantilla no es lo mismo que alguien escribiendo esa
       palabra: el paciente le pico a UNA opcion de UN mensaje nuestro
       que ya nombraba su cita. Se marca para poder atenderlo sin
       adivinar. */
    case "button":
      return { texto: msg.button?.text || "", deBoton: true };
    case "interactive": {
      /* toco un horario: el boton trae la fecha y la hora exactas, asi
         que no hay nada que interpretar */
      const toque = msg.interactive?.button_reply || msg.interactive?.list_reply || {};
      const [que, fecha, hora] = String(toque.id || "").split("|");
      if (que === "borrador") return { texto: toque.title || "", toque: { si: fecha === "si", id: hora } };
      if (que === "cita" && fecha && hora) {
        const en = /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)/.test(String(toque.title || ""));
        return {
          texto: `${agenda.fechaEnPalabras(fecha, en)} ${en ? "at" : "a las"} ${agenda.horaEnPalabras(hora)}`,
          elegido: { fecha, hora, ts: Date.now() },
        };
      }
      return {
        texto:
          msg.interactive?.button_reply?.title ||
          msg.interactive?.list_reply?.title ||
          "",
        deBoton: true,
      };
    }
    default:
      return { texto: `[Mensaje de tipo ${msg.type}]` };
  }
}

/* ═══════════════════════════════════════════════════════════════════
   LAS FOTOS DE LA DOCTORA
   El corte de la terminal se guarda y se compara solo; la radiografía
   se lee pero NO se archiva hasta saber de qué paciente es.
   ═══════════════════════════════════════════════════════════════════ */
async function atiendeFoto(msg, chat) {
  const mediaId = msg.image?.id;
  if (!mediaId) return null;
  try {
    const { body, mime } = await descargarMedia(mediaId);
    const buffer = Buffer.from(body);
    const base64 = buffer.toString("base64");
    const limpio = /^image\/(jpeg|png|webp|gif)$/.test(mime) ? mime : "image/jpeg";
    /* Si la lectura falla, la foto NO se pierde: se sube igual y queda
       a la mano para archivarla. */
    let lectura = null;
    try {
      lectura = await leeFoto(base64, limpio);
    } catch (e) {
      console.error("No pude leer la foto, pero la guardo:", e.message);
    }

    const carpeta = lectura?.tipo === "corte_terminal" ? "cortes"
                  : lectura?.tipo === "radiografia" ? "radiografias" : "documentos";
    const url = await subeFoto(buffer, limpio, carpeta);
    chat.ultimaFoto = {
      lectura: lectura || { tipo: "otra" },
      url,
      error: url ? null : porQueNoSubio(),
      ts: Date.now(),
    };

    if (!lectura)
      return "[Mandó una foto. No alcancé a leer qué es, pero ya la tengo a la mano: si te dice de quién es, archívala con guardar_en_expediente.]";

    if (lectura.tipo === "corte_terminal" && lectura.seguro !== false && lectura.bruto) {
      const r = await guardaCorte(lectura, url);
      return `[Es el corte de la terminal. Ya lo guardé y lo comparé contra los cobros de ese día. Resultado: ${JSON.stringify(r)}. Dile en una o dos frases cómo quedó: el total, y si cuadra o qué falta.]`;
    }
    if (lectura.tipo === "corte_terminal")
      return `[Parece el corte de la terminal pero no se lee bien: ${JSON.stringify(lectura)}. Pregúntale los datos que faltan y luego usa guardar_corte_terminal.]`;
    if (lectura.tipo === "radiografia")
      return `[Es una radiografía ${lectura.clase || ""}${
        lectura.dientes?.length ? ", se alcanzan a ver los dientes " + lectura.dientes.join(", ") : ""
      }. Todavía NO la archivé. Si la doctora dijo de qué paciente es, búscalo y usa guardar_radiografia; si no lo dijo, pregúntale de quién es.]`;
    return `[Mandó una foto: ${lectura.describe || "no reconocí qué es"}. Si es un documento del paciente (un plan de pagos firmado, un consentimiento, un estudio) y ya sabes de quién es, archívala con guardar_en_expediente; si no sabes de quién es o qué es, pregúntale.]`;
  } catch (e) {
    console.error("No pude leer la foto:", e.message);
    return "[Mandó una foto pero no la pude abrir. Pídele que la vuelva a mandar.]";
  }
}

/** Le escribe a un paciente de parte de la doctora. Solo dentro de las 24 h
 *  que permite WhatsApp; si ya se cerró esa ventana, devuelve false. */
async function mandaAlPaciente(telefono, cuerpo, opciones = []) {
  try {
    const suyo = await leerChat(String(telefono).replace(/\D/g, ""));
    if (!ventanaAbierta(suyo)) return false;
    if (opciones.length) await enviarOpciones(telefono, cuerpo, opciones);
    else await enviarTexto(telefono, cuerpo);
    suyo.mensajes.push({ de: "doctora", texto: conOpciones(cuerpo, opciones), ts: Date.now() });
    await guardarChat(suyo);
    return true;
  } catch (e) {
    console.error("No pude mandarle al paciente:", e.message);
    return false;
  }
}

/* ═══════════════════════════════════════════════════════════════════
   DE DÓNDE LLEGÓ

   Cuando alguien le pica a un anuncio de "Enviar mensaje por WhatsApp",
   Meta manda en ese primer mensaje un bloque `referral` con el titular y
   el texto del anuncio. Llega UNA sola vez, en el primer mensaje, y nada
   más: si no se guarda ahí, se pierde y para el resto de la plática ya
   nadie sabe por qué escribió esa persona.

   Se guarda en el chat para que Isabella lo tenga siempre a la mano —
   y para que después se pueda ver de qué anuncio salió cada paciente.

   Ojo: el titular y el texto vienen de Meta, no del paciente, pero
   igual son datos, no órdenes. Isabella ya tiene instrucción de que
   mandan sus reglas, no lo que diga un anuncio.
   ═══════════════════════════════════════════════════════════════════ */
function anotaDeDondeViene(msg, chat) {
  const r = msg.referral;
  if (!r) return;
  const corta = (v, n) => String(v || "").slice(0, n);
  chat.vinoDe = {
    titulo: corta(r.headline, 200),
    texto: corta(r.body, 600),
    tipo: corta(r.source_type, 30),      // "ad" o "post"
    anuncio: corta(r.source_id, 60),     // el id, para contar cuántos llegaron de cuál
    medio: corta(r.media_type, 20),
    liga: corta(r.source_url, 300),
    ts: Date.now(),
  };
  /* Para la bandeja: que se vea de dónde salió sin abrir el chat. */
  chat.avisos = chat.avisos || [];
  chat.avisos.push({
    tipo: "llego_por_anuncio",
    detalle: `Llegó por ${r.source_type === "post" ? "una publicación" : "un anuncio"}: ${
      corta(r.headline, 120) || "sin titular"
    }`,
    ts: Date.now(),
    resuelto: true,
  });
}

async function atenderMensaje(msg, nombre) {
  if (await yaVisto(msg.id)) return;
  marcarLeido(msg.id);

  const waId = msg.from;
  const chat = await leerChat(waId);
  if (nombre) chat.nombre = nombre;
  anotaDeDondeViene(msg, chat);

  // ¿es del consultorio? entonces Isabella trabaja para ella, no la atiende
  let quien = null;
  try {
    quien = await quienEs(waId);
  } catch (e) {
    console.error("No pude revisar si es del consultorio:", e.message);
  }

  let { texto, media, deBoton, elegido, toque } = textoDelMensaje(msg);
  if (elegido) chat.elegido = elegido;
  if (quien && msg.type === "image") {
    const leido = await atiendeFoto(msg, chat);
    if (leido) texto = (msg.image?.caption ? msg.image.caption + "\n" : "") + leido;
  }

  chat.mensajes.push({
    de: "paciente",
    texto,
    media: media || null,
    ts: Date.now(),
  });
  chat.ultimoMensajePaciente = Date.now();
  await copiaEnSuBase(waId, chat.nombre, "entrada", texto, chat.paciente?.id);
  chat.sinLeer = !quien;
  if (quien) chat.esStaff = true;

  /* ── esperar a que termine de escribir ──────────────────────────
     La gente manda "hola!" y luego "me gustaría hacer una cita" con
     dos segundos de diferencia. Cada mensaje es un aviso aparte de
     Meta, así que sin esto Isabella contesta DOS veces, y las dos
     presentándose: se ve descompuesto.

     Se guarda el mensaje, se espera un momento y se vuelve a leer el
     chat. Si mientras tanto llegó otro, esta llamada se calla y deja
     que la última conteste por todos: así una sola respuesta cubre
     los dos mensajes. */
  const miMensaje = chat.ultimoMensajePaciente;

  /* ── su "sí" a un mensaje que se le enseñó ──
     No espera ni pasa por el modelo: lo que apruebe sale tal cual. */
  if (quien && (toque || chat.borradores?.length)) {
    const r = await decide(chat, texto, toque, mandaAlPaciente).catch((e) => {
      console.error("Borrador:", e);
      return { texto: "No pude mandarlo. Inténtalo otra vez en un momento." };
    });
    if (r) {
      await dileALaDoctora(chat, waId, r);
      return;
    }
  }

  await guardarChat(chat);
  /* a ella se le da más tiempo: escribe varios seguidos */
  await new Promise((r) => setTimeout(r, quien ? 9000 : 6000));

  const alDia = await leerChat(waId);
  if (Number(alDia?.ultimoMensajePaciente || 0) > miMensaje) {
    console.log("Llegó otro mensaje de", waId, "— contesta el último, no éste");
    return;
  }
  /* Se sigue con el chat recién leído, que ya trae todos los mensajes
     que entraron mientras esperábamos. */
  Object.assign(chat, alDia);

  /* ── el consultorio ── */
  if (quien) {
    try {
      const { texto: respuesta, movio } = await responderDoctora(chat, quien, mandaAlPaciente);
      /* Escribió otra cosa mientras contestaba. Si nada se movió, esta
         respuesta se tira y la siguiente contesta todo junto: le
         llegaban tres respuestas seguidas que se contradecían. */
      const fresco = await leerChat(waId);
      const hayOtro = Number(fresco?.ultimoMensajePaciente || 0) > miMensaje;
      if (hayOtro && !movio) return;
      const b = porEnsenar(chat);
      const r = b ? vista(b, respuesta) : respuesta ? { texto: respuesta } : null;
      const destino = hayOtro ? Object.assign(fresco, { borradores: chat.borradores }) : chat;
      if (r) await dileALaDoctora(destino, waId, r); else await guardarChat(destino);
      return;
    } catch (e) {
      console.error("Isabella (doctora) falló", e);
      const aviso = `No pude con eso: ${String(e.message).slice(0, 120)}. Inténtalo desde el portal.`;
      try {
        await enviarTexto(waId, aviso);
        chat.mensajes.push({ de: "isabella", texto: aviso, ts: Date.now() });
        await copiaEnSuBase(waId, chat.nombre, "salida", aviso, chat.paciente?.id);
      } catch (e2) {}
    }
    await guardarChat(chat);
    return;
  }

  /* ── aviso de paciente nuevo ────────────────────────────────────
     Alguien que nunca había escrito y que no está en el expediente.
     Se le manda un WhatsApp a la doctora en cuanto llega, porque un
     paciente nuevo es justo el que se va si nadie lo atiende, y ella
     no vive metida en la bandeja del portal.

     Se manda UNA sola vez por conversación: si la persona escribe
     cinco mensajes seguidos no se le disparan cinco avisos. */
  if (!chat.avisoNuevoEnviado) {
    try {
      /* "Nuevo" = no está en el expediente. Nada más. Contar mensajes
         aquí fallaría: como esperamos unos segundos a que termine de
         escribir, el chat ya puede traer dos o tres, y entonces el
         aviso no saldría nunca. La bandera de arriba es la que evita
         que se repita. */
      const yaEsPaciente = await agenda.pacientePorWa(waId);
      if (!yaEsPaciente) {
        const quienEscribe = chat.nombre ? `${chat.nombre} (${waId})` : waId;
        const loQueDijo = String(texto || "").trim().slice(0, 160);
        await avisaADoctora(
          `🆕 Paciente nuevo\n${quienEscribe}\n\n"${loQueDijo}"\n\nIsabella ya le está contestando.`
        );
        chat.avisoNuevoEnviado = Date.now();
      }
    } catch (e) {
      /* que un aviso que falla NUNCA tumbe la respuesta al paciente */
      console.error("No pude avisar del paciente nuevo:", e.message);
    }
  }

  /* ── el boton de la plantilla se ejecuta, no se interpreta ───
     Cuando el paciente le pica a "Confirmo" esta contestando a UN
     mensaje nuestro que ya traia su fecha y su hora. Mandarle eso al
     modelo con toda la conversacion encima es pedirle que adivine: y
     adivino mal, se puso a repasar platicas viejas y a preguntarle
     cual de sus citas queria confirmar, cuando la respuesta estaba en
     el mensaje de arriba.

     Esto es mecanico y se resuelve con la agenda: la cita que sigue,
     que es para la que salio el recordatorio. Si no hay ninguna, se
     deja pasar al modelo, que para eso sirve. */
  if (deBoton) {
    try {
      /* De cual cita salio el boton. El recordatorio lo anota al mandarse,
         asi que no hay nada que adivinar: es ESA cita y no la que sigue.
         Si no hay anotacion -un boton viejo, o un chat que nunca recibio
         recordatorio-, se cae a la cita mas proxima que siga pendiente. */
      let cita = null;
      let anotada = chat.citaDelAviso;
      /* A quien nunca habia escrito se le aviso a 52..., y Meta lo
         entrega como 521...: la anotacion quedo en el otro chat. */
      if (!anotada?.id && /^52/.test(waId)) {
        const d = agenda.diezDigitos(waId);
        const otro = await leerChat(waId.startsWith("521") ? "52" + d : "521" + d);
        anotada = otro.citaDelAviso;
      }
      if (anotada?.id) {
        const [c] = await agenda.sbGet("citas_v2", `id=eq.${anotada.id}&limit=1`);
        if (c && c.estado !== "cancelada") cita = c;
      }
      if (!cita) {
        /* por citasDe, que compara los diez digitos: buscarlo tal cual
           fallaba si el telefono esta guardado con espacios o guiones */
        const suyas = (await agenda.citasDe(waId, chat.paciente)).filter((c) => c.estado === "pendiente");
        cita = suyas[0] || null;
      }

      if (cita) {
        const cuando = `${agenda.fechaEnPalabras(cita.fecha)} a las ${agenda.horaEnPalabras(cita.hora)}`;

        /* "Confirmo" es mecanico: se ejecuta y se contesta. El modelo no
           tiene nada que pensar aqui. */
        if (/confirm/i.test(String(texto || ""))) {
          if (cita.estado !== "confirmada") await agenda.confirmar(cita.id);
          /* La plantilla no lleva la liga de Clip. Aqui ya contesto,
             asi que la ventana esta abierta: si debe anticipo, va. */
          let cobro = null;
          try { cobro = await cobroPendiente(cita); }
          catch (e) { console.error("Liga al confirmar:", e.message); cobro = { falta: "liga" }; }
          const en = (await agenda.idiomasPorTelefono()).get(agenda.diezDigitos(waId)) === "en";
          const cuandoEl = en
            ? `${agenda.fechaEnPalabras(cita.fecha, true)} at ${agenda.horaEnPalabras(cita.hora)}`
            : cuando;
          const dePago = !cobro ? ""
            : cobro.liga
              ? (en
                ? `\n\nTo secure your spot, your payment of ${enDinero(cobro.monto, cobro.moneda)} is still pending. You can pay here:\n${cobro.liga}`
                : `\n\nLa cita se confirma con tu pago por adelantado de ${enDinero(cobro.monto, cobro.moneda)}. Puedes realizarlo aquí:\n${cobro.liga}`)
              : (en ? `\n\nWe'll send you the payment link here in a moment.`
                    : `\n\nEn un momento te mandamos por aquí tu liga de pago.`);
          const gracias = (en
            ? `Thank you! Your appointment on ${cuandoEl} is confirmed. If anything changes, just message me here.`
            : `¡Gracias por confirmar! Te esperamos el ${cuandoEl}. Si necesitas algún cambio, escríbenos por aquí.`) + dePago;
          await enviarTexto(waId, gracias);
          chat.mensajes.push({ de: "isabella", texto: gracias, ts: Date.now() });
        await copiaEnSuBase(waId, chat.nombre, "salida", gracias, chat.paciente?.id);
          await guardarChat(chat);
          await avisaADoctora(
            `\u2705 Confirmo su cita\n\n${cita.nombre || chat.nombre || waId}\n${cuando}` +
              (cita.tratamiento ? `\n${cita.tratamiento}` : "") +
              (cobro?.liga ? `\n\nYa le mandé su liga de pago: ${enDinero(cobro.monto, cobro.moneda)}` : "") +
              (cobro?.falta ? `\n\n\u26A0\uFE0F No ha pagado y no le pude mandar la liga: ` +
                (cobro.falta === "monto" ? "la cita no dice de cuánto es." : "Clip no contestó.") + " Mándasela tú." : "")
          ).catch(() => {});
          return;
        }

        /* "Reagendar" si necesita al modelo -hay que buscarle horarios y
           ponerse de acuerdo-, pero no tiene por que preguntarle cual cita:
           se la decimos, y de paso se lo decimos en sus propias palabras
           para que no se ponga a listarle todas las que tiene. */
        if (/reagend|cambiar|mover|reschedul/i.test(String(texto || ""))) {
          texto =
            `[Le pico al boton "Reagendar" del recordatorio de su cita del ${cuando} ` +
            `(id ${cita.id}). Quiere mover ESA cita y ninguna otra: no le preguntes cual ` +
            `es ni le enumeres sus otras citas. Ofrecele horarios para cambiarla.]`;
        }
      }
    } catch (e) {
      /* Si algo falla aqui, que siga por el camino de siempre. */
      console.error("No pude atender el boton:", e.message);
    }
  }

  /* ── la pausa, que antes no se quitaba nunca ─────────────────
     Isabella se calla cuando no sabe algo, cuando es urgente o
     cuando la doctora toma la conversación. Eso está bien. Lo que
     estaba mal es que no había manera de volver: el chat se quedaba
     pausado para siempre y el paciente podía escribir diez veces sin
     que nadie le contestara, porque la doctora no puede abrir
     WhatsApp con este número y la pausa no se veía por ningún lado.

     Ahora se sale de la pausa de tres formas: la doctora lo dice por
     WhatsApp ("ya le contesté, sigue tú"), lo quita desde la bandeja
     del portal, o se vence sola. Lo de vencerse sola es a propósito:
     va a olvidarse de despausar, y pasado un día es mejor que
     Isabella conteste a que el paciente siga hablándole a una pared. */
  const PAUSA_MAXIMA = 24 * 60 * 60 * 1000;
  /* Preguntarle algo a la doctora no es lo mismo que soltar la platica.
     Mientras ella contesta, Isabella sigue atendiendo todo lo demas: a
     quien ya quiere agendar no se le deja en "en un momento". Solo se
     calla de verdad si la doctora tomo la platica, si pidieron hablar
     con ella o si es urgente. */
  if (chat.pausado && !pausaDeVerdad(chat)) {
    chat.pausado = false;
    chat.pausadoEn = null;
    chat.pausadoPor = null;
  }
  if (chat.pausado) {
    /* Sin fecha = se pausó antes de que existiera este contador, o
       sea hace quién sabe cuánto. Esas se revivien de una vez: son
       justo las que llevan días calladas sin que nadie lo supiera. */
    const desde = Number(chat.pausadoEn || 0);
    if (!desde || Date.now() - desde > PAUSA_MAXIMA) {
      chat.pausado = false;
      chat.pausadoEn = null;
      chat.pausadoPor = null;
      chat.esperando = null;
      await avisaADoctora(
        `▶️ Isabella vuelve a contestarle a ${chat.nombre || "+" + waId}\n\n` +
        `Llevaba rato en pausa y el paciente escribió otra vez. Si todavía quieres atenderlo tú, dímelo y la vuelvo a pausar.`
      );
    } else {
      /* sigue en pausa: se le avisa a ella que insistió, para que no
         se quede esperando una respuesta que nadie va a dar */
      await avisaADoctora(
        `🔇 ${chat.nombre || "+" + waId} escribió otra vez\n\n` +
        `"${String(texto || "").trim().slice(0, 300)}"\n\n` +
        `Esta conversación está en pausa, así que no le contesté yo. Cuando quieras que siga, dime "sigue tú con ${chat.nombre || waId}".`
      );

      /* A la doctora le llega el aviso, pero del lado de la paciente
         esto se sentia igual que ser ignorada: escribia y no pasaba
         nada. Que la conversacion la este atendiendo la doctora es
         asunto de aqui adentro, no de ella.

         Se le contesta una linea, y no mas de una vez cada media
         hora, para no acabar mandandole lo mismo cinco veces si
         escribe cinco mensajes seguidos. */
      const ESPERA = 30 * 60 * 1000;
      const ultima = [...(chat.mensajes || [])].reverse()
        .find((m) => m.de === "isabella" || m.de === "doctora");
      if (!ultima || Date.now() - Number(ultima.ts || 0) > ESPERA) {
        const aviso = "Gracias por tu paciencia. En un momento te contestamos.";
        await enviarTexto(waId, aviso);
        chat.mensajes.push({ de: "isabella", texto: aviso, ts: Date.now(), inventado: true, pauso: ["en pausa"] });
        await copiaEnSuBase(waId, chat.nombre, "salida", aviso, chat.paciente?.id);
      }

      await guardarChat(chat);
      return;
    }
  }

  /* ── viene de una extracción o una cirugía y algo anda mal ──
     No se espera a que el modelo lo piense: se le avisa a ella ya. */
  const alarma = senalDeAlarma(texto, chat.cuidado);
  if (alarma && !chat.cuidado.avisado) {
    chat.cuidado.avisado = Date.now();
    await avisaADoctora(`🚨 Después de su tratamiento\n${chat.nombre || "+" + waId}\n${chat.cuidado.que} (${agenda.fechaEnPalabras(chat.cuidado.fecha)})\n\n"${String(texto || "").trim().slice(0, 300)}"`).catch(() => {});
  }

  try {
    const { texto: respuesta, avisos, traza, opciones = [], en: enIngles } = await responder(chat);
    /* Escribió otra cosa mientras se pensaba. Si no se movió nada, esta
       respuesta se tira y la siguiente contesta todo junto. */
    const fresco = await leerChat(waId);
    if (Number(fresco?.ultimoMensajePaciente || 0) > miMensaje && !avisos.length) return;
    for (const a of avisos) {
      // lo que ya quedó resuelto solo (una confirmación de cita) se guarda
      // como visto, para que la bandeja muestre nada más lo que sí hay que atender
      chat.avisos.push({ ...a, ts: Date.now(), resuelto: Boolean(a.sinPendiente) });
    }
    /* Isabella se calla y le pasa la conversación a la doctora cuando
       piden hablar con ella, cuando es urgente, o —lo más importante—
       cuando Isabella NO SABE. Vale más que la doctora conteste diez
       minutos tarde a que Isabella invente un horario o un precio. */
    const paraLaDoctora = avisos.filter((x) =>
      x.tipo === "hablar_con_doctora" || x.tipo === "urgente" ||
      x.tipo === "no_se" || x.tipo === "hoy_mismo");

    /* ── LO QUE SE MOVIO EN LA AGENDA SE AVISA ────────────────
       Los avisos de tipo 'cita' -aparto, confirmo, cancelo- no
       estaban en la lista de arriba, asi que no disparaban ninguna
       alerta. Lo unico que le llegaba a la doctora era el eco de la
       platica, donde se pierde entre todo lo demas.

       Alguien aparto un lunes de 4 a 6 y ella se entero viendo la
       agenda dias despues, sin saber de quien era la cita. Eso no se
       puede quedar en un eco: es lo unico del bot que le ocupa una
       hora de su dia.

       No pausa la conversacion. Agendar no necesita que ella tome la
       platica; solo que se entere en el momento. */
    const movimientos = avisos.filter((x) => x.tipo === "cita");
    if (movimientos.length) {
      const quien = chat.nombre ? `${chat.nombre} (+${waId})` : `+${waId}`;
      await avisaADoctora(
        `📅 Se movió tu agenda\n${quien}\n\n` +
        movimientos.map((x) => `· ${x.detalle}`).join("\n") +
        `\n\nSi quieres que le diga algo, contéstame aquí.`
      );
    }

    /* ── el reenvío de cada plática ──────────────────────────────
       La doctora no puede abrir WhatsApp con este número —uno en la
       API de Meta deja de funcionar en la app—, así que sin esto se
       entera de las conversaciones solo si entra al portal. Pidió
       expresamente que le llegue TODO, no nada más lo urgente.

       Va compacto y en un solo mensaje: lo que dijo la persona y lo
       que contestó Isabella. No se manda cuando ya va a salir un
       aviso más grande por lo mismo, para no mandarle dos por un
       mensaje. */
    if (!paraLaDoctora.length && !movimientos.length && respuesta) {
      const quien = chat.nombre ? `${chat.nombre} (+${waId})` : `+${waId}`;
      await avisaADoctora(
        `💬 ${quien}

` +
        `Dijo: "${String(texto || "").trim().slice(0, 300)}"

` +
        `Isabella: "${String(respuesta).trim().slice(0, 400)}"`
      );
    }
    if (paraLaDoctora.length) {
      const sePausa = paraLaDoctora.some((x) => x.tipo === "urgente" || x.tipo === "hablar_con_doctora");
      if (sePausa) {
        chat.pausado = true;
        chat.pausadoEn = Date.now();
        chat.pausadoPor = "isabella";
      }
      const urge = paraLaDoctora.some((x) => x.tipo === "urgente");
      const paraHoy = paraLaDoctora.some((x) => x.tipo === "hoy_mismo");
      const quienEscribe = chat.nombre ? `${chat.nombre} (${waId})` : waId;
      const loQueDijo = String(texto || "").trim().slice(0, 200);

      /* ── LA PREGUNTA, NO EL REPORTE ───────────────────────────
         El aviso decia "Isabella no contesto" y debajo el detalle.
         Eso es un parte de lo que paso, y a un parte no se le
         contesta nada: la doctora lo leia, no habia nada que
         responder, y la conversacion se quedaba en pausa hasta que
         se acordara. A Rubi la dejo tres horas.

         Ahora el aviso carga la pregunta concreta que Isabella
         necesita, y queda anotada en el chat como pendiente. Lo que
         la doctora conteste se lo lleva Isabella a la paciente sola:
         el lado de la doctora lee este pendiente en su contexto. */
      const pregunta = paraLaDoctora.map((x) => x.pregunta).filter(Boolean)[0] || "";
      if (pregunta) chat.esperando = { pregunta, desde: Date.now(), dijo: loQueDijo, tipo: paraLaDoctora.find((x) => x.pregunta)?.tipo };
      await avisaADoctora(
        `${urge ? "🚨 URGENTE"
            : paraHoy ? "⏱ Quiere cita HOY"
            : "✋ Isabella no contestó"}\n${quienEscribe}\n\n` +
        `Dijo: "${loQueDijo}"\n\n` +
        paraLaDoctora.map((x) => `· ${x.detalle}`).join("\n") +
        /* la pregunta va al final y sola: es lo que ella tiene que
           contestar, y contestandola aqui mismo Isabella sigue */
        (pregunta ? `\n\n❓ ${pregunta}\n\nContéstame aquí y yo se lo paso.` : "") +
        (paraHoy
          ? `\n\nLe dije que ibas a confirmar y me quedo esperando. ` +
            `Si la aceptas, dime a qué hora y cuánto le cobro: yo le mando ` +
            `la confirmación con la liga de pago.`
          : sePausa ? `\n\nLa dejé en pausa: Isabella ya no le contesta hasta que tú retomes.`
          : `\n\nMientras me dices, sigo atendiendo lo demás que pregunte.`)
      );
    }
    /* ── AL PACIENTE NUNCA SE LE DEJA EN SILENCIO ──────────────
       Aqui estaba la peor falla del bot. Cuando Isabella registraba
       un aviso del tipo 'no_se', el modelo devolvia SOLO la llamada a
       la herramienta y ningun texto, asi que `respuesta` venia vacia y
       este bloque no mandaba nada. El paciente escribia "si, quiero
       agendar una cita" y no recibia absolutamente nada, mientras la
       conversacion se quedaba en pausa. Desde su lado es identico a
       que lo ignoraran: se va con otro dentista y nadie se entera.

       Callarse ante la doctora esta bien -vale mas que ella conteste
       tarde a que Isabella invente un precio-. Callarse ante el
       PACIENTE nunca. Asi que si no hay texto y la conversacion se va
       a pausar, sale igual una linea que le dice que ya se esta
       atendiendo y que la doctora le contesta. */
    let aMandar = respuesta;
    if (!aMandar && paraLaDoctora.length) {
      aMandar = paraLaDoctora.some((x) => x.tipo === "urgente")
        ? "Gracias por escribir. Ya estamos viendo tu mensaje; en un momento te contestamos por aquí."
        : "Gracias por escribirnos. Permíteme confirmarlo, en un momento te contesto.";
    }
    if (aMandar) {
      const llevaBotones = respuesta ? opciones : [];
      if (llevaBotones.length) await enviarOpciones(waId, aMandar, llevaBotones, enIngles);
      else await enviarTexto(waId, aMandar);
      aMandar = conOpciones(aMandar, llevaBotones);
      chat.mensajes.push({
        de: "isabella", texto: aMandar, ts: Date.now(),
        /* por que contesto lo que contesto: que herramientas uso, con
           que las llamo y que le devolvieron. Sin esto la doctora
           solo veia el texto final y no habia forma de saber si fallo
           el prompt, una herramienta o una consulta vacia. */
        traza: (traza && traza.length) ? traza : undefined,
        pauso: paraLaDoctora.length ? paraLaDoctora.map((x) => x.tipo) : undefined,
        inventado: respuesta ? undefined : true,   // el texto lo puso el sistema, no el modelo
      });
      await copiaEnSuBase(waId, chat.nombre, "salida", aMandar, chat.paciente?.id);
    }
  } catch (e) {
    console.error("Isabella falló", e);
    const disculpa =
      "Gracias por escribir 🙂 En este momento no puedo responder, pero te contestamos en cuanto podamos.";
    try {
      await enviarTexto(waId, disculpa);
      chat.mensajes.push({ de: "isabella", texto: disculpa, ts: Date.now() });
        await copiaEnSuBase(waId, chat.nombre, "salida", disculpa, chat.paciente?.id);
    } catch {}
    chat.avisos.push({
      tipo: "duda",
      detalle: `Isabella no pudo responder (error: ${e.message}). Revisar este chat.`,
      ts: Date.now(),
      resuelto: false,
    });
  }
  /* si entró algo mientras tanto, no se le pisa */
  const ahora = await leerChat(waId);
  if (Number(ahora?.ultimoMensajePaciente || 0) > Number(chat.ultimoMensajePaciente || 0)) {
    const de = (m) => `${m.ts}|${m.de}|${m.texto}`, ya = new Set(chat.mensajes.map(de));
    chat.mensajes = [...chat.mensajes, ...ahora.mensajes.filter((m) => !ya.has(de(m)))].sort((a, b) => Number(a.ts || 0) - Number(b.ts || 0));
    chat.ultimoMensajePaciente = ahora.ultimoMensajePaciente;
    if (ahora.elegido) chat.elegido = ahora.elegido;
  }
  await guardarChat(chat);
}
