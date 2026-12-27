/* El mundo de mentiras donde se actua una conversacion entera:
   WhatsApp, Supabase y el modelo. Devuelve lo que se mando y a
   quien, para poder afirmar cosas en vez de suponerlas. */
import { creaBase } from "./base-falsa.mjs";

export function montaMundo({ semilla = {}, guion = [] } = {}) {
  const base = creaBase(semilla);
  const aPacientes = [];   // lo que se le mando a la gente
  const aDoctora = [];     // lo que le llego a la doctora
  const alModelo = [];     // lo que se le pidio al modelo
  const DOCTORA = "5216647639146";
  let paso = 0;

  globalThis.fetch = async (url, opciones = {}) => {
    const u = String(url);

    if (u.includes("graph.facebook.com")) {
      const cuerpo = JSON.parse(opciones.body || "{}");
      if (cuerpo.status === "read") return new Response("{}", { status: 200 });
      const texto = cuerpo.text?.body ?? cuerpo.interactive?.body?.text ?? cuerpo.template?.name ?? "(sin texto)";
      (String(cuerpo.to) === DOCTORA ? aDoctora : aPacientes).push({ a: cuerpo.to, texto, tipo: cuerpo.type, botones: (cuerpo.interactive?.action?.buttons || []).map((b) => b.reply).concat((cuerpo.interactive?.action?.sections || []).flatMap((x) => x.rows)) });
      return new Response(JSON.stringify({ messages: [{ id: "wamid.X" + Math.random() }] }), { status: 200 });
    }

    if (u.includes("api.anthropic.com")) {
      const pedido = JSON.parse(opciones.body || "{}");
      /* el system viaja como bloques para poder cachearlo: se
         aplana aqui para que las pruebas lo lean como texto */
      if (Array.isArray(pedido.system))
        pedido.system = pedido.system.map((b) => b.text || "").join("");
      alModelo.push(pedido);
      /* El guion dice que contesta el modelo en cada vuelta: puede
         ser texto, o llamadas a herramientas. Agotado el guion,
         contesta vacio -que es justo el caso que dejaba callada a la
         paciente, asi que conviene poder actuarlo-. */
      const toca = guion[paso++] ?? { texto: "" };
      const content = [];
      for (const h of toca.herramientas || [])
        content.push({ type: "tool_use", id: "tu_" + Math.random().toString(36).slice(2), name: h.nombre, input: h.con || {} });
      if (toca.texto) content.push({ type: "text", text: toca.texto });
      return new Response(JSON.stringify({
        content,
        stop_reason: (toca.herramientas || []).length ? "tool_use" : "end_turn",
      }), { status: 200, headers: { "content-type": "application/json" } });
    }

    /* Clip, el de las ligas de pago */
    if (u.includes("payclip.com")) {
      return new Response(JSON.stringify({
        payment_request_id: "clip-" + Math.random().toString(36).slice(2, 8),
        payment_request_url: "https://pay.clip.mx/abc123",
      }), { status: 200, headers: { "content-type": "application/json" } });
    }

    if (u.includes("supabase.co")) return base.responde(u, opciones);
    return new Response("{}", { status: 200 });
  };

  return { base, aPacientes, aDoctora, alModelo, vueltasUsadas: () => paso };
}

/* Un mensaje de WhatsApp como de verdad lo manda Meta. */
export function mensajeDe(waId, texto, nombre = "Rubi J.") {
  return { entry: [{ changes: [{ value: {
    metadata: { phone_number_id: "000" },
    contacts: [{ profile: { name: nombre }, wa_id: waId }],
    messages: [{ from: waId, id: "wamid." + Math.random().toString(36).slice(2),
                 timestamp: String(Math.floor(Date.now() / 1000)),
                 type: "text", text: { body: texto } }],
  } }] }] };
}

export async function entra(webhook, cuerpo) {
  let trabajo = Promise.resolve();
  const res = await webhook(
    new Request("https://x/api/webhook", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) }),
    { waitUntil: (p) => { trabajo = p; } });
  await trabajo;
  return res;
}

export function entorno() {
  Object.assign(process.env, {
    SB_URL: "https://falso.supabase.co", SB_KEY: "falsa",
    WA_PHONE_ID: "000", WA_TOKEN: "falso",
    ANTHROPIC_API_KEY: "falsa", DOCTORA_WA: "5216647639146",
    CLIP_API_KEY: "falsa",
    AVISOS_DESDE: "0", AVISOS_HASTA: "24",   // que la prueba no dependa de la hora
    /* las plantillas aprobadas en Meta: sin ellas no se le puede
       escribir a quien lleva mas de 24 h sin escribir, que es el
       caso normal de un recordatorio */
    WA_TEMPLATE_RECORDATORIO: "recordatorio_cita",
    WA_TEMPLATE_SEGUNDO: "segundo_aviso",
    WA_TEMPLATE_LIBERADA: "cita_liberada",
  });
}

/* La platica ya va en que se le dijo costo y pago por adelantado. */
export async function yaLeDijoDelPago(...numeros) {
  const { getStore } = await import("./blobs-falsos.mjs");
  for (const wa of numeros) {
    const chat = (await getStore({ name: "chats" }).get(`chat/${wa}`, { type: "json" })) ||
      { wa_id: wa, nombre: "", mensajes: [], avisos: [], ultimoMensajePaciente: 0 };
    chat.mensajes.push({ de: "isabella", texto: "Tiene un costo y se paga por adelantado para confirmar tu cita.", ts: Date.now() });
    await getStore({ name: "chats" }).setJSON(`chat/${wa}`, chat);
  }
}
