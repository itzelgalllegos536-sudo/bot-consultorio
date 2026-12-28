/* Las listas nuevas del portal, del lado de Isabella: quien quiere venir
   antes, lo que esta en el laboratorio, quien se quedo sin agendar y a
   quien hay que preguntarle como sigue. Son las mismas tablas. */
import * as agenda from "./agenda.mjs";
import { TOOL_GRUPOS, correGrupos } from "./grupos.mjs";

const { sbGet, sbPost, sbPatch } = agenda;
const enPal = (f) => agenda.fechaEnPalabras(f);
const min = (h) => { const [a, b] = String(h || "0:0").split(":").map(Number); return a * 60 + (b || 0); };
const diaDe = (iso) => new Date(iso + "T12:00:00Z").getUTCDay();
const nom = (p) => [p?.nombre, p?.apellidos].filter(Boolean).join(" ");

/* ── lista de espera ── */
export async function anotaEspera(e) {
  const fila = {
    paciente_id: e.paciente_id || null, nombre: e.nombre, telefono: e.telefono || null, tratamiento: e.tratamiento || null,
    minutos: Number(e.minutos) || 60, dias: (e.dias || []).map(Number).filter((n) => n >= 1 && n <= 6),
    turno: ["manana", "tarde"].includes(e.turno) ? e.turno : null, doctora: e.doctora || null, nota: e.nota || null,
    antes_de: e.antes_de || null, cita_id: e.cita_id || null, estado: "activa",
  };
  const suyas = await sbGet("espera_v2", "estado=eq.activa&select=*&limit=300");
  const ya = (suyas || []).find((x) => (fila.paciente_id && x.paciente_id === fila.paciente_id) ||
    (fila.telefono && x.telefono && agenda.diezDigitos(x.telefono) === agenda.diezDigitos(fila.telefono)));
  if (ya) { await sbPatch("espera_v2", `id=eq.${ya.id}`, fila); return ya; }
  return sbPost("espera_v2", fila);
}
export const leQueda = (e, c) => {
  const h = min(c.hora);
  if ((e.dias || []).length && !e.dias.map(Number).includes(diaDe(c.fecha))) return false;
  if ((e.turno === "manana" && h >= 780) || (e.turno === "tarde" && h < 780)) return false;
  if (e.doctora && c.doctora && e.doctora !== c.doctora) return false;
  if (Number(e.minutos) > (Number(c.duracion_min) || 60)) return false;
  return !(e.antes_de && c.fecha >= e.antes_de);
};
/** Al soltarse una cita, a quien le sirve ese lugar. Solo se le dice a ella. */
export async function quienLoQuiere(cita) {
  try {
    const l = (await sbGet("espera_v2", "estado=eq.activa&order=creado_en.asc&limit=200") || [])
      .filter((e) => !(e.paciente_id && e.paciente_id === cita.paciente_id) && leQueda(e, cita));
    if (!l.length) return "";
    return ` Ese lugar lo ${l.length === 1 ? "quiere" : "quieren"}: ${l.slice(0, 3).map((e) => `${e.nombre}${e.tratamiento ? ` (${e.tratamiento})` : ""}`).join(", ")}. Dime a quién se lo ofrezco.`;
  } catch (e) { console.error("Lista de espera:", e.message); return ""; }
}

/* ── laboratorio ── */
export async function enLaboratorio() {
  const L = (await sbGet("laboratorio_v2", "colocado_en=is.null&order=promete.asc&limit=200")) || [];
  if (!L.length) return [];
  const pids = [...new Set(L.map((x) => x.paciente_id).filter(Boolean))], hoy = agenda.hoyISO();
  const tids = L.map((x) => x.tratamiento_id).filter(Boolean);
  const [P, C, T] = await Promise.all([
    pids.length ? sbGet("pacientes_v2", `id=in.(${pids.join(",")})&select=id,nombre,apellidos`) : [],
    pids.length ? sbGet("citas_v2", `paciente_id=in.(${pids.join(",")})&fecha=gte.${hoy}&estado=in.(pendiente,confirmada)&select=paciente_id,fecha,hora&order=fecha.asc`) : [],
    tids.length ? sbGet("tratamientos_v2", `id=in.(${tids.join(",")})&completado=is.true&select=id`) : [],
  ]);
  const ya = new Set((T || []).map((t) => t.id));
  return L.filter((x) => !ya.has(x.tratamiento_id)).map((x) => {
    const c = (C || []).find((y) => y.paciente_id === x.paciente_id) || null;
    return { ...x, paciente: nom((P || []).find((p) => p.id === x.paciente_id)) || x.nombre || "Sin paciente", cita: c,
      atrasado: !x.recibido_en && x.promete && x.promete < hoy, noLlega: !x.recibido_en && c && x.promete && x.promete > c.fecha };
  });
}

