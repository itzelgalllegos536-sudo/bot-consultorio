/* LOS HORARIOS QUE SE OFRECEN: UNA SOLA CUENTA.

   Habia dos. Cuando Isabella hablaba con el paciente usaba una, y
   cuando le llevaba una respuesta de la doctora usaba otra, con otra
   duracion. Al mismo paciente le salian listas distintas y le pedia
   perdon por "haberse equivocado" cuando ninguna estaba mal.

   Ahora todos pasan por aqui, y lo que ya se le ofrecio a alguien se
   le vuelve a ofrecer igual mientras siga libre. */
import * as agenda from "./agenda.mjs";
import { buscaTipo } from "./cobro.mjs";
import { minutosQueAparta } from "./tipos.mjs";

const DIA = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/* "Lun 28 · 10:00 am": WhatsApp corta los botones a 20 letras */
const vistoBonito = (o, en = false) => ({
  fecha: o.fecha, hora: o.hora,
  id: `cita|${o.fecha}|${o.hora}`,
  boton: `${(en ? DAY : DIA)[agenda.diaSemana(o.fecha)]} ${Number(o.fecha.slice(8))} · ${agenda.horaEnPalabras(o.hora)}`,
  cuando: `${agenda.fechaEnPalabras(o.fecha, en)} ${en ? "at" : "a las"} ${agenda.horaEnPalabras(o.hora)}`,
});

const MAX_VISTOS = 9;   // tres rondas: más ya es enseñar la agenda

/* Devuelve { opciones, duracion } y, según el caso:
     exacta    pidió una hora y sí se puede
     fuera     pidió una hora en la que no se atiende
     consulta  no hay cómo ofrecérselo: lo decide la doctora
     sinDia    ese día no se puede; las opciones son de otros */
export async function horariosPara({
  chat = null, tipo = "", duracion = null, franja = "cualquiera", fecha = null, hora = null,
  sinDias = [], mas = false, en = false, doctora = "itzel", revisa = null,
} = {}) {
  const t = tipo ? await buscaTipo({ nombre: tipo }).catch(() => null) : null;
  const dura = Number(duracion) || minutosQueAparta(t);
  const args = { duracion: dura, franja, doctora, sinDias };
  const da = (l, x = {}) => ({ opciones: l.map((o) => vistoBonito(o, en)), duracion: dura, ...x });
  const { opciones: todos, reglas } = await agenda.candidatos({ duracion: dura, doctora });
  const libre = (o) => todos.some((x) => x.fecha === o.fecha && x.hora === o.hora);
  if (revisa) return da(revisa.filter(libre));

  if (fecha && hora) {
    const h = agenda.horarioDe(fecha, reglas);
    const [hh, mm] = hora.split(":").map(Number), m = hh * 60 + (mm || 0);
    if (!h || m < h.abre || m >= h.cierra) return da(await agenda.repartidos(args), { fuera: true });
    const si = await agenda.conviene({ ...args, franja: "cualquiera", fecha, hora });
    return si ? { exacta: vistoBonito(si, en), opciones: [], duracion: dura } : da([], { consulta: true });
  }
  if (fecha) {
    const dos = await agenda.deUnDia({ ...args, fecha });
    return dos.length ? da(dos) : da(await agenda.repartidos(args), { sinDia: true });
  }

  const antes = chat?.ofrecidos?.v === 2 && chat.ofrecidos.duracion === dura && Date.now() - Number(chat.ofrecidos.ts || 0) < 24 * 36e5
    ? chat.ofrecidos : null;
  if (mas) {
    const vistos = antes?.vistos || [];
    if (vistos.length >= MAX_VISTOS) return da([], { consulta: true });
    const l = await agenda.repartidos({ ...args, fuera: vistos, yaVistos: vistos.map((o) => o.fecha) });
    return l.length ? da(l) : da([], { consulta: true });
  }
  /* si vuelve a preguntar, los mismos: dos listas distintas confunden */
  const siguen = (antes?.lista || []).filter(libre);
  if (franja === "cualquiera" && !sinDias.length && siguen.length >= 2) return da(siguen);
  return da(await agenda.repartidos(args));
}

/** Se anota lo que se le ofreció: para no salirle luego con otra lista
 *  y para saber a quién darle seguimiento si no contesta. */
export function anotaOfrecidos(chat, opciones, duracion, { en = false } = {}) {
  if (!opciones?.length) return;
  const lista = opciones.map(({ fecha, hora }) => ({ fecha, hora }));
  const antes = chat.ofrecidos?.v === 2 && Date.now() - Number(chat.ofrecidos.ts || 0) < 24 * 36e5 ? chat.ofrecidos : null;
  const ya = antes?.vistos || [];
  chat.ofrecidos = { v: 2, ts: Date.now(), duracion: duracion ?? null, lista, en: Boolean(en), seguido: antes?.seguido || null,
    vistos: [...ya, ...lista.filter((o) => !ya.some((x) => x.fecha === o.fecha && x.hora === o.hora))] };
}

/** Como queda escrito en la platica y en la bandeja. */
export const conOpciones = (texto, opciones) =>
  opciones?.length ? `${texto}\n\n${opciones.map((o) => `[ ${o.boton} ]`).join("\n")}` : texto;

/** ¿A esa hora de hoy de plano no se atiende? Se deja margen, porque
 *  un poco fuera de horario si lo decide la doctora. */
export async function hoyNoSePuede(hora) {
  const { reglas } = await agenda.cargar();
  const h = agenda.horarioDe(agenda.hoyISO(), reglas);
  if (!h) return true;                                   // domingo
  const ahora = agenda.minutosDeAhora();
  if (!hora) return ahora >= h.cierra;
  const [hh, mm] = String(hora).split(":").map(Number);
  const m = (hh || 0) * 60 + (mm || 0);
  return m < h.abre - 60 || m > h.cierra + 120 || m <= ahora;
}

export async function horarioEnPalabras() {
  const { reglas: r } = await agenda.cargar();
  const h = agenda.horaEnPalabras;
  return `entre semana de ${h(r.hora_ini)} a ${h(r.hora_fin)} y los sábados de ${h(r.sabado_hora_ini)} a ${h(r.sabado_hora_fin)}`;
}
