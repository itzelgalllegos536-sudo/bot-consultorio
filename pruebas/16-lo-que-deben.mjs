// Isabella y el portal tienen que decir la misma deuda.
import { loQueDebe } from "../netlify/functions/lib/deuda.mjs";
let ok = 0, n = 0; const v = (que, da, debe) => { n++; const b = da === debe; ok += b ? 1 : 0; console.log(b ? " ok " : " MAL", que, b ? "" : `da ${da}, debía ${debe}`); };
const P = { id: "p", moneda: "USD", tipo_cambio: 17, es_seguro: true }, dir = { quien_paga: "al consultorio" }, ree = { quien_paga: "al paciente" };
const T = [["d1", 350], ["d2", 100], ["d3", 800]].map(([id, precio]) => ({ id, precio, completado: true })).concat({ id: "d4", precio: 400, completado: false });
const L = [["d1", 350], ["d2", 80], ["d3", 0]].map(([tratamiento_id, monto_estimado]) => ({ tratamiento_id, monto_estimado }));
v("directo: solo lo no cubierto", loQueDebe({ plan: P, trats: T, seg: dir, lineas: L }), 800);
v("directo: pagó el implante en pesos", loQueDebe({ plan: P, trats: T, seg: dir, lineas: L, pagos: [{ monto: 13600, moneda: "MXN", origen: "paciente", tratamiento_id: "d3" }] }), 0);
const R = T.map((t) => ({ ...t, ...(t.id === "d1" ? { seguro_pagado: 420, reclamo_estado: "pagado" } : t.id === "d2" ? { seguro_pagado: 60, reclamo_estado: "no_pagado", reclamo_quien_paga: "paciente" } : t.id === "d3" ? { reclamo_estado: "no_pagado", reclamo_quien_paga: "paciente" } : {}) }));
const pg = [{ monto: 800, moneda: "USD", origen: "paciente", tratamiento_id: "d3" }, { monto: 410, moneda: "USD", origen: "aseguranza", tratamiento_id: "d1" }];
v("llegó el cheque: falta la diferencia", loQueDebe({ plan: P, trats: R, seg: dir, lineas: L, pagos: pg }), 40);
v("su saldo a favor la tapa", loQueDebe({ plan: P, trats: R, seg: dir, lineas: L, pagos: [...pg, { monto: 70, moneda: "USD", origen: "saldo_favor" }] }), 0);
v("vencido ya no", loQueDebe({ plan: P, trats: R, seg: { ...dir, credito_vence: "2026-01-01" }, hoy: "2026-12-27", lineas: L, pagos: [...pg, { monto: 70, moneda: "USD", origen: "saldo_favor" }] }), 40);
v("falló el trámite: no se le cobra", loQueDebe({ plan: P, trats: R.map((t) => ({ ...t, reclamo_quien_paga: "consultorio" })), seg: dir, lineas: L }), 0);
v("reembolso: debe completo", loQueDebe({ plan: P, trats: T, seg: ree, lineas: L }), 1250);
v("normal, con descuento y pago en dólares", loQueDebe({ plan: { moneda: "MXN", es_seguro: false, desc_global: 10 }, trats: [{ id: "a", precio: 1000, completado: true }], pagos: [{ monto: 20, moneda: "USD", tipo_cambio: 17 }] }), 560);
console.log(`\n  ${ok}/${n}\n`); if (ok !== n) process.exit(1);
