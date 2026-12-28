/* EL RESPALDO COMPLETO, cada domingo a las 3 de la mañana.
   Copia todas las tablas de la doctora al almacen privado de este sitio,
   que es otro lugar que su base: si a la base le pasa algo, esto sigue.
   Se guardan las ultimas ocho semanas. Las llaves de Google no se copian.
   Las fotos y radiografias no van: viven en el almacen de archivos. */
import { getStore } from "@netlify/blobs";
import { gzipSync } from "node:zlib";
import * as agenda from "./lib/agenda.mjs";

export const config = { schedule: "0 11 * * 0" };

export const TABLAS = ["pacientes_v2","historia_clinica_v2","citas_v2","planes_v2","tratamientos_v2","pagos_v2","gastos_v2","gastos_fijos_v2","seguros_v2","claims_v2","claim_lineas_v2","cheques_v2","cheque_lineas_v2","ortodoncia_v2","ortodoncia_citas_v2","ortodoncia_ajustes_v2","notas_clinicas_v2","consentimientos_v2","documentos_v2","catalogo_tratamientos","especialistas_v2","laboratorio_v2","periodontogramas_v2","espera_v2","criterios_v2","grupos_v2","mensajes_v2","crm_plantillas_v2","agenda_reglas_v2","agenda_tipos_v2","agenda_bloqueos_v2","insumos_v2","pagares_v2","config_v2"];
const SECRETO = /token|secret|clave|password|key|llave|refresh/i;

async function todo(t) {
  const o = [], orden = t === "config_v2" ? "key" : "id";
  for (let i = 0; i < 80; i++) {
    const l = await agenda.sbGet(t, `select=*&order=${orden}&limit=1000&offset=${i * 1000}`);
    o.push(...l);
    if (l.length < 1000) break;
  }
  return t === "config_v2" ? o.filter((r) => !SECRETO.test(r.key)) : o;
}

export default async () => {
  const datos = {}, faltan = [];
  await Promise.all(TABLAS.map(async (t) => { try { datos[t] = await todo(t); } catch (e) { faltan.push(t); console.error("respaldo", t, e.message.slice(0, 120)); } }));
  const estado = { en: new Date().toISOString(), ok: true };
  try {
    const s = getStore({ name: "respaldos", consistency: "strong" });
    await s.set(`${agenda.hoyISO()}.json.gz`, gzipSync(JSON.stringify({ fecha: estado.en, tablas: datos })));
    const { blobs } = await s.list();
    for (const b of blobs.map((x) => x.key).sort().slice(0, -8)) await s.delete(b);
    if (faltan.length) Object.assign(estado, { ok: false, porque: `no se pudo copiar: ${faltan.join(", ")}` });
  } catch (e) { Object.assign(estado, { ok: false, porque: e.message.slice(0, 160) }); }
  const v = JSON.stringify(estado), [f] = await agenda.sbGet("config_v2", "key=eq.respaldo_estado&select=key");
  if (f) await agenda.sbPatch("config_v2", "key=eq.respaldo_estado", { value: v }); else await agenda.sbPost("config_v2", { key: "respaldo_estado", value: v });
  return Response.json(estado);
};