/* ── lo que se quedo sin agendar ── */
export async function sinAgendar() {
  const hoy = agenda.hoyISO();
  const [P, C, Pl, T, N] = await Promise.all([
    sbGet("pacientes_v2", "select=id,nombre,apellidos,telefono,crm_estado&limit=5000"),
    sbGet("citas_v2", `fecha=gte.${agenda.sumaDias(hoy, -90)}&select=paciente_id,fecha,estado,tratamiento,doctora&order=fecha.desc&limit=5000`),
    sbGet("planes_v2", "estado=eq.activo&select=id,paciente_id,moneda,created_at&order=created_at.desc&limit=3000"),
    sbGet("tratamientos_v2", "completado=is.false&select=plan_id,nombre,precio&limit=6000"),
    sbGet("config_v2", "key=eq.limpiezas&select=value"),
  ]);
  let notas = {}; try { notas = JSON.parse(N?.[0]?.value || "{}"); } catch { /* sin notas */ }
  const viva = (c) => c.estado !== "cancelada" && c.estado !== "no_asistio";
  const conCita = new Set((C || []).filter((c) => viva(c) && c.fecha >= hoy).map((c) => c.paciente_id));
  const plan = {}; (Pl || []).forEach((p) => { if (!plan[p.paciente_id]) plan[p.paciente_id] = p; });
  const por = {}; (T || []).forEach((t) => (por[t.plan_id] = por[t.plan_id] || []).push(t));
  const cancelaron = [], pendientes = [];
  for (const p of P || []) {
    if (p.crm_estado === "archivado" || conCita.has(p.id)) continue;
    const suyas = (C || []).filter((c) => c.paciente_id === p.id), c = suyas.find((x) => !viva(x));
    if (c && c.doctora !== "karina" && !suyas.some((x) => viva(x) && x.fecha >= c.fecha)) { if (!(notas[p.id]?.cvL > hoy)) cancelaron.push({ id: p.id, nombre: nom(p), que: c.estado === "no_asistio" ? "faltó" : "canceló", cita: c.fecha, tratamiento: c.tratamiento }); continue; }
    const l = plan[p.id] ? por[plan[p.id].id] || [] : [];
    if (l.length && !(notas[p.id]?.pgL > hoy)) pendientes.push({ id: p.id, nombre: nom(p), tratamientos: l.map((t) => t.nombre).slice(0, 6), total: l.reduce((a, t) => a + (Number(t.precio) || 0), 0), moneda: plan[p.id].moneda || "MXN" });
  }
  return { cancelaron: cancelaron.slice(0, 25), con_tratamiento_pendiente: pendientes.sort((a, b) => b.total - a.total).slice(0, 25) };
}

