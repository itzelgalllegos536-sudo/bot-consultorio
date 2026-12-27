/* ═══════════════════════════════════════════════════════════════════
   SEGUIMIENTO

   Corre cada 15 minutos y persigue las dos cosas que se caen solas:

   1 · APARTÓ Y NO PAGÓ. El horario se guarda un rato mientras paga. Si
       se le pasa, hoy no pasaba nada: el lugar se quedaba ocupado y
       nadie se enteraba. Ahora se le insiste por correo con su liga
       —por WhatsApp no se puede, porque nunca nos ha escrito y la
       ventana de 24 h está cerrada— y a la doctora le llega la liga
       para mandársela ella si quiere.

   2 · PREGUNTÓ Y NO RESERVÓ. Llega alguien nuevo, pregunta por una
       limpieza, Isabella le contesta… y ahí muere. La doctora se
       entera del "hola" pero nunca de cómo acabó. A las 3 horas, si
       esa persona no tiene cita, le llega el cierre: quién era, qué
       preguntó y que no reservó.

   Variables en Netlify: SB_URL, SB_KEY, WA_PHONE_ID, WA_TOKEN,
   WA_AVISOS.
   ═══════════════════════════════════════════════════════════════════ */

import * as agenda from "./lib/agenda.mjs";
import { listarChats, guardarChat, leerChat, enviarTexto, enviarOpciones, ventanaAbierta } from "./lib/comun.mjs";
import { porRecordar, vista } from "./lib/borrador.mjs";
import { destinoWa } from "./lib/telefono.mjs";
import { copiaEnSuBase } from "./lib/espejo.mjs";
import { avisaALaDoctora, correoDe } from "./lib/avisos-cita.mjs";
import { mandaCorreo } from "./lib/correos.mjs";
import { estadoDeClip } from "./lib/clip.mjs";
import { marcaPagada } from "./lib/pagos.mjs";

export const config = { schedule: "*/15 * * * *" };

const MIN = 60 * 1000;
const HORA = 60 * MIN;
/* Cuánto se le da a alguien para pagar antes de insistirle. Menos de
   esto es encimársele mientras todavía tiene el checkout abierto. */
const ANTES_DE_INSISTIR = 20 * MIN;
/* Y cuánto se espera para dar por cerrada una plática sin cita. */
const PARA_DARLO_POR_IDO = 3 * HORA;
/* Margen antes de soltarle el lugar a quien se le venció el apartado.
   Alguien puede estar terminando de pagar justo cuando se cumple la
   hora, y quitarle el horario en ese momento sería una grosería. */
const GRACIA = 10 * MIN;

const dinero = (n, m) => ((m || "MXN").toUpperCase() === "USD" ? `US$${n}` : `$${n}`);

/* ── 1 · apartó y no pagó ────────────────────────────────────────── */

