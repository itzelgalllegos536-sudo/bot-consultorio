// Cuánto debe un paciente, con las mismas reglas que el portal (motor en nuevo.html).
//
//   · Solo debe lo ya terminado. El plan es una propuesta.
//   · Si su aseguranza le paga al consultorio: lo cubierto espera al cheque; lo no cubierto sí se le cobra.
//     Cuando llega la respuesta, debe la diferencia, salvo que haya fallado el trámite.
//   · Si su aseguranza le reembolsa a él, le debe completo al consultorio.
//   · El cheque de la aseguranza no es un pago del paciente. El saldo a favor sí, hasta que vence.
const num = (x) => Number(x) || 0;
const deSeguro = (p) => /aseguranza|aseguradora|seguro/i.test(String(p.origen || ""));
const deOrto = (p) => /orto/i.test(String(p.origen || "")) || (!p.plan_id && /^ajuste del mes\b/i.test(String(p.concepto || "")));

export function loQueDebe({ plan, trats = [], pagos = [], seg = null, lineas = [], hoy = "", tc = 18 }) {
  if (!plan) return 0;
  const mon = String(plan.moneda || "MXN").toUpperCase(), t0 = num(plan.tipo_cambio) || tc;
  const aPlan = (n, m, t) => (m === mon ? n : m === "USD" ? n * (t || t0) : n / (t || t0));
  const porSeguro = plan.es_seguro !== false && !!seg, alConsultorio = porSeguro && !/paciente/i.test(String(seg.quien_paga || ""));
  const linea = Object.fromEntries(lineas.filter((l) => l.tratamiento_id).map((l) => [String(l.tratamiento_id), l]));
  const espera = new Set(); let debe = 0;
  for (const t of trats.filter((x) => x.completado)) {
    let p = porSeguro && num(t.precio_seguro) ? num(t.precio_seguro) : num(t.precio);
    p *= (1 - num(t.descuento_pct) / 100) * (1 - num(plan.desc_global) / 100);
    if (alConsultorio) {
      const l = linea[String(t.id)], resuelto = t.seguro_pagado != null || /^(pagado|no_pagado|parcial|rechazado)$/i.test(String(t.reclamo_estado || ""));
      if (resuelto) p = /consultorio/i.test(String(t.reclamo_quien_paga || "")) ? 0 : Math.max(0, p - aPlan(num(t.seguro_pagado), "USD"));
      else if (l && (l.monto_estimado == null || num(l.monto_estimado) > 0)) { espera.add(String(t.id)); continue; }
    }
    debe += p;
  }
  const vence = String(seg?.credito_vence || "").slice(0, 10);
  const pagado = pagos.filter((p) => !deSeguro(p) && !deOrto(p) && !espera.has(String(p.tratamiento_id))
      && !(p.origen === "saldo_favor" && !p.tratamiento_id && vence && hoy && vence < hoy))
    .reduce((s, p) => s + aPlan(num(p.monto), String(p.moneda || mon).toUpperCase(), num(p.tipo_cambio)), 0);
  const d = Math.round((debe - pagado) * 100) / 100;
  return d < (mon === "USD" ? 0.06 : 1) ? 0 : d;
}