/* ══ LAS HERRAMIENTAS DE ELLA ══ */
export const TOOLS_LISTAS = [
  TOOL_GRUPOS,
  {
    name: "aprender",
    description:
      "Guarda un criterio de la doctora: cómo decide, qué prefiere, cómo quiere que se diga algo. Úsala cuando ella te enseñe ('aprende', 'de ahora en adelante', 'siempre', 'nunca', 'yo en esos casos…') o cuando te diga que sí a una propuesta tuya. " +
      "Escribe la regla como un principio que sirva para casos nuevos, no como la anécdota, y conserva SU porqué. Si no te dijo el porqué y cambia cómo se aplicaría, pregúntaselo en media frase después de guardarla. " +
      "Si contradice uno que ya está en 'Cómo piensa y decide la doctora', no guardes dos: pregúntale cuál vale, y al cambiarlo manda su id.",
    input_schema: {
      type: "object",
      properties: {
        regla: { type: "string", description: "Qué hace ella, en una frase que se entienda sola" },
        porque: { type: "string", description: "Su razón, con lo que ella dijo. Vacío si no la dijo: no la inventes." },
        alcance: { type: "string", enum: ["todo", "pacientes", "interno"], description: "pacientes: cómo tratarlos. interno: dinero, trámites, su vida; esto nunca llega a la plática con pacientes." },
        id: { type: "string", description: "Sólo si cambia uno que ya existe" },
      },
      required: ["regla", "alcance"],
    },
  },
  {
    name: "proponer_criterio",
    description:
      "Cuando ella corrige algo tuyo (un mensaje, un horario, una decisión) y la corrección deja ver una regla que serviría otra vez, déjala propuesta. No la des por aprendida: pregúntale en media frase si siempre es así. Si es un cambio de una sola vez, no propongas nada.",
    input_schema: { type: "object", properties: { regla: { type: "string" }, porque: { type: "string" }, alcance: { type: "string", enum: ["todo", "pacientes", "interno"] } }, required: ["regla", "alcance"] },
  },
  {
    name: "olvidar_criterio",
    description: "Quita un criterio que ella ya no quiere. El id sale de 'Cómo piensa y decide la doctora'.",
    input_schema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
  },
  {
    name: "por_agendar",
    description: "Quién se quedó sin su siguiente cita: los que cancelaron o faltaron y no volvieron, y los que traen tratamiento pendiente en su plan, con cuánto suma.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "lista_de_espera",
    description: "La lista de quienes quieren venir antes si se abre un lugar. Para verla, anotar a alguien o quitarlo. Para ofrecerle el lugar a uno, usa mandar_al_paciente o contestar_al_que_espera con UN solo horario.",
    input_schema: {
      type: "object",
      properties: {
        accion: { type: "string", enum: ["ver", "anotar", "quitar"] },
        id: { type: "string", description: "Para quitar: el id que da ver" },
        paciente_id: { type: "string" }, nombre: { type: "string" }, telefono: { type: "string" }, tratamiento: { type: "string" }, minutos: { type: "number" },
        dias: { type: "array", items: { type: "integer" }, description: "1 lunes … 6 sábado" }, turno: { type: "string", enum: ["cualquiera", "manana", "tarde"] }, nota: { type: "string" },
      },
      required: ["accion"],
    },
  },
  {
    name: "laboratorio",
    description: "Los trabajos de laboratorio: qué se mandó, cuándo llega y si va a estar para la cita. Para verlos, mandar uno, marcar que ya llegó o cambiarle la fecha.",
    input_schema: {
      type: "object",
      properties: {
        accion: { type: "string", enum: ["ver", "mandar", "ya_llego", "ya_se_coloco", "cambiar_fecha"] },
        id: { type: "string", description: "El que da ver, para todo menos ver y mandar" },
        paciente_id: { type: "string" }, paciente: { type: "string", description: "Su nombre" }, trabajo: { type: "string", description: "Corona, puente, carilla…" }, pieza: { type: "string" },
        color: { type: "string" }, material: { type: "string" }, laboratorio: { type: "string" }, promete: { type: "string", description: "Qué día llega, 2026-12-31" }, nota: { type: "string" },
      },
      required: ["accion"],
    },
  },
];

