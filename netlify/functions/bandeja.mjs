import {
  leerChat,
  guardarChat,
  listarChats,
  enviarTexto,
  descargarMedia,
  json,
} from "./lib/comun.mjs";

export const config = { path: "/api/bandeja" };

const VENTANA_24H = 24 * 60 * 60 * 1000;

function autorizado(req, url) {
  const clave = req.headers.get("x-clave") || url.searchParams.get("clave");
  return process.env.ADMIN_PASSWORD && clave === process.env.ADMIN_PASSWORD;
}

export default async (req) => {
  const url = new URL(req.url);
  if (!autorizado(req, url)) return json({ error: "Clave incorrecta" }, 401);

  try {
    if (req.method === "GET") {
      const accion = url.searchParams.get("accion");

      if (accion === "lista") {
        const chats = await listarChats();
        return json(
          chats.map((c) => ({
            wa_id: c.wa_id,
            nombre: c.nombre,
            pausado: c.pausado,
            sinLeer: c.sinLeer,
            actualizado: c.actualizado,
            ultimo: c.mensajes[c.mensajes.length - 1] || null,
            avisosPendientes: c.avisos.filter((a) => !a.resuelto).map((a) => a.tipo),
          }))
        );
      }

      if (accion === "chat") {
        const chat = await leerChat(url.searchParams.get("wa"));
        if (chat.sinLeer) {
          chat.sinLeer = false;
          await guardarChat(chat);
        }
        return json({
          ...chat,
          ventanaAbierta: Date.now() - chat.ultimoMensajePaciente < VENTANA_24H,
        });
      }

      if (accion === "media") {
        const { body, mime } = await descargarMedia(url.searchParams.get("id"));
        return new Response(body, {
          headers: { "Content-Type": mime, "Cache-Control": "private, max-age=3600" },
        });
      }
      return json({ error: "Acción no válida" }, 400);
    }

    if (req.method === "POST") {
      const b = await req.json();
      const chat = await leerChat(b.wa);

      if (b.accion === "responder") {
        const texto = (b.texto || "").trim();
        if (!texto) return json({ error: "Escribe un mensaje" }, 400);
        if (Date.now() - chat.ultimoMensajePaciente >= VENTANA_24H) {
          return json(
            {
              error:
                "Pasaron más de 24 horas desde el último mensaje del paciente. WhatsApp no deja escribirle libremente; contéstale desde tu WhatsApp del consultorio.",
            },
            400
          );
        }
        await enviarTexto(chat.wa_id, texto);
        chat.mensajes.push({ de: "doctora", texto, ts: Date.now() });
        // Cuando la doctora contesta, Isabella se pausa en ese chat
        chat.pausado = true;
        chat.pausadoEn = Date.now();
        chat.pausadoPor = "doctora";
        await guardarChat(chat);
        return json({ ok: true });
      }

      if (b.accion === "pausar") {
        chat.pausado = !!b.pausado;
        chat.pausadoEn = chat.pausado ? Date.now() : null;
        chat.pausadoPor = chat.pausado ? "doctora" : null;
        await guardarChat(chat);
        return json({ ok: true, pausado: chat.pausado });
      }

      if (b.accion === "resolver") {
        if (chat.avisos[b.indice]) chat.avisos[b.indice].resuelto = true;
        await guardarChat(chat);
        return json({ ok: true });
      }
      return json({ error: "Acción no válida" }, 400);
    }
    return json({ error: "Método no permitido" }, 405);
  } catch (e) {
    console.error(e);
    return json({ error: e.message }, 500);
  }
};
