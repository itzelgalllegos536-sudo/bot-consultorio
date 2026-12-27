/* "Sigue tu": quita la pausa y atiende lo que se quedo sin contestar.

   Fallaban dos cosas. Un mismo telefono puede tener dos platicas
   guardadas, 52... y 521..., y se despausaba la primera que aparecia,
   que no siempre es la viva. Y despausar no bastaba: Isabella esperaba
   a que el paciente volviera a escribir, asi que parecia que no seguia. */
import { leerChat, guardarChat, enviarTexto, enviarOpciones, ventanaAbierta } from "./comun.mjs";
import { conOpciones } from "./horarios.mjs";
import { copiaEnSuBase } from "./espejo.mjs";

const variantes = (tel) => {
  const d = String(tel || "").replace(/\D/g, ""), diez = d.slice(-10);
  return [...new Set([d, "521" + diez, "52" + diez, "1" + diez, diez])].filter((x) => x.length >= 10);
};

/** Quita la pausa en todas las platicas de ese telefono y devuelve la viva. */
export async function despausa(tel) {
  let viva = null;
  for (const id of variantes(tel)) {
    const chat = await leerChat(id);
    if (!chat?.mensajes?.length) continue;
    Object.assign(chat, { pausado: false, pausadoEn: null, pausadoPor: null, esperando: null, reanudadoEn: Date.now() });
    await guardarChat(chat);
    if (!viva || Number(chat.ultimoMensajePaciente || 0) > Number(viva.ultimoMensajePaciente || 0)) viva = chat;
  }
  return viva;
}

/* ¿Escribio algo que nadie le ha contestado de verdad? Los "en un
   momento te contestamos" no cuentan como respuesta. */
export function quedoDebiendo(chat) {
  for (const m of [...(chat?.mensajes || [])].reverse()) {
    if (m.de === "paciente") return true;
    if (m.de === "doctora" || !(m.inventado || m.pauso)) return false;
  }
  return false;
}

/** Contesta lo pendiente. true si le escribio al paciente. */
export async function sigueCon(chat) {
  if (!chat || !quedoDebiendo(chat) || !ventanaAbierta(chat)) return false;
  const { responder } = await import("./isabella.mjs");
  const { avisaALaDoctora } = await import("./avisos-cita.mjs");
  const { texto, avisos, traza, opciones = [], en } = await responder(chat);
  for (const a of avisos) chat.avisos.push({ ...a, ts: Date.now(), resuelto: Boolean(a.sinPendiente) });

  const quien = `${chat.nombre || "Paciente"} (+${chat.wa_id})`;
  const paraElla = avisos.filter((x) => ["hablar_con_doctora", "urgente", "no_se", "hoy_mismo"].includes(x.tipo));
  const pregunta = paraElla.map((x) => x.pregunta).filter(Boolean)[0];
  if (pregunta) chat.esperando = { pregunta, desde: Date.now(), tipo: paraElla.find((x) => x.pregunta)?.tipo, dijo: String(chat.mensajes.filter((m) => m.de === "paciente").at(-1)?.texto || "").slice(0, 200) };
  if (paraElla.some((x) => x.tipo === "urgente" || x.tipo === "hablar_con_doctora"))
    Object.assign(chat, { pausado: true, pausadoEn: Date.now(), pausadoPor: "isabella" });

  const base = texto || (paraElla.length ? "Permíteme confirmarlo, en un momento te contesto." : "");
  if (base) {
    const botones = texto ? opciones : [];
    if (botones.length) await enviarOpciones(chat.wa_id, base, botones, en);
    else await enviarTexto(chat.wa_id, base);
    const dicho = conOpciones(base, botones);
    chat.mensajes.push({ de: "isabella", texto: dicho, ts: Date.now(), traza: traza?.length ? traza : undefined,
      pauso: paraElla.length ? paraElla.map((x) => x.tipo) : undefined, inventado: texto ? undefined : true });
    await guardarChat(chat);
    await copiaEnSuBase(chat.wa_id, chat.nombre, "saliente", dicho, chat.paciente?.id);
  } else await guardarChat(chat);

  const nota = avisos.filter((x) => x.tipo === "cita" || paraElla.includes(x)).map((x) => `· ${x.detalle}`).join("\n");
  if (nota) await avisaALaDoctora(`${quien}\n\n${nota}${pregunta ? `\n\n❓ ${pregunta}\n\nContéstame aquí y yo se lo paso.` : ""}`);
  return Boolean(base);
}
