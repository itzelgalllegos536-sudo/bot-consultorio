/* TIPOS DE PACIENTE.

   Gente que llega por otro lado y paga distinto: los de su especialidad,
   los de un convenio, los referidos de alguien. Antes, para que Isabella
   los atendiera con otros costos, habia que cambiar el codigo. Ahora la
   doctora los da de alta hablandole por WhatsApp o en el portal, y desde
   ese momento valen.

   Cada uno trae como se reconoce, que se le explica, sus citas con su
   costo y duracion, sus precios y sus limites. Viven en grupos_v2. */
import * as agenda from "./agenda.mjs";

const limpio = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
let guardado = null;
export const olvidaGrupos = () => { guardado = null; };

/** Los que estan encendidos y no se han vencido. */
export async function grupos() {
  if (guardado && Date.now() - guardado.ts < 60000) return guardado.l;
  let l = [];
  try { l = await agenda.sbGet("grupos_v2", "activo=is.true&order=creado_en.asc&limit=30"); }
  catch (e) { console.error("Tipos de paciente:", e.message); }
  l = (l || []).filter((g) => !g.hasta || g.hasta >= agenda.hoyISO());
  guardado = { l, ts: Date.now() };
  return l;
}
export async function grupoDe(id) { return id ? (await grupos()).find((g) => String(g.id) === String(id)) || null : null; }

/* ── LOS PRECIOS SALEN DEL PORTAL ─────────────────────────────
   El de especialidad es el particular del catalogo con el porcentaje de
   Configuracion, ya cerrado; si ella le puso uno a mano, ese manda. Es la
   misma cuenta que espe.js del portal: si se cambia una, se cambia la otra. */
export function cerrado(n, moneda) {
  n = Number(n) || 0; if (n <= 0) return 0;
  const p = moneda === "USD" ? 5 : n < 1000 ? 50 : 100;
  return Math.max(p, Math.round((n + 1e-6) / p) * p);
}
const deEspe = (g) => Number(g?.tipo_paciente) === 3;
async function pctEspe() { const { config_ } = await import("./tipos.mjs"); const v = Number(await config_("ajuste_tipo3", -50)); return Number.isFinite(v) ? v : -50; }
export async function listaEspe() {
  const pct = await pctEspe(), l = await agenda.sbGet("catalogo_tratamientos", "activo=is.true&select=*&order=nombre.asc&limit=400");
  return (l || []).filter((c) => Number(c.precio) > 0).map((c) => ({ nombre: c.nombre, moneda: c.moneda === "USD" ? "USD" : "MXN",
    precio: c.precio_especialidad != null && c.precio_especialidad !== "" ? Number(c.precio_especialidad) : cerrado(Number(c.precio) * (1 + pct / 100), c.moneda) }));
}
/* lo que cuesta una cita del grupo: lo que ella le puso; si no, lo que
   cuesta esa misma cita para todos, con el precio que les toca */
async function costoCita(g, c) {
  if (Number(c.precio) > 0) return { precio: Number(c.precio), moneda: String(c.moneda || "MXN").toUpperCase() };
  const { tiposDeCita, claseDe } = await import("./tipos.mjs"), clase = claseDe(c.nombre);
  const t = clase && (await tiposDeCita(false)).find((x) => x.clase === clase);
  if (!(Number(t?.precio) > 0)) return null;
  return { precio: deEspe(g) ? cerrado(t.precio * (1 + (await pctEspe()) / 100)) : t.precio, moneda: "MXN" };
}