export async function correLista(nombre, a = {}) {
  if (nombre === "aprender" || nombre === "proponer_criterio") {
    const { guardaCriterio } = await import("./cerebro.mjs");
    const prop = nombre === "proponer_criterio";
    await guardaCriterio({ id: prop ? null : a.id, regla: a.regla, porque: a.porque, alcance: a.alcance, estado: prop ? "propuesta" : "activo" });
    return prop ? "Quedó como propuesta, todavía no la uso. Pregúntale en media frase si siempre es así; si dice que sí, usa aprender."
      : "Guardado. Ya lo usas aquí, con los pacientes y en el portal. Díselo en media frase." + (a.porque ? "" : " No te dijo el porqué: si cambia cómo se aplica, pregúntaselo.");
  }
  if (nombre === "olvidar_criterio") {
    const { olvida } = await import("./cerebro.mjs");
    const r = await sbPatch("criterios_v2", `id=eq.${encodeURIComponent(a.id)}`, { estado: "quitado", actualizado_en: new Date().toISOString() });
    olvida();
    return r ? `Olvidado: "${r.regla}".` : "No encontré ese criterio.";
  }
  if (nombre === "tipos_de_paciente") return correGrupos(a);
  if (nombre === "por_agendar") return sinAgendar();
  if (nombre === "lista_de_espera") {
    if (a.accion === "quitar") { await sbPatch("espera_v2", `id=eq.${encodeURIComponent(a.id)}`, { estado: "quitada" }); return "Quitado de la lista."; }
    if (a.accion === "anotar") {
      if (!a.nombre && !a.paciente_id) return "Falta el nombre.";
      let nombreP = a.nombre, tel = a.telefono;
      if (a.paciente_id) { const [p] = await sbGet("pacientes_v2", `id=eq.${encodeURIComponent(a.paciente_id)}&select=nombre,apellidos,telefono&limit=1`); if (p) { nombreP = nom(p); tel = tel || p.telefono; } }
      await anotaEspera({ ...a, nombre: nombreP, telefono: tel });
      return `${nombreP} quedó en la lista de espera.`;
    }
    const l = (await sbGet("espera_v2", "estado=eq.activa&order=creado_en.asc&limit=100")) || [];
    return l.length ? l.map((e) => ({ id: e.id, nombre: e.nombre, telefono: e.telefono, para: e.tratamiento, minutos: e.minutos, dias: e.dias, turno: e.turno, su_cita: e.antes_de, nota: e.nota })) : "Nadie está esperando lugar.";
  }
  if (nombre === "laboratorio") {
    const hoy = agenda.hoyISO();
    if (a.accion === "ver") {
      const l = await enLaboratorio();
      return l.length ? l.map((x) => ({ id: x.id, paciente: x.paciente, trabajo: x.trabajo, pieza: x.pieza, laboratorio: x.laboratorio, enviado: x.enviado_en, llega: x.promete, llego: x.recibido_en, su_cita: x.cita?.fecha || null, ojo: x.atrasado ? "ya debió llegar" : x.noLlega ? "llega después de su cita" : undefined })) : "No hay trabajos en el laboratorio.";
    }
    if (a.accion === "mandar") {
      if (!a.trabajo) return "Falta qué trabajo es.";
      const dias = Number((await sbGet("config_v2", "key=eq.lab_dias&select=value"))?.[0]?.value) || 7, promete = a.promete || agenda.sumaDias(hoy, dias);
      await sbPost("laboratorio_v2", { paciente_id: a.paciente_id || null, nombre: a.paciente || null, trabajo: a.trabajo, pieza: a.pieza || null, color: a.color || null, material: a.material || null, laboratorio: a.laboratorio || null, enviado_en: hoy, promete, nota: a.nota || null });
      return `Anotado: ${a.trabajo}${a.pieza ? " " + a.pieza : ""}, llega el ${enPal(promete)}${a.promete ? "" : " (fecha propuesta, díselo)"}.`;
    }
    const d = { ya_llego: { recibido_en: hoy }, ya_se_coloco: { colocado_en: hoy }, cambiar_fecha: { promete: a.promete } }[a.accion];
    if (!d || !a.id || (a.accion === "cambiar_fecha" && !a.promete)) return "Falta el id o la fecha.";
    const r = await sbPatch("laboratorio_v2", `id=eq.${encodeURIComponent(a.id)}`, d);
    return r ? "Listo." : "No encontré ese trabajo.";
  }
  return null;
}

/* ══ COMO SIGUE, AL DIA SIGUIENTE ══ */
const CIRUGIA = /extracci|cirug|endodon|conducto|implante|injerto|frenec|apicec|alargamiento|elevaci[oó]n de seno/i, NO_ES = /corona|consulta|revisi/i, COD = /^(D3[1-4]\d\d|D42[1-8]\d|D60[1-4]\d|D7[1-9]\d\d)$/;
export const esCirugia = (t) => COD.test(String(t.codigo_cdt || "")) || (CIRUGIA.test(t.nombre || "") && !NO_ES.test(t.nombre || ""));
export async function deAyer() {
  const ayer = agenda.sumaDias(agenda.hoyISO(), -1);
  const T = ((await sbGet("tratamientos_v2", `completado=is.true&fecha_terminado=gte.${ayer}&fecha_terminado=lt.${agenda.hoyISO()}&select=id,plan_id,nombre,codigo_cdt,catalogo_id,fecha_terminado&limit=200`)) || []).filter(esCirugia);
  if (!T.length) return [];
  const P = await sbGet("planes_v2", `id=in.(${[...new Set(T.map((t) => t.plan_id))].join(",")})&select=id,paciente_id`), m = {};
  T.forEach((t) => { const p = (P || []).find((x) => x.id === t.plan_id)?.paciente_id; if (p) (m[p] = m[p] || []).push(t); });
  const ids = Object.keys(m); if (!ids.length) return [];
  const [Q, M] = await Promise.all([sbGet("pacientes_v2", `id=in.(${ids.join(",")})&select=id,nombre,apellidos,nombre_corto,telefono,idioma`),
    sbGet("mensajes_prog_v2", `tipo=eq.cuidado&creado_en=gte.${ayer}&select=paciente_id`)]);
  const ya = new Set((M || []).map((x) => x.paciente_id));
  return (Q || []).filter((p) => !ya.has(p.id)).map((p) => ({ p, l: m[p.id], fecha: ayer }));
}
