/* La propuesta de plan, pensada con calma: hasta quince minutos en vez
   de uno. Solo la llama /api/plan, con su firma. */
import { propon } from "./plan.mjs";
import { firmaBuena } from "./lib/cerebro.mjs";
import * as agenda from "./lib/agenda.mjs";

export const config = { path: "/api/plan-fondo", background: true };

export default async (req) => {
  const txt = await req.text();
  if (!firmaBuena(req, txt)) return;
  const b = JSON.parse(txt), fila = `id=eq.${b.trabajo}`;
  const deja = (d) => agenda.sbPatch("cerebro_v2", fila, { ...d, listo_en: new Date().toISOString() });
  /* nunca truena: si tronara, Netlify la repetiria y se cobraria dos veces */
  try { await deja({ estado: "listo", respuesta: { ok: true, ...(await propon(b)) } }); }
  catch (e) { console.error("plan-fondo:", e); await deja({ estado: "fallo", respuesta: { ok: false, error: e.message } }).catch(() => {}); }
};