async function sinPagar() {
  let citas = [];
  try {
    citas = await agenda.sbGet(
      "citas_v2",
      /* Sin filtrar por estado: si la base no acepta el valor
         "apartada", esta consulta no devolvia nunca nada y nadie
         recibia su recordatorio de pago. Lo que define a una cita por
         cobrar es el pago, no la etiqueta. */
      "pago_requerido=is.true&pago_estado=in.(pendiente,por_enviar)&estado=neq.cancelada" +
        "&fecha=gte." + agenda.hoyISO() +
        "&select=id,paciente_id,nombre,telefono,fecha,hora,tratamiento,pago_monto,pago_moneda,pago_liga,created_at,confirmada_en,aviso_pago_en"
    );
  } catch (e) {
    console.error("No pude leer las citas sin pagar:", e.message);
    return 0;
  }

  let hechos = 0;
  for (const c of citas) {
    const naci0 = Date.parse(c.created_at || "") || 0;
    if (!naci0 || Date.now() - naci0 < ANTES_DE_INSISTIR) continue;
    /* acaba de confirmar y ahi se le dio la liga: que alcance a pagar */
    if (Date.now() - (Date.parse(c.confirmada_en || "") || 0) < 3 * HORA) continue;
    if (c.aviso_pago_en) continue;              // ya se le insistió

    const cuando = `${agenda.fechaEnPalabras(c.fecha)} a las ${agenda.horaEnPalabras(c.hora)}`;
    const monto = dinero(c.pago_monto, c.pago_moneda);

    /* al paciente, por correo: es el único canal que sí tenemos */
    let porCorreo = false;
    const para = await correoDe(c);
    if (para.includes("@") && c.pago_liga) {
      try {
        await mandaCorreo({
          para,
          asunto: `Tu cita del ${agenda.fechaEnPalabras(c.fecha)} está pendiente de pago`,
          html:
            `<p style="font-family:system-ui;font-size:15px;color:#241F1E">Hola ${String(c.nombre || "").split(" ")[0]},</p>` +
            `<p style="font-family:system-ui;font-size:15px;color:#241F1E">Tu horario del <b>${cuando}</b> sigue guardado, pero todavía no entra el pago de ${monto}. ` +
            `En cuanto lo completes, tu cita queda confirmada.</p>` +
            `<p style="font-family:system-ui;font-size:15px"><a href="${c.pago_liga}" style="color:#C98C86">Completar el pago de ${monto}</a></p>` +
            `<p style="font-family:system-ui;font-size:13px;color:#857B79">Si ya no te queda ese horario, contéstanos y te buscamos otro.</p>`,
        });
        porCorreo = true;
      } catch (e) {
        console.error("No pude mandar el correo de pago:", e.message);
      }
    }

    await avisaALaDoctora(
      `⏳ Apartó y no ha pagado\n\n${c.nombre || "Sin nombre"}\n${c.telefono || "sin teléfono"}\n${cuando}` +
        (c.tratamiento ? `\n${c.tratamiento}` : "") +
        `\nFalta ${monto}` +
        (porCorreo ? `\n\nYa le insistí por correo.` : `\n\nNo tiene correo, así que no le pude insistir.`) +
        (c.pago_liga ? `\n\nSu liga:\n${c.pago_liga}` : `\n\nNo alcanzó a generarse la liga.`)
    );

    await agenda
      .sbPatch("citas_v2", `id=eq.${c.id}`, { aviso_pago_en: new Date().toISOString() })
      .catch((e) => console.error("No pude marcar el aviso:", e.message));
    hechos++;
  }
  return hechos;
}

/* ── 2 · preguntó y no reservó ───────────────────────────────────── */

const primeraDelPaciente = (chat) =>
  (chat?.mensajes || []).find((m) => m && m.de !== "isabella" && m.texto)?.texto || "";

/* ── 2 · se le venció el apartado ────────────────────────────────
   El horario se le guarda un rato mientras paga. Si no pagó, el lugar
   tiene que volver a estar libre: si no, una cita que nadie pagó se
   queda ocupando las 5 de la tarde del miércoles para siempre. */

/* ── EL PAGO QUE CLIP NO AVISO ───────────────────────────────────
   Clip avisa en el momento, pero si ese aviso se pierde el paciente
   pago y nadie le contesta. Aqui se le pregunta a Clip por cada cita
   futura que sigue sin pagar. */
async function pagosSinAviso() {
  let citas = [];
  try {
    citas = await agenda.sbGet("citas_v2",
      `pago_ref=not.is.null&pago_estado=eq.pendiente&estado=in.(pendiente,apartada,confirmada)&fecha=gte.${agenda.hoyISO()}&limit=40`);
  } catch (e) { console.error("No pude leer los pagos pendientes:", e.message); return 0; }
  let hallados = 0;
  for (const c of citas) {
    try {
      const real = await estadoDeClip(c.pago_ref);
      if (!real?.pagado) continue;
      await marcaPagada(c, { monto: real.monto, moneda: real.moneda, ref: c.pago_ref, de: "seguimiento" });
      hallados++;
    } catch (e) { console.error("Pago sin aviso:", e.message); }
  }
  return hallados;
}

