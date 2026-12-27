/* Lo que la bandeja del portal no puede saber por la base: si la
   platica esta en pausa, que pregunta tiene Isabella pendiente y por
   que contesto lo que contesto. Y desde donde la doctora contesta.

   Solo entra la dueña con su sesion del portal abierta. */
import { leerChat, guardarChat, listarChats, enviarTexto, ventanaAbierta } from "./lib/comun.mjs";
import { copiaEnSuBase } from "./lib/espejo.mjs";
import { porQue } from "./lib/porque.mjs";
import { despausa, sigueCon } from "./lib/retoma.mjs";
import { esDuena, sesionDe } from "./lib/sesion.mjs";
import * as agenda from "./lib/agenda.mjs";

export const config = { path: "/api/platicas" };

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (d, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...CORS } });

const estadoDe = (c) => ({
  pausado: Boolean(c.pausado),
  pregunta: c.esperando?.pregunta || null,
  desde: c.esperando?.desde || null,
  abierta: ventanaAbierta(c),
});

export default async (req, contexto) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const quien = await sesionDe(req);
  if (!quien) return json({ error: "Vuelve a entrar al portal" }, 401);
  if (!esDuena(quien)) return json({ error: "Sin permiso" }, 403);

  try {
    if (req.method === "GET") {
      const wa = String(new URL(req.url).searchParams.get("wa") || "").replace(/\D/g, "");
      if (wa) {
        const chat = await leerChat(wa);
        return json({
          ...estadoDe(chat),
          porques: (chat.mensajes || []).map((m) => ({ ts: m.ts, texto: m.texto, porque: porQue(m) })).filter((x) => x.porque),
        });
      }
      const staff = await agenda.sbGet("staff_v2", "activo=is.true&select=telefono").catch(() => []);
      return json({
        equipo: staff.map((s) => agenda.diezDigitos(s.telefono)).filter(Boolean),
        chats: Object.fromEntries((await listarChats()).map((c) => [c.wa_id, estadoDe(c)])),
      });
    }

    if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
    const b = await req.json().catch(() => ({}));
    const wa = String(b.wa || "").replace(/\D/g, "");
    if (!wa) return json({ error: "Falta el número" }, 400);
    const chat = await leerChat(wa);
    if (!(chat.mensajes || []).length) return json({ error: "No encuentro esa conversación" }, 404);

    if (b.accion === "responder") {
      const texto = String(b.texto || "").trim();
      if (!texto) return json({ error: "Escribe un mensaje" }, 400);
      if (!ventanaAbierta(chat)) return json({ error: "Pasaron más de 24 horas desde su último mensaje" }, 409);
      await enviarTexto(wa, texto);
      /* Si contesto lo que Isabella preguntaba, Isabella sigue. Si se
         metio a platicar ella, Isabella se hace a un lado. */
      const contestoPregunta = Boolean(chat.esperando?.pregunta);
      chat.mensajes.push({ de: "doctora", texto, ts: Date.now() });
      chat.esperando = null;
      chat.pausado = !contestoPregunta;
      chat.pausadoEn = contestoPregunta ? null : Date.now();
      chat.pausadoPor = contestoPregunta ? null : "doctora";
      chat.sinLeer = false;
      await guardarChat(chat);
      await copiaEnSuBase(wa, chat.nombre, "saliente", texto, chat.paciente?.id, "manual");
      return json({ ok: true, ...estadoDe(chat) });
    }

    if (b.accion === "pausar") {
      Object.assign(chat, { pausado: true, pausadoEn: Date.now(), pausadoPor: "doctora" });
      await guardarChat(chat);
      return json({ ok: true, ...estadoDe(chat) });
    }
    if (b.accion === "seguir") {
      const viva = await despausa(wa);
      const trabajo = sigueCon(viva).catch((e) => console.error("Retomar:", e.message));
      if (contexto?.waitUntil) contexto.waitUntil(trabajo); else await trabajo;
      return json({ ok: true, ...estadoDe(viva) });
    }
    return json({ error: "Acción no válida" }, 400);
  } catch (e) {
    console.error("platicas:", e);
    return json({ error: e.message }, 500);
  }
};
