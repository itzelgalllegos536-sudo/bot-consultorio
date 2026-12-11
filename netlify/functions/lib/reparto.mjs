// ═══════════════════════════════════════════════════════════════════
//  REPARTO Y ORTODONCIA
//
//  La MISMA cuenta que hace el portal. No es una segunda versión: es
//  la de allá, copiada tal cual, para que el bot y la pantalla nunca
//  den números distintos del mismo cheque.
//
//  Del cheque se quita, en este orden:
//    1. el trámite (lo que cobra Med-Bill, un % del cheque)
//    2. el alta de aseguranza (una sola vez por paciente, es de ella)
//    3. los gastos que alguien puso de su bolsa (se devuelven completos)
//  Lo que queda es el neto, y ese sí se reparte renglón por renglón:
//  quien hizo el tratamiento se lleva el 60.
// ═══════════════════════════════════════════════════════════════════

import * as agenda from "./agenda.mjs";

const { sbGet } = agenda;

export const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/* ─────────── la configuración del consultorio ─────────── */

let _conf = null;
export async function config() {
  if (_conf) return _conf;
  let filas = [];
  try { filas = await sbGet("config_v2", "select=key,value"); }
  catch (e) { console.error("Sin config:", e.message); }
  const c = {};
  for (const f of filas) c[f.key] = f.value;
  _conf = {
    pctTramite:    Number(c.pct_tramite)     || 14,
    alta:          Number(c.alta_aseguranza) || 1800,
    pctReparto:    Number(c.pct_reparto)     || 60,
    diasSinCheque: Number(c.dias_sin_cheque) || 60,
    tipoCambio:    Number(c.tipo_cambio)     || 18,
  };
  return _conf;
}

/* ─────────── la cuenta ───────────
   Igual que en el portal (13-orto-reparto.js). Si algo cambia aquí,
   tiene que cambiar allá, y al revés. */

export function reparteCheque(d) {
  const monto = Number(d.monto) || 0;
  const tramite = Math.round((monto * (Number(d.pctTramite) || 0)) / 100 * 100) / 100;
  const alta = Number(d.alta) || 0;
  const gastos = (d.gastos || []).map((g) => ({ ...g, monto: Number(g.monto) || 0 }));
  const totalGastos = gastos.reduce((s, g) => s + g.monto, 0);
  const neto = Math.round((monto - tramite - alta - totalGastos) * 100) / 100;

  // paciente que no se comparte: todo es suyo, no hay nada que repartir
  if (!d.colega) {
    return {
      monto, tramite, alta, gastos, totalGastos, neto, seReparte: false,
      lineas: [], paraColega: 0,
      paraConsultorio: r2(
        neto + alta +
        gastos.filter((g) => g.quien_pago !== d.colega).reduce((s, g) => s + g.monto, 0)
      ),
      devuelto: { colega: 0, consultorio: totalGastos },
    };
  }

  const pct = Number(d.pctReparto) || 60;
  const base = (d.lineas || []).filter((l) => Number(l.monto) > 0);
  const sumaLineas = base.reduce((s, l) => s + Number(l.monto), 0);

  // el neto se parte entre los renglones en la misma proporción en que
  // el cheque los pagó; si no hay renglones, va todo a uno solo
  const lineas = (sumaLineas > 0
    ? base
    : [{ concepto: "El cheque", monto, lo_hizo: d.loHizo || "itzel" }]
  ).map((l) => {
    const parte = sumaLineas > 0 ? neto * (Number(l.monto) / sumaLineas) : neto;
    let colega, consultorio;
    if (l.lo_hizo === "ambas") {              // el saldo a favor se parte mitad y mitad
      colega = parte / 2; consultorio = parte / 2;
    } else if (l.lo_hizo === d.colega) {      // lo hizo ella: le toca el 60
      colega = parte * pct / 100; consultorio = parte * (100 - pct) / 100;
    } else {                                   // lo hizo la doctora: el 60 es suyo
      consultorio = parte * pct / 100; colega = parte * (100 - pct) / 100;
    }
    return { ...l, parte: r2(parte), para_colega: r2(colega), para_consultorio: r2(consultorio) };
  });

  // los gastos se devuelven completos a quien los puso, encima de su parte
  const gastoColega = gastos.filter((g) => g.quien_pago === d.colega).reduce((s, g) => s + g.monto, 0);
  const gastoTuyo = totalGastos - gastoColega;

  return {
    monto, tramite, alta, gastos, totalGastos, neto,
    seReparte: true, colega: d.colega, pct, lineas,
    paraColega: r2(lineas.reduce((s, l) => s + l.para_colega, 0) + gastoColega),
    paraConsultorio: r2(lineas.reduce((s, l) => s + l.para_consultorio, 0) + gastoTuyo + alta),
    devuelto: { colega: r2(gastoColega), consultorio: r2(gastoTuyo) },
  };
}

/* ─────────── la bolsa de ortodoncia ───────────
   Cuánto ha puesto la aseguranza y hasta qué mes alcanza. */

export function calculaOrto(o, bolsa) {
  const total = Number(o.colocacion || 0) + Number(o.ajuste_valor || 0) * Number(o.meses || 0);
  const entrado = Number(bolsa || 0);
  const paraAjustes = Math.max(0, entrado - Number(o.colocacion || 0));
  const cubiertos = Number(o.ajuste_valor) > 0
    ? Math.min(Number(o.meses || 0), Math.floor(paraAjustes / Number(o.ajuste_valor)))
    : 0;
  return {
    total: r2(total),
    bolsa: r2(entrado),
    para_ajustes: r2(paraAjustes),
    ajustes_cubiertos: cubiertos,
    falta: r2(Math.max(0, total - entrado)),
  };
}

/** El mes en el que va el caso, contando desde que empezó. */
export function mesActual(o, hoy = agenda.hoyISO()) {
  if (!o.mes_inicio) return null;
  const a = new Date(o.mes_inicio + "T00:00:00");
  const b = new Date(hoy + "T00:00:00");
  const meses = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  return Math.max(1, meses + 1);
}

/** ¿El paciente ya pasó de lo que cubre la aseguranza? */
export function comoVa(o, calc, hoy = agenda.hoyISO()) {
  const mes = mesActual(o, hoy);
  if (mes == null) return { mes: null, aviso: null };
  if (calc.ajustes_cubiertos >= Number(o.meses || 0))
    return { mes, aviso: null };
  if (mes > calc.ajustes_cubiertos)
    return {
      mes,
      aviso: `Va en el mes ${mes} y la aseguranza solo alcanzó para ${calc.ajustes_cubiertos} ajustes. ` +
             `De ahí en adelante el ajuste lo paga el paciente, salvo que llegue otro cheque.`,
    };
  return { mes, aviso: null };
}