async function apartadosVencidos() {
  const corte = new Date(Date.now() - GRACIA).toISOString();
  let citas = [];
  try {
    citas = await agenda.sbGet(
      "citas_v2",
      `apartada_hasta=not.is.null&apartada_hasta=lt.${corte}` +
        /* si ella ya la confirmo a mano, no se le quita */
        "&pago_estado=in.(pendiente,por_enviar)&estado=in.(pendiente,apartada)" +
        "&select=id,paciente_id,nombre,telefono,fecha,hora,tratamiento,pago_monto,pago_moneda"
    );
  } catch (e) {
    console.error("No pude leer los apartados vencidos:", e.message);
    return 0;
  }

  let sueltos = 0;
  for (const c of citas) {
    const cuando = `${agenda.fechaEnPalabras(c.fecha)} a las ${agenda.horaEnPalabras(c.hora)}`;

    /* Se cancela en vez de borrarse: ella la sigue viendo en su
       historial y sabe que ese paciente llegó hasta aquí. */
    const fallo = await agenda
      .sbPatch("citas_v2", `id=eq.${c.id}`, {
        estado: "cancelada",
        cancelada_en: new Date().toISOString(),
        cancelada_motivo: "No se registró el pago",
        pago_estado: "vencido",
        apartada_hasta: null,
      })
      .then(() => null)
      .catch((e) => e);

    if (fallo) {
      console.error("No pude soltar el apartado:", fallo.message);
      continue;
    }

    /* Al paciente por WhatsApp, si la platica sigue abierta */
    try {
      const wa = await destinoWa(c.telefono);
      const chat = wa && await leerChat(wa);
      if (chat && ventanaAbierta(chat)) {
        const aviso = `Hola, ${String(c.nombre || "").split(" ")[0]}. Tu horario del ${cuando} volvió a quedar disponible porque no se registró el pago. ` +
          `Si aún te interesa, con gusto te compartimos los horarios disponibles.`;
        await enviarTexto(wa, aviso);
        chat.mensajes.push({ de: "isabella", texto: aviso, ts: Date.now() });
        chat.elegido = null;
        await guardarChat(chat);
        await copiaEnSuBase(wa, chat.nombre || c.nombre, "saliente", aviso, c.paciente_id, "sistema");
      }
    } catch (e) { console.error("No pude avisarle por WhatsApp que se liberó:", e.message); }

    /* Al paciente, por correo, sin regaño: se le dice que su horario
       se liberó y que puede volver a agendar. */
    const para = await correoDe(c);
    if (para.includes("@")) {
      try {
        await mandaCorreo({
          para,
          asunto: `Se liberó tu horario del ${agenda.fechaEnPalabras(c.fecha)}`,
          html:
            `<p style="font-family:system-ui;font-size:15px;color:#241F1E">Hola ${String(c.nombre || "").split(" ")[0]},</p>` +
            `<p style="font-family:system-ui;font-size:15px;color:#241F1E">Como no alcanzó a entrar el pago, tu horario del <b>${cuando}</b> volvió a quedar disponible.</p>` +
            `<p style="font-family:system-ui;font-size:15px;color:#241F1E">Si todavía lo quieres, puedes agendarlo otra vez; y si ya se ocupó, con gusto te compartimos otros horarios.</p>` +
            `<p style="font-family:system-ui;font-size:13px;color:#857B79">No se te cobró nada.</p>`,
        });
      } catch (e) {
        console.error("No pude avisarle que se liberó:", e.message);
      }
    }

    await avisaALaDoctora(
      `\u{1F513} Se liberó un horario\n\n${c.nombre || "Sin nombre"}\n${c.telefono || "sin teléfono"}\n${cuando}` +
        (c.tratamiento ? `\n${c.tratamiento}` : "") +
        `\n\nApartó y no pagó ${dinero(c.pago_monto, c.pago_moneda)}, así que ese horario ya está libre otra vez.`
    ).catch(() => {});

    sueltos++;
  }
  return sueltos;
}

/* ── se le ofrecieron horarios y no contestó ─────────────────────
   A las dos horas, una sola vez y de día. No si ya contestó, si ya
   agendó o si la doctora tomó la plática. */
