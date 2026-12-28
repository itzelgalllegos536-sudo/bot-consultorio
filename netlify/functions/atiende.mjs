/* Aqui se atienden los mensajes de WhatsApp, con calma: hasta quince
   minutos en vez de uno. Solo lo llama el webhook, con su firma. */
import { procesar } from "./webhook.mjs";
import { firmaBuena } from "./lib/cerebro.mjs";

export const config = { path: "/api/atiende", background: true };

export default async (req) => {
  const raw = await req.text();
  if (!firmaBuena(req, raw)) return;
  /* nunca truena: si tronara, Netlify lo repetiria */
  try { await procesar(JSON.parse(raw)); } catch (e) { console.error("Error procesando", e); }
};
