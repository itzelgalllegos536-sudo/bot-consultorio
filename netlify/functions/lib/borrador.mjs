/* LO QUE LA DOCTORA PIDE MANDAR SE LE ENSEÑA ANTES.

   Le pidio "ofrecele mas espacios" y a la paciente le llegaron nueve
   horarios escritos a mano: la agenda entera. Nadie pudo pararlo porque
   salio en el momento.

   Las herramientas ya no mandan: dejan un borrador aqui. Solo sale con
   su "si", y eso lo decide este archivo, no el modelo. */
import { leerChat, guardarChat, ventanaAbierta } from "./comun.mjs";
import { horariosPara, anotaOfrecidos, conOpciones } from "./horarios.mjs";
import { copiaEnSuBase } from "./espejo.mjs";
import { sbPatch } from "./agenda.mjs";

const VIVE = 24 * 36e5;
const SI = /^\s*(s[ií]+|s[ií],? ?(m[aá]nda(lo|selo|le)|env[ií]a(lo|selo|le)|por ?fa(vor)?|as[ií])|m[aá]nda(lo|selo)( as[ií])?|env[ií]a(lo|selo)( as[ií])?|ok(ay)?|dale|va|adelante|perfecto|est[aá] bien|as[ií] est[aá] bien)[\s.!👍]*$/iu;
const NO = /^\s*(no|no,? (lo|le|se lo) (mandes|env[ií]es)( nada)?|no (mandes|env[ií]es) nada|canc[eé]la(lo)?|olv[ií]dalo|d[eé]jalo( as[ií])?)[\s.!]*$/iu;

const primero = (n) => String(n || "").trim().split(/\s+/)[0] || "el paciente";
const vivos = (chat) => (chat.borradores || []).filter((b) => Date.now() - Number(b.ts || 0) < VIVE);

/** Uno por paciente: si lo corrige, el nuevo ocupa el lugar del viejo. */
export function ponBorrador(chat, b) {
  const nuevo = { id: Math.random().toString(36).slice(2, 9), ts: Date.now(), nuevo: true, opciones: [], ...b };
  const l = vivos(chat), i = l.findIndex((x) => x.wa === nuevo.wa);
  if (i >= 0) l[i] = nuevo; else l.push(nuevo);
  chat.borradores = l;
  return nuevo;
}

export function vista(b, antes = "") {
  return {
    texto: `${antes ? antes + "\n\n" : ""}📝 Para ${primero(b.nombre)}:\n\n"${b.texto}"` +
      (b.opciones?.length ? `\n\nBotones: ${b.opciones.map((o) => o.boton).join(" | ")}` : "") + `\n\n¿Lo mando?`,
    botones: [{ id: `borrador|si|${b.id}`, boton: "Sí, mándalo", cuando: "Contéstame sí" },
              { id: `borrador|no|${b.id}`, boton: "No lo mandes", cuando: "o no" }],
  };
}

/** Lo que quedo por enseñarle despues de una respuesta, o null. */
export function porEnsenar(chat) {
  const b = vivos(chat).find((x) => x.nuevo);
  if (b) b.nuevo = false;
  return b || null;
}