/** Una cita del grupo, con la misma forma que las de tipos.mjs. */
async function comoTipo(g, i, en) {
  const c0 = g.citas?.[i], costo = c0 && await costoCita(g, c0); if (!costo) return null;
  const c = { ...c0, ...costo };
  const { config_, r2 } = await import("./tipos.mjs");
  const suya = String(c.moneda || "MXN").toUpperCase(), tc = Number(await config_("tipo_cambio", 18)) || 18;
  const moneda = suya === "USD" || en ? "USD" : "MXN", precio = moneda === suya ? r2(c.precio) : Math.ceil(Number(c.precio) / tc);
  const pct = c.anticipo_pct == null || c.anticipo_pct === "" ? 100 : Number(c.anticipo_pct);
  return { clave: `g:${g.id}:${i}`, clase: "grupo", nombre: `${c.nombre} (${g.nombre})`, nombre_en: c.nombre_en || c.nombre, duracion_min: Number(c.minutos) || 60,
    precio, anticipo: Math.round(precio * pct / 100), anticipo_pct: pct, moneda, franja: null, descripcion: "", etiqueta: "", liga: null };
}
export async function tipoDeGrupo(clave, en = false) {
  const [, id, i] = String(clave).split(":"); const g = await grupoDe(id);
  return g ? comoTipo(g, Number(i), en) : null;
}
/** Cual de sus citas es. Si no se sabe, la primera: es con la que se empieza. */
export async function citaDeGrupo(id, nombre, en = false) {
  const g = await grupoDe(id); if (!g?.citas?.length) return null;
  const n = limpio(nombre).split(/\W+/).filter((x) => x.length > 3);
  let mejor = 0, v = 0;
  g.citas.forEach((c, i) => { const m = n.filter((x) => limpio(c.nombre).includes(x)).length; if (m > v) { v = m; mejor = i; } });
  return comoTipo(g, mejor, en);
}

const pesos = (x) => `${String(x.moneda || "MXN").toUpperCase() === "USD" ? "US$" : "$"}${Number(x.precio).toLocaleString("es-MX")}${String(x.moneda || "MXN").toUpperCase() === "USD" ? "" : " MXN"}`;
const enLista = (l) => (l || []).filter((x) => x?.nombre).map((x) => `${x.nombre}: ${Number(x.precio) > 0 ? pesos(x) : "se dice en la valoración"}${x.nota ? ` (${x.nota})` : ""}`).join("; ");

/** Para el prompt con pacientes. */
export async function bloqueGrupos(chat, en = false) {
  const l = await grupos(); if (!l.length) return "";
  /* a quien ella ya marco como tipo 3 en su expediente le tocan esos precios */
  const suyo = l.find((g) => String(g.id) === String(chat?.grupo)) || (Number(chat?.paciente?.tipo_paciente) === 3 ? l.find(deEspe) : null);
  if (suyo && !chat.grupo) chat.grupo = suyo.id;
  const uno = async (g) => {
    const citas = (await Promise.all((g.citas || []).map((_, i) => comoTipo(g, i, en)))).filter(Boolean);
    return `## ${g.nombre} [${g.id}]\n` +
      (g.reconocer ? `Cómo lo reconoces: ${g.reconocer}\n` : "") + (g.explica ? `Qué le explicas: ${g.explica}\n` : "") +
      (citas.length ? `Sus citas: ${citas.map((c) => `${c.nombre.replace(` (${g.nombre})`, "")}, ${c.moneda === "USD" ? "US$" : "$"}${c.precio}${c.moneda === "USD" ? "" : " MXN"}, ${c.anticipo >= c.precio ? "se paga completa por adelantado" : `se agenda pagando ${c.anticipo} por adelantado`}, dura ${c.duracion_min} minutos`).join("; ")}.\n` : "Todavía no tiene cita con costo: si quiere agendar, pregúntale a la doctora.\n") +
      (g.reglas ? `Límites: ${g.reglas}\n` : "");
  };
  if (suyo) return `\n\n# ESTA PERSONA ES DE: ${suyo.nombre}\n${await uno(suyo)}` + (await preciosDe(suyo)) +
    `Con ella valen ESTAS citas y ESTOS costos, no los de la lista general ni la regla de las tres citas. Manda grupo "${suyo.id}" en horarios_disponibles y apartar_cita. ` +
    `Los precios de aquí sí los puedes decir, sólo el de lo que pregunte (nunca la lista completa), y que el definitivo se confirma en su valoración. De lo que no esté aquí, no inventes: pregúntale a la doctora.`;
  return `\n\n# Tipos de paciente con costos distintos\n${(await Promise.all(l.map(uno))).join("\n")}\n` +
    `Si lo que dice la persona (o el anuncio por el que llegó) deja claro que es de uno de éstos, usa precios_del_tipo con su id ANTES de contestarle: te da sus precios y queda anotado. Si podría ser pero no está claro, pregúntaselo en una línea, sin decirle el precio todavía. ` +
    `A todos los demás los atiendes con la lista general, y no les menciones que existen estos otros costos. ` +
    `Con los de estos tipos no aplica la regla de las tres citas: valen las suyas.` +
    (chat?.paciente && Number(chat.paciente.tipo_paciente) !== 3 ? ` OJO: esta persona ya tiene expediente. Si pide uno de estos costos, no se lo des tú: registra un aviso 'no_se' preguntándole a la doctora si la pasa a ese tipo.` : "");
}
/** Lo que cuestan los tratamientos para ese grupo. */
export async function preciosDe(g) {
  let l = [];
  if (deEspe(g)) try { l = await listaEspe(); } catch (e) { console.error("Precios de especialidad:", e.message); }
  l = junta(l, g.precios);
  return l.length ? `Lo que le cuestan los tratamientos: ${enLista(l)}.\n` : "No tiene precios aparte: los tratamientos se cotizan en la valoración.\n";
}
export const TOOL_PRECIOS = (ids) => ({
  name: "precios_del_tipo",
  description: "Los precios de quien es de un tipo de paciente con costos distintos. Úsala en cuanto quede claro que la persona es de ese tipo, antes de decirle cualquier costo.",
  input_schema: { type: "object", properties: { grupo: { type: "string", enum: ids } }, required: ["grupo"] },
});
export async function correPrecios(chat, id) {
  if (chat.paciente && Number(chat.paciente.tipo_paciente) !== 3)
    return "Ya tiene expediente como paciente del consultorio: esos costos no se los des tú. Registra un aviso 'no_se' preguntándole a la doctora, y dile que en un momento se lo confirmas.";
  const g = await grupoDe(id); if (!g) return "Ese tipo de paciente ya no está.";
  chat.grupo = g.id;
  const c = await comoTipo(g, 0, chat.paciente?.idioma === "en");
  return `Es de: ${g.nombre}. ${c ? `Empieza con: ${c.nombre.replace(` (${g.nombre})`, "")}, ${c.moneda === "USD" ? "US$" : "$"}${c.precio}, se paga por adelantado para agendar.` : ""} ${await preciosDe(g)}Dile sólo el precio de lo que preguntó; el definitivo se confirma en su valoración.`;
}