const DOS_HORAS = 2 * HORA;
const horaDeAqui = () => Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Tijuana", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
const deDia = () => { const h = horaDeAqui(); return h >= Number(process.env.AVISOS_DESDE ?? 9) && h < Number(process.env.AVISOS_HASTA ?? 21); };
/* el nombre de perfil puede ser "N" o un emoji: así no se le dice a nadie */
const nombreBueno = (chat) => {
  const n = String(chat.paciente?.nombre || chat.nombre || "").trim().split(/\s+/)[0].replace(/[^\p{L}'-]/gu, "");
  return n.length >= 3 ? n[0].toUpperCase() + n.slice(1) : "";
};
const leFaltaSeguimiento = (c) => c?.ofrecidos?.v === 2 && !c.ofrecidos.seguido && !c.pausado && !c.esStaff && !c.esperando &&
  Date.now() - Number(c.ofrecidos.ts || 0) >= DOS_HORAS && Number(c.ultimoMensajePaciente || 0) <= Number(c.ofrecidos.ts) && ventanaAbierta(c);

async function sinContestarHorarios(chats) {
  if (!deDia()) return 0;
  let hechos = 0;
  for (const visto of chats.filter(leFaltaSeguimiento)) {
    try {
      const chat = await leerChat(visto.wa_id);          // pudo cambiar mientras tanto
      if (!leFaltaSeguimiento(chat)) continue;
      const citas = await agenda.sbGet("citas_v2",
        `telefono=ilike.*${agenda.diezDigitos(chat.wa_id)}*&fecha=gte.${agenda.hoyISO()}&estado=in.(pendiente,confirmada,apartada)&select=id&limit=1`);
      chat.ofrecidos.seguido = Date.now();
      if (!citas.length) {
        const n = nombreBueno(chat);
        const aviso = chat.ofrecidos.en
          ? `${n ? `${n}, if` : "If"} you need a different time, please let me know and I'll gladly check for any cancellations or openings.`
          : `${n ? `${n}, si` : "Si"} necesitas un horario distinto, por favor házmelo saber y con gusto reviso si contamos con alguna cancelación o espacio disponible.`;
        /* primero se anota: si algo falla después, no le llega dos veces */
        await guardarChat(chat);
        await enviarTexto(chat.wa_id, aviso);
        chat.mensajes.push({ de: "isabella", texto: aviso, ts: Date.now() });
        await copiaEnSuBase(chat.wa_id, chat.nombre, "saliente", aviso, chat.paciente?.id, "sistema");
        hechos++;
      }
      await guardarChat(chat);
    } catch (e) { console.error("Seguimiento de horarios:", e.message); }
  }
  return hechos;
}

/* Un mensaje que ella pidió y que sigue esperando su sí */
async function borradoresOlvidados(chats) {
  for (const visto of chats.filter((c) => c?.esStaff && c.borradores?.length)) {
    try {
      const chat = await leerChat(visto.wa_id);
      const b = porRecordar(chat);
      if (!b) continue;
      await guardarChat(chat);
      const v = vista(b, "Sigue pendiente este mensaje:");
      if (ventanaAbierta(chat)) await enviarOpciones(chat.wa_id, v.texto, v.botones);
    } catch (e) { console.error("Borrador olvidado:", e.message); }
  }
}

async function sinReservar(chats) {
  let hechos = 0;
  for (const chat of chats) {
    if (!chat?.avisoNuevoEnviado || chat.cierreAvisado) continue;
    if (Date.now() - Number(chat.avisoNuevoEnviado) < PARA_DARLO_POR_IDO) continue;
    /* se le acaba de dar seguimiento, o sigue platicando: todavía no se fue */
    if (Date.now() - Math.max(Number(chat.ofrecidos?.seguido || 0), Number(chat.ultimoMensajePaciente || 0)) < HORA) continue;

    /* ¿acabó agendando? */
    const diez = agenda.diezDigitos(chat.wa_id || "");
    let tiene = false;
    if (diez.length >= 10) {
      try {
        const hay = await agenda.sbGet(
          "citas_v2",
          `telefono=ilike.*${diez}*&select=id&limit=1`
        );
        tiene = hay.length > 0;
      } catch (e) {
        /* si no se puede comprobar, mejor no decir nada hoy y
           reintentar en la siguiente vuelta */
        console.error("No pude revisar si tiene cita:", e.message);
        continue;
      }
    }

    if (!tiene) {
      const pregunto = String(primeraDelPaciente(chat)).trim().slice(0, 160);
      await avisaALaDoctora(
        `🙈 Preguntó y no reservó\n\n${chat.nombre || "+" + chat.wa_id}\n+${chat.wa_id}` +
          (pregunto ? `\n\nPreguntó: "${pregunto}"` : "") +
          `\n\nYa pasó un rato y no agendó.`
      );
      hechos++;
    }

    /* se relee: guardar la copia vieja podía borrar lo que acaba de escribir */
    const alDia = await leerChat(chat.wa_id);
    alDia.cierreAvisado = Date.now();
    await guardarChat(alDia).catch(() => {});
  }
  return hechos;
}

export default async () => {
  try {
    /* primero lo que ya pagaron: que nadie pierda su lugar habiendo pagado */
    const sinAviso = await pagosSinAviso();
    const chats = await listarChats().catch((e) => { console.error("No pude leer los chats:", e.message); return []; });
    const seguidos = await sinContestarHorarios(chats);
    await borradoresOlvidados(chats);
    const [pagos, sueltos, idos] = await Promise.all([
      sinPagar(),
      apartadosVencidos(),
      sinReservar(chats),
    ]);
    return Response.json({
      hecho: true,
      pagos_sin_aviso: sinAviso,
      sin_pagar: pagos,
      horarios_liberados: sueltos,
      sin_reservar: idos,
      seguidos,
    });
  } catch (e) {
    console.error("El seguimiento falló:", e.message);
    return Response.json({ hecho: false, error: e.message }, { status: 500 });
  }
};
