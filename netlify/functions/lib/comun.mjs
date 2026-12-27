import { getStore } from "@netlify/blobs";

const GRAPH = `https://graph.facebook.com/${process.env.GRAPH_VERSION || "v27.0"}`;

export function store() {
  return getStore({ name: "chats", consistency: "strong" });
}

export async function leerChat(waId) {
  const data = await store().get(`chat/${waId}`, { type: "json" });
  return (
    data || {
      wa_id: waId,
      nombre: "",
      mensajes: [],
      pausado: false,
      avisos: [],
      sinLeer: false,
      ultimoMensajePaciente: 0,
      actualizado: 0,
    }
  );
}

export async function guardarChat(chat) {
  chat.actualizado = Date.now();
  // Guardamos solo los últimos 200 mensajes para que no crezca sin límite
  if (chat.mensajes.length > 200) chat.mensajes = chat.mensajes.slice(-200);
  await store().setJSON(`chat/${chat.wa_id}`, chat);
}

export async function listarChats() {
  const { blobs } = await store().list({ prefix: "chat/" });
  const chats = await Promise.all(
    blobs.map((b) => store().get(b.key, { type: "json" }))
  );
  return chats.filter(Boolean).sort((a, b) => b.actualizado - a.actualizado);
}

// Evita contestar dos veces el mismo mensaje (Meta a veces reenvía)
export async function yaVisto(msgId) {
  const key = `visto/${msgId}`;
  if (await store().get(key)) return true;
  await store().set(key, "1");
  return false;
}

export async function enviarTexto(to, body) {
  const r = await fetch(`${GRAPH}/${process.env.WA_PHONE_ID}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.WA_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body, preview_url: true },
    }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    console.error("Error enviando WhatsApp", r.status, JSON.stringify(data));
    throw new Error(data?.error?.message || `WhatsApp ${r.status}`);
  }
  return data;
}

/** Mensaje con horarios para tocar. Hasta 3 van como botones a la
 *  vista; de 4 a 10, en una lista que se abre. Si Meta no lo acepta, sale
 *  escrito: el paciente nunca se queda sin sus horarios. */
export async function enviarOpciones(to, body, opciones, en = false) {
  const interactive = opciones.length <= 3
    ? { type: "button", body: { text: body },
        action: { buttons: opciones.map((o) => ({ type: "reply", reply: { id: o.id, title: o.boton.slice(0, 20) } })) } }
    : { type: "list", body: { text: body },
        action: { button: en ? "See times" : "Ver horarios",
          sections: [{ title: en ? "Available times" : "Horarios disponibles",
            rows: opciones.slice(0, 10).map((o) => ({ id: o.id, title: o.boton.slice(0, 24) })) }] } };
  const r = await fetch(`${GRAPH}/${process.env.WA_PHONE_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.WA_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to, type: "interactive", interactive }),
  });
  if (r.ok) return r.json().catch(() => ({}));
  console.error("Meta no aceptó los botones:", r.status, await r.text().catch(() => ""));
  return enviarTexto(to, `${body}\n\n${opciones.map((o) => `• ${o.cuando}`).join("\n")}`);
}

/**
 * Manda una plantilla aprobada por Meta.
 * Es la ÚNICA forma de escribirle a alguien que no nos ha escrito en las
 * últimas 24 horas. Si la plantilla no existe o no está aprobada, Meta
 * rechaza el mensaje: por eso aquí truena en vez de quedarse callado.
 */
/* La plantilla de confirmacion paso de dos variables a tres (se le
   agrego la doctora en medio). Mientras Meta aprueba la nueva, la
   vieja sigue activa y espera dos: si contesta que no cuadran los
   parametros, se reintenta sin la doctora. Asi el bot funciona antes
   y despues de la aprobacion, sin tener que cuadrar el deploy con la
   revision de Meta. */
/* ── por que esto prueba varias formas ──────────────────────────
   Una plantilla de Meta puede llevar variables en el ENCABEZADO
   ademas de en el cuerpo, y entonces hay que mandar los dos: si falta
   el encabezado, Meta rechaza el mensaje entero. La de cita agendada
   es asi -su titulo dice "Cita agendada con la {{1}}"- y el codigo
   mandaba solo el cuerpo, asi que no salia ninguna confirmacion y el
   aviso decia nada mas "la plantilla no pego".

   Desde aqui no se sabe que forma tiene cada plantilla, y preguntarle
   a Meta por cada mensaje seria una llamada de mas. Asi que se
   intentan las formas posibles, de la mas completa a la mas simple, y
   se queda con la primera que pegue. */
export async function enviarPlantilla(to, plantilla, parametros = [], idioma = "es_MX", encabezado = null) {
  const cuerpos = parametros.length === 3
    ? [parametros, [parametros[0], parametros[2]]]   // con doctora y sin ella
    : [parametros];
  const formas = [];
  for (const cuerpo of cuerpos) {
    if (encabezado) formas.push({ cuerpo, encabezado });
    formas.push({ cuerpo, encabezado: null });
  }

  let ultimo = null;
  for (const f of formas) {
    try {
      return await mandaPlantilla(to, plantilla, f.cuerpo, idioma, f.encabezado);
    } catch (e) {
      ultimo = e;
      /* Si el nombre o el idioma no existen, probar otra forma del
         mismo mensaje no va a servir de nada. */
      if (/132001|does not exist|no existe/i.test(String(e.message || ""))) throw e;
    }
  }
  throw ultimo;
}

async function mandaPlantilla(to, plantilla, parametros = [], idioma = "es_MX", encabezado = null) {
  const r = await fetch(`${GRAPH}/${process.env.WA_PHONE_ID}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.WA_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: plantilla,
        language: { code: idioma },
        components: [
          ...(encabezado
            ? [{ type: "header", parameters: [{ type: "text", text: String(encabezado) }] }]
            : []),
          ...(parametros.length
            ? [{ type: "body", parameters: parametros.map((t) => ({ type: "text", text: String(t) })) }]
            : []),
        ],
      },
    }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    console.error("Error enviando plantilla", r.status, JSON.stringify(data));
    throw new Error(data?.error?.message || `Plantilla ${r.status}`);
  }
  return data;
}

/** ¿la persona nos escribió en las últimas 24 h? Si no, solo se puede plantilla. */
export function ventanaAbierta(chat) {
  return Date.now() - (chat?.ultimoMensajePaciente || 0) < 24 * 60 * 60 * 1000;
}

export async function marcarLeido(msgId) {
  try {
    await fetch(`${GRAPH}/${process.env.WA_PHONE_ID}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.WA_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        status: "read",
        message_id: msgId,
      }),
    });
  } catch (e) {
    console.error("No se pudo marcar como leído", e);
  }
}

// Descarga una imagen/archivo que mandó el paciente (para verla en la bandeja)
export async function descargarMedia(mediaId) {
  const auth = { Authorization: `Bearer ${process.env.WA_TOKEN}` };
  const meta = await fetch(`${GRAPH}/${mediaId}`, { headers: auth }).then((r) =>
    r.json()
  );
  if (!meta.url) throw new Error("No se encontró el archivo");
  const file = await fetch(meta.url, { headers: auth });
  return { body: await file.arrayBuffer(), mime: meta.mime_type || "application/octet-stream" };
}

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