/* ══ LO QUE ELLA LE DICE ══ */
export const TOOL_GRUPOS = {
  name: "tipos_de_paciente",
  description:
    "Grupos de pacientes con costos o trato distinto: los de su especialidad, los de un convenio, los que manda alguien. Úsala cuando ella diga que van a hablar pacientes de tal lado con otros precios, o quiera ver, cambiar, apagar o encender uno. " +
    "guardar crea uno nuevo (queda en borrador) o cambia el que ya existe con su id; manda sólo lo que ella dijo. Las citas y los precios se cambian por nombre: los que no mandes se quedan como están. " +
    "Los precios de especialidad NO se dictan: salen solos del catálogo del portal, a la mitad y cerrados (precios_de: especialidad). Pon precio sólo si ella te dio uno distinto. Si no sabes cómo reconocerlos, pregúntaselo. Nunca inventes un costo. " +
    "Cuando lo crees, enséñaselo resumido y pregúntale si lo enciendes; con su sí, usa encender. Lo que cambies en uno ya encendido vale al momento: dile qué quedó.",
  input_schema: {
    type: "object",
    properties: {
      accion: { type: "string", enum: ["ver", "guardar", "encender", "apagar"] },
      id: { type: "string" }, nombre: { type: "string", description: "Cómo le llama ella: 'Pacientes de la especialidad'" },
      reconocer: { type: "string", description: "Qué dicen o por dónde llegan" },
      explica: { type: "string", description: "Qué hay que decirles: dónde se atienden, quién, cómo funciona" },
      citas: { type: "array", description: "Las citas que pueden agendar. La primera es con la que empiezan.", items: { type: "object", properties: { nombre: { type: "string" }, precio: { type: "number" }, moneda: { type: "string", enum: ["MXN", "USD"] }, minutos: { type: "number", description: "45 una valoración, si no dijo otra cosa" }, anticipo_pct: { type: "number", description: "Cuánto se paga por adelantado, en %. 100 si no dijo" }, quitar: { type: "boolean" } }, required: ["nombre"] } },
      precios: { type: "array", description: "Lo que cuestan los tratamientos para ellos", items: { type: "object", properties: { nombre: { type: "string" }, precio: { type: "number" }, moneda: { type: "string", enum: ["MXN", "USD"] }, nota: { type: "string" }, quitar: { type: "boolean" } }, required: ["nombre"] } },
      precios_de: { type: "string", enum: ["especialidad", "siempre"], description: "De qué lista salen sus precios" },
      reglas: { type: "string", description: "Límites: lugares, días, qué no se hace" }, hasta: { type: "string", description: "Hasta qué día vale, 2027-01-31. Vacío para quitar la fecha." },
    },
    required: ["accion"],
  },
};
/* los que manda cambian o se agregan; los demas se quedan */
export function junta(viejos = [], nuevos = []) {
  const l = (viejos || []).map((x) => ({ ...x }));
  for (const n of nuevos || []) {
    const { quitar, ...d } = n, i = l.findIndex((x) => limpio(x.nombre) === limpio(n.nombre));
    if (quitar) { if (i >= 0) l.splice(i, 1); } else if (i >= 0) Object.assign(l[i], d, { nombre: l[i].nombre }); else l.push(d);
  }
  return l;
}
const resumen = (g) => ({ id: g.id, nombre: g.nombre, estado: g.activo ? "encendido" : "apagado", reconocer: g.reconocer, explica: g.explica, citas: g.citas, precios: g.precios, precios_de: deEspe(g) ? "su lista de especialidad del portal" : "los de siempre", limites: g.reglas, hasta: g.hasta });
export async function correGrupos(a = {}) {
  const todos = async () => (await agenda.sbGet("grupos_v2", "order=creado_en.asc&limit=50")) || [];
  if (a.accion === "ver") { const l = await todos(); return l.length ? l.map(resumen) : "Todavía no hay ninguno."; }
  const l = await todos(), g = l.find((x) => x.id === a.id) || (a.nombre && l.find((x) => limpio(x.nombre) === limpio(a.nombre)));
  if (a.accion === "encender" || a.accion === "apagar") {
    if (!g) return "No encontré ese tipo de paciente. Usa ver para tener su id.";
    if (a.accion === "encender" && !(await comoTipo(g, 0))) return "No lo encendí: le falta el costo de la cita con la que empiezan. Pregúntaselo.";
    await agenda.sbPatch("grupos_v2", `id=eq.${g.id}`, { activo: a.accion === "encender" }); olvidaGrupos();
    return a.accion === "encender" ? `Listo: desde ahorita "${g.nombre}" se atiende con sus costos.` : `Apagado: "${g.nombre}" ya se atiende con los costos de siempre. No se borró nada.`;
  }
  if (!g && !a.nombre) return "Falta cómo se llama ese tipo de paciente.";
  const d = g ? {} : { tipo_paciente: 3 };
  for (const k of ["nombre", "reconocer", "explica", "reglas"]) if (a[k] != null) d[k] = String(a[k]).trim() || null;
  if (a.precios_de) d.tipo_paciente = a.precios_de === "especialidad" ? 3 : null;
  if (a.hasta != null) d.hasta = /^\d{4}-\d\d-\d\d$/.test(a.hasta) ? a.hasta : null;
  if (a.citas) d.citas = junta(g?.citas, a.citas.map((c) => ({ ...c })));
  if (a.precios) d.precios = junta(g?.precios, a.precios);
  if (d.citas) d.citas = d.citas.map((c) => ({ ...c, minutos: Number(c.minutos) || 45, moneda: c.moneda || "MXN" }));
  const q = g ? await agenda.sbPatch("grupos_v2", `id=eq.${g.id}`, d) : await agenda.sbPost("grupos_v2", { precios: [], ...d, citas: d.citas?.length ? d.citas : [{ nombre: "Valoración", minutos: 45 }], activo: false });
  olvidaGrupos();
  return { ...resumen({ ...g, ...d, ...q }), sigue: q?.activo ? "Ya vale desde ahorita. Dile en una línea qué quedó." : "Quedó apagado. Enséñaselo resumido y pregúntale si lo enciendes." };
}