/** ¿Este mensaje contesta un borrador? null si no tiene que ver. */
export async function decide(chat, texto, toque, enviar) {
  chat.borradores = vivos(chat);
  if (toque) {
    if (!chat.borradores.some((x) => x.id === toque.id)) return { texto: "Ese mensaje ya no está pendiente." };
  } else if (!chat.borradores.length) return null;
  const b = toque ? chat.borradores.find((x) => x.id === toque.id) : chat.borradores[0];
  const si = toque ? toque.si : SI.test(texto), no = toque ? !toque.si : NO.test(texto);
  if (!si && !no) return null;

  const quita = () => { chat.borradores = chat.borradores.filter((x) => x.id !== b.id); };
  const sigue = (dicho) => {
    const otro = chat.borradores[0];
    if (!otro) return { texto: dicho };
    otro.nuevo = false;
    return vista(otro, dicho);
  };
  if (no) { quita(); return sigue(`Va, a ${primero(b.nombre)} no le mandé nada.`); }

  const suyo = await leerChat(b.wa);
  if (!ventanaAbierta(suyo)) {
    quita();
    return sigue(`No se lo pude mandar a ${primero(b.nombre)}: hace más de 24 horas que no escribe y WhatsApp ya no lo permite.`);
  }
  /* escribio mientras ella decidia: puede que ya no venga al caso */
  if (Number(suyo.ultimoMensajePaciente || 0) > b.ts) {
    const dijo = [...suyo.mensajes].reverse().find((m) => m.de === "paciente")?.texto || "";
    b.ts = Date.now();
    return vista(b, `Ojo, ${primero(b.nombre)} acaba de escribir: "${String(dijo).slice(0, 200)}"`);
  }
  if (b.pide) {
    const h = await horariosPara({ ...b.pide, chat: null });
    const claves = (l) => l.map((o) => o.id).sort().join();
    const libres = await horariosPara({ revisa: b.opciones, ...b.pide });
    if (claves(libres.opciones) !== claves(b.opciones)) {
      b.opciones = h.opciones; b.ts = Date.now();
      if (!b.opciones.length) { quita(); return sigue("Esos horarios ya se ocuparon y no quedó otro. No le mandé nada."); }
      return vista(b, "Uno de esos horarios se acaba de ocupar. Quedaría así:");
    }
  }
  if (!(await enviar(b.wa, b.texto, b.opciones || []))) return { texto: `No salió el mensaje para ${primero(b.nombre)}. Sigue pendiente: contéstame "sí" y lo intento otra vez.` };

  quita();
  if (b.liga_id) {
    const ya = new Date().toISOString();
    await sbPatch("consent_ligas_v2", `id=eq.${b.liga_id}`, { estado: "enviada", canal: "whatsapp", enviado_en: ya }).catch((e) => console.error("Liga:", e.message));
    if (b.cita_id) await sbPatch("citas_v2", `id=eq.${b.cita_id}`, { consent_enviado_en: ya }).catch(() => {});
  }
  const chatP = await leerChat(b.wa);
  if (b.sigue) {
    const ultimo = chatP.mensajes.at(-1);
    if (ultimo?.de === "doctora") ultimo.de = "isabella";
    Object.assign(chatP, { pausado: false, pausadoEn: null, pausadoPor: null, esperando: null, reanudadoEn: Date.now() });
  }
  anotaOfrecidos(chatP, b.opciones, b.duracion, { en: Boolean(b.pide?.en) });
  await guardarChat(chatP);
  await copiaEnSuBase(b.wa, chatP.nombre || b.nombre, "saliente", conOpciones(b.texto, b.opciones), b.paciente_id || chatP.paciente?.id, b.sigue ? "isabella" : "manual");
  return sigue(`Listo, ya se lo mandé a ${primero(b.nombre)}.`);
}

/** Para el modelo: que sepa que hay algo esperando su si. */
export const contexto = (chat) => vivos(chat).length
  ? `\n\n# Mensajes que esperan su visto bueno (NO se han mandado)\n` + vivos(chat).map((b) =>
      `- Para ${b.nombre || b.wa} (${b.wa}): "${b.texto}"${b.opciones?.length ? ` Botones: ${b.opciones.map((o) => o.boton).join(", ")}` : ""}`).join("\n") +
    `\nSi te pide cambiarle algo, vuelve a usar la misma herramienta con el mensaje corregido. Nunca digas que ya lo mandaste.` : "";

/** 15 minutos sin contestar: se le recuerda una vez. */
export function porRecordar(chat) {
  const b = vivos(chat).find((x) => !x.recordado && Date.now() - x.ts > 15 * 60000);
  if (b) b.recordado = true;
  return b || null;
}
