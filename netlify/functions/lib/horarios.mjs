/* LOS HORARIOS QUE SE OFRECEN: UNA SOLA CUENTA.

   Habia dos. Cuando Isabella hablaba con el paciente usaba una, y
   cuando le llevaba una respuesta de la doctora usaba otra, con otra
   duracion. Al mismo paciente le salian listas distintas y le pedia
   perdon por "haberse equivocado" cuando ninguna estaba mal.

   Ahora todos pasan por aqui, y lo que ya se le ofrecio a alguien se
   le vuelve a ofrecer igual mientras siga libre. */
import * as agenda from "./agenda.mjs";
import { buscaTipo } from "./cobro.mjs";

const DIA = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/* "Lun 28 · 10:00 am": WhatsApp corta los botones a 20 letras */
const vistoBonito = (o, en = false) => ({
  fecha: o.fecha, hora: o.hora,
  id: `cita|${o.fecha}|${o.hora}`,
  boton: `${(en ? DAY : DIA)[agenda.diaSemana(o.fecha)]} ${Number(o.fecha.slice(8))} · ${agenda.horaEnPalabras(o.hora)}`,
  cuando: `${agenda.fechaEnPalabras(o.fecha, en)} ${en ? "at" : "a las"} ${agenda.horaEnPalabras(o.hora)}`,
});

export async function horariosPara({
  chat = null, tipo = "", duracion = null, franja = "cualquiera",
  fecha = null, hora = null, mas = false, en = false, doctora = "itzel",
} = {}) {
  const t = tipo ? await buscaTipo({ nombre: tipo }).catch(() => null) : null;
  const dura = Number(duracion) || t?.duracion_min || null;
  const args = { duracion: dura, franja, doctora };
  const { opciones: todos } = await agenda.candidatos(args);
  const libre = (o) => todos.some((x) => x.fecha === o.fecha && x.hora === o.hora);

  if (fecha) {
    const delDia = todos.filter((o) => o.fecha === fecha).sort((a, b) => a.hora.localeCompare(b.hora));
    const exacta = hora ? delDia.find((o) => o.hora === hora) : null;
    if (exacta) return { exacta: vistoBonito(exacta, en), opciones: [], duracion: dura };
    /* si el dia tiene muchas, se reparten: temprano, medio dia y tarde */
    const paso = Math.max(1, Math.ceil(delDia.length / 9));
    const salen = delDia.filter((_, i) => i % paso === 0).slice(0, 9);
    if (salen.length) return { opciones: salen.map((o) => vistoBonito(o, en)), noHabia: Boolean(hora), duracion: dura };
  }

  const dias = await agenda.porDia({ ...args, porDia: 2, maxDias: 6 });
  const lista = dias.flatMap((d) => d.horas);
  const previos = (chat?.ofrecidos?.duracion === dura && Date.now() - Number(chat.ofrecidos.ts || 0) < 24 * 36e5)
    ? chat.ofrecidos.lista.filter(libre) : [];

  if (mas) {
    const nuevos = lista.filter((o) => !previos.some((p) => p.fecha === o.fecha && p.hora === o.hora));
    return { opciones: (nuevos.length ? nuevos : lista).slice(0, 9).map((o) => vistoBonito(o, en)), duracion: dura };
  }
  if (franja === "cualquiera" && previos.length >= 2)
    return { opciones: previos.slice(0, 3).map((o) => vistoBonito(o, en)), duracion: dura };

  /* tres: las dos del dia mas proximo y una del siguiente. Si pidio
     mañana o tarde, una de cada dia. */
  const salen = [];
  if (franja === "cualquiera") {
    for (const d of dias) for (const o of d.horas) if (salen.length < 3) salen.push(o);
  } else {
    for (const d of dias) if (d.horas[0] && salen.length < 3) salen.push(d.horas[0]);
  }
  return { opciones: salen.map((o) => vistoBonito(o, en)), duracion: dura };
}

/** Se anota lo que se le ofrecio, para no salirle luego con otra lista. */
export function anotaOfrecidos(chat, opciones, duracion) {
  if (!opciones?.length) return;
  chat.ofrecidos = { ts: Date.now(), duracion: duracion ?? null, lista: opciones.map(({ fecha, hora }) => ({ fecha, hora })) };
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
