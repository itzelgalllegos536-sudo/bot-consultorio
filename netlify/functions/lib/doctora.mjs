// ═══════════════════════════════════════════════════════════════════
//  ISABELLA, MODO DOCTORA
//
//  Cuando el mensaje viene de un número que está en staff_v2, Isabella
//  deja de ser la asistente de los pacientes y se vuelve la del
//  consultorio: mueve la agenda, abre expedientes, agrega al plan,
//  cobra, arma claims, archiva documentos y deja notas importantes.
//
//  Todo lo que hace cae en la MISMA base del portal, así que el portal
//  se mueve solo. Y todo queda en staff_log_v2.
//
//  REGLA QUE ME DIO LA DOCTORA: solo cancelar y borrar preguntan.
//  Lo demás se hace y se avisa.
// ═══════════════════════════════════════════════════════════════════

import { loQueDebe } from "./deuda.mjs";
import { creaLiga, docsDeCita, ligaDe, mandaLiga, textos as textosConsent } from "./consentimientos.mjs";
import * as agenda from "./agenda.mjs";
import { ligaDeClip } from "./clip.mjs";
import * as vision from "./vision.mjs";
import { PROMOS, ANUNCIOS } from "./conocimiento.mjs";
import { TOOLS_EXTRA, correExtra } from "./extras.mjs";
import { TOOLS_LISTAS, correLista } from "./listas.mjs";
import { leerChat, guardarChat, listarChats, ventanaAbierta } from "./comun.mjs";
import { copiaEnSuBase } from "./espejo.mjs";
import { destinoWa } from "./telefono.mjs";
import { horariosPara } from "./horarios.mjs";
import { minutosQueAparta } from "./tipos.mjs";
import { pule } from "./estilo.mjs";
import { ponBorrador } from "./borrador.mjs";

const BORRADOR_LISTO = "NO se ha mandado. El sistema le va a enseñar el mensaje a la doctora con sus botones para que lo apruebe. " +
  "NO lo repitas ni le preguntes si lo manda. Si te pidió algo más, contéstale sólo eso en una línea; si no, contesta únicamente: -";
/* tres horas o más en un texto es una lista, no una hora que ella dio */
const muchasHoras = (t) => /\b(am|pm|a\. ?m\.|p\. ?m\.)/i.test(t) &&
  (String(t).replace(/\$ ?[\d,.]+/g, "").match(/\b\d{1,2}(:\d{2})?\b/g) || []).filter((x) => Number(x.split(":")[0]) <= 12).length >= 3;

const { sbGet, sbPost, sbPatch, sbDelete } = agenda;

/* ─────────── ¿quién me está escribiendo? ─────────── */

let _staff = null;
export async function quienEs(waId) {
  const diez = agenda.diezDigitos(waId);
  if (diez.length < 10) return null;
  if (!_staff) {
    try {
      _staff = await sbGet("staff_v2", "activo=is.true&select=*");
    } catch (e) {
      console.error("No pude leer staff_v2:", e.message);
      _staff = [];
    }
  }
  return _staff.find((s) => agenda.diezDigitos(s.telefono) === diez) || null;
}

async function bitacora(quien, accion, detalle, resultado) {
  try {
    await sbPost("staff_log_v2", {
      telefono: quien?.telefono || null,
      nombre: quien?.nombre || null,
      accion,
      detalle,
      resultado: String(resultado || "").slice(0, 500),
    });
  } catch (e) {
    /* la bitácora nunca detiene el trabajo */
  }
}

/* ─────────── utilidades ─────────── */

const hoy = () => agenda.hoyISO();

/* Guardar sin que una columna de menos tire todo.
   Si la tabla todavia no tiene una columna (porque falta correr el SQL),
   Postgres contesta "Could not find the 'X' column". En vez de tronar,
   la quitamos y volvemos a intentar: se guarda lo que si cabe y se
   reporta lo que se quedo fuera. */
/* Postgres contesta un JSON largo. Lo que sirve para arreglar es el
   "message", que nombra la columna, no el renglon completo. */
function errorCorto(e) {
  const t = String(e?.message || e || "");
  const i = t.indexOf("{");
  if (i >= 0) {
    try {
      const j = JSON.parse(t.slice(i));
      const partes = [j.code, j.message, j.hint].filter(Boolean).join(" · ");
      if (partes) return partes.slice(0, 300);
    } catch (_) {}
  }
  return t.slice(0, 300);
}

/* La tabla de notas pide una "huella" que no acepta vacio: es la firma
   del contenido, para no guardar la misma nota dos veces. Se saca del
   propio texto, asi que la misma nota siempre da la misma huella. */
function huellaDe(txt) {
  const t = String(txt || "");
  let h = 0;
  for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) % 2147483647;
  return String(h);
}

async function guardaFlexible(tabla, fila) {
  const sobras = [];
  let cuerpo = { ...fila };
  for (let i = 0; i < 8; i++) {
    try {
      const guardado = await sbPost(tabla, cuerpo);
      return { guardado, sobras };
    } catch (e) {
      const m = String(e.message || "").match(/Could not find the '([^']+)' column/);
      if (!m || !(m[1] in cuerpo)) throw e;
      sobras.push(m[1]);
      delete cuerpo[m[1]];
    }
  }
  throw new Error(`${tabla}: no se pudo guardar`);
}
const periodoDe = (iso) => String(iso || hoy()).slice(0, 7);

/** FDI → Universal, el número que usan las aseguranzas */
export function universalDe(fdi) {
  const n = parseInt(String(fdi || "").replace(/\D/g, ""), 10);
  if (!n) return "";
  const c = Math.floor(n / 10), p = n % 10;
  if (p < 1 || p > 8) return "";
  if (c === 1) return String(9 - p);
  if (c === 2) return String(8 + p);
  if (c === 3) return String(25 - p);
  if (c === 4) return String(24 + p);
  if (p > 5) return "";
  const L = "ABCDEFGHIJKLMNOPQRST";
  if (c === 5) return L[5 - p];
  if (c === 6) return L[4 + p];
  if (c === 7) return L[15 - p];
  if (c === 8) return L[14 + p];
  return "";
}

const nombreDe = (p) =>
  p ? `${p.nombre || ""} ${p.apellidos || ""}`.trim() : "";

/** Busca pacientes por nombre o teléfono. Devuelve los que empaten. */
async function buscaPacientes(texto) {
  const q = String(texto || "").trim();
  if (!q) return [];
  const digitos = q.replace(/\D/g, "");
  if (digitos.length >= 7) {
    const todos = await sbGet(
      "pacientes_v2",
      `telefono=ilike.*${digitos.slice(-7)}*&select=*&limit=20`
    ).catch(() => []);
    if (todos.length) return todos;
    // los teléfonos están capturados de mil formas ("664 611 2233", "+52 664…"),
    // así que la búsqueda de arriba se le pasa. Se comparan los últimos 10 dígitos.
    if (digitos.length >= 10) {
      const diez = agenda.diezDigitos(digitos);
      const lista = await sbGet(
        "pacientes_v2", "select=*&telefono=not.is.null&limit=2000"
      ).catch(() => []);
      const halla = lista.filter((p) => agenda.diezDigitos(p.telefono) === diez);
      if (halla.length) return halla;
    }
  }
  // por nombre: se parte en palabras para que "castillo jesus" también encuentre
  const palabras = q.split(/\s+/).filter((w) => w.length > 2);
  const vistos = new Map();
  for (const w of palabras.slice(0, 3)) {
    const r = await sbGet(
      "pacientes_v2",
      `or=(nombre.ilike.*${encodeURIComponent(w)}*,apellidos.ilike.*${encodeURIComponent(w)}*)&select=*&limit=20`
    ).catch(() => []);
    for (const p of r) vistos.set(p.id, p);
  }
  const lista = [...vistos.values()];
  if (palabras.length < 2) return lista;
  // con dos palabras, los que empatan con las dos van primero
  return lista.sort((a, b) => {
    const t = (p) => `${p.nombre || ""} ${p.apellidos || ""}`.toLowerCase();
    const n = (p) => palabras.filter((w) => t(p).includes(w.toLowerCase())).length;
    return n(b) - n(a);
  });
}

/** El resumen de un paciente que le sirve a la doctora de un vistazo */
async function resumenPaciente(pid) {
  const [pac] = await sbGet("pacientes_v2", `id=eq.${pid}`);
  if (!pac) return null;
  const [segs, planes, citas, pagos, notas, docs] = await Promise.all([
    sbGet("seguros_v2", `paciente_id=eq.${pid}&order=created_at.desc&limit=1`).catch(() => []),
    sbGet("planes_v2", `paciente_id=eq.${pid}&order=created_at.desc`).catch(() => []),
    sbGet("citas_v2", `paciente_id=eq.${pid}&fecha=gte.${hoy()}&estado=in.(pendiente,confirmada,apartada)&order=fecha&limit=4`).catch(() => []),
    sbGet("pagos_v2", `paciente_id=eq.${pid}&select=monto,moneda,tipo_cambio,fecha,plan_id,tratamiento_id,origen,concepto`).catch(() => []),
    sbGet("notas_clinicas_v2", `paciente_id=eq.${pid}&order=created_at.desc&limit=12`).catch(() => []),
    sbGet("documentos_v2", `paciente_id=eq.${pid}&order=fecha.desc&limit=6`).catch(() => []),
  ]);
  const esImportante = (n) => n.importante === true || n.tipo === "importante";
  const plan = planes.find((p) => p.estado === "activo") || planes[0] || null;
  let trats = [];
  if (plan)
    trats = await sbGet("tratamientos_v2", `plan_id=eq.${plan.id}&order=orden`).catch(() => []);
  const hechos = trats.filter((t) => t.completado);
  // igual que el portal: los pagos de ESTE plan, más los que no traen plan
  const delPlan = plan ? pagos.filter((p) => p.plan_id === plan.id || !p.plan_id) : pagos;
  const lineas = segs[0] && hechos.length
    ? await sbGet("claim_lineas_v2", `tratamiento_id=in.(${hechos.map((t) => t.id).join(",")})&select=tratamiento_id,monto_estimado`).catch(() => [])
    : [];
  const debe = loQueDebe({ plan, trats, pagos: delPlan, seg: segs[0] || null, lineas, hoy: hoy() });
  return {
    paciente_id: pac.id,
    nombre: nombreDe(pac),
    telefono: pac.telefono,
    alergias: pac.alergias || null,
    idioma: pac.idioma || "es",
    aseguranza: segs[0]
      ? {
          aseguradora: segs[0].aseguradora,
          le_queda_del_ano: segs[0].max_anual_restante,
          deducible: segs[0].deducible,
          id_miembro: segs[0].id_miembro || segs[0].poliza,
          notas: segs[0].notas_importantes || null,
        }
      : null,
    plan_id: plan ? plan.id : null,
    plan: plan ? plan.titulo : null,
    tratamientos: trats.map((t) => ({
      id: t.id,
      que: t.nombre,
      diente: t.pieza || null,
      precio: t.precio,
      hecho: !!t.completado,
      claim: t.reclamo_estado || null,
    })),
    debe,
    moneda: plan?.moneda === "USD" ? "USD" : "MXN",
    /* Lo que hay que saber de este paciente antes de atenderlo */
    notas_importantes: notas.filter(esImportante).map((n) => ({
      titulo: n.titulo || null,
      dice: n.texto,
      aplica_desde: n.desde || null,
    })),
    ultimas_notas: notas.filter((n) => !esImportante(n)).slice(0, 3).map((n) => ({
      fecha: String(n.fecha || n.created_at || "").slice(0, 10),
      dice: n.texto,
    })),
    documentos: docs.map((d) => ({
      que: d.titulo || d.nombre || d.tipo,
      fecha: d.fecha || null,
    })),
    proximas_citas: citas.map((c) => ({
      cita_id: c.id,
      cuando: `${agenda.fechaEnPalabras(c.fecha)} a las ${agenda.horaEnPalabras(c.hora)}`,
      fecha: c.fecha,
      hora: c.hora,
      tratamiento: c.tratamiento,
      estado: c.estado,
    })),
  };
}

/** Un solo paciente, o el aviso de que hay varios / ninguno */
async function unPaciente(texto) {
  const lista = await buscaPacientes(texto);
  if (!lista.length) return { error: `No encontré a nadie con "${texto}".` };
  if (lista.length > 1) {
    const t = (p) => `${p.nombre || ""} ${p.apellidos || ""}`.toLowerCase();
    const exactos = lista.filter((p) => t(p).trim() === String(texto).toLowerCase().trim());
    if (exactos.length !== 1)
      return {
        varios: lista.slice(0, 6).map((p) => ({
          paciente_id: p.id,
          nombre: nombreDe(p),
          telefono: p.telefono,
        })),
        nota: "Hay más de uno. Pregúntale a la doctora cuál es, con nombre y teléfono.",
      };
    return { paciente: exactos[0] };
  }
  return { paciente: lista[0] };
}

/** El catálogo, para encontrar el tratamiento que dijo la doctora */
let _catalogo = null;
async function catalogo() {
  if (!_catalogo)
    _catalogo = await sbGet(
      "catalogo_tratamientos",
      "activo=is.true&select=id,nombre,nombre_en,codigo_cdt,categoria,precio,precio_seguro,minutos"
    ).catch(() => []);
  return _catalogo;
}
async function delCatalogo(texto) {
  const cat = await catalogo();
  const q = String(texto || "").toLowerCase().trim();
  if (!q) return null;
  return (
    cat.find((c) => String(c.nombre || "").toLowerCase() === q) ||
    cat.find((c) => String(c.codigo_cdt || "").toLowerCase() === q) ||
    cat.find((c) => String(c.nombre || "").toLowerCase().includes(q)) ||
    cat.find((c) => q.includes(String(c.nombre || "").toLowerCase())) ||
    null
  );
}

/* ═══════════════════════════════════════════════════════════════════
   LAS HERRAMIENTAS
   ═══════════════════════════════════════════════════════════════════ */

const TOOLS_BASE = [
  /* ── la agenda ── */
  {
    name: "quien_viene",
    description:
      "Las citas de un día: quién viene, a qué hora, para qué, si confirmó, si ya llegó y si ya se cerró. Úsala para '¿quién viene hoy?', '¿cómo está el jueves?', '¿qué tengo mañana?'.",
    input_schema: {
      type: "object",
      properties: {
        fecha: { type: "string", description: "2026-12-15. Si no dice, hoy." },
      },
    },
  },
  {
    name: "opciones_de_cita",
    description:
      "Propone horarios libres de verdad: respeta el horario de ese dia, la hora a la que ya no se dan citas, los bloqueos, lo que ya hay agendado y la duracion del tratamiento. Usala SIEMPRE que la doctora pida opciones, pregunte cuando puede meter a alguien o diga que busques espacio. Nunca propongas horas de tu cabeza ni digas que un dia esta libre: sacalo de aqui.",
    input_schema: {
      type: "object",
      properties: {
        duracion_min: { type: "number", description: "Cuanto le toma ese tratamiento en minutos. Si no sabes, dejalo vacio: se usan los 120 de la doctora. Nunca pongas menos para que quepa." },
        tipo: { type: "string", description: "Si es valoración, seguimiento o limpieza, dilo aquí: la duración sale sola." },
        fecha: { type: "string", description: "Sólo si pidió un día en particular (2026-12-28)." },
        franja: { type: "string", description: "manana, tarde o cualquiera" },
        doctora: { type: "string", description: "itzel o karina. Si no dice, itzel." },
      },
    },
  },
  {
    name: "buscar_paciente",
    description:
      "Abre el expediente: su teléfono, su plan con cada tratamiento y si ya está hecho, lo que debe, su aseguranza con lo que le queda del año, sus alergias y sus próximas citas. Úsala SIEMPRE antes de agendar, cobrar o tocar el plan de alguien.",
    input_schema: {
      type: "object",
      properties: {
        quien: { type: "string", description: "Nombre o teléfono, como lo dijo la doctora" },
      },
      required: ["quien"],
    },
  },
  {
    name: "agendar",
    description:
      "Pone una cita nueva. Si es un paciente que ya existe, pasa su paciente_id (el que te dio buscar_paciente). Si es alguien nuevo, pasa nombre y teléfono.",
    input_schema: {
      type: "object",
      properties: {
        paciente_id: { type: "string" },
        nombre: { type: "string" },
        telefono: { type: "string" },
        fecha: { type: "string", description: "2026-12-15" },
        hora: { type: "string", description: "13:00, en 24 horas" },
        duracion_min: { type: "number", description: "Minutos. Si no dice, dejalo vacio: se usan los 120 de la doctora." },
        tratamiento: { type: "string" },
        doctora: { type: "string", description: "itzel o karina. Si no dice, itzel." },
      },
      required: ["fecha", "hora"],
    },
  },
  {
    name: "mover_cita",
    description:
      "Cambia una cita de día o de hora. No la cancela: la mueve. Primero consulta quien_viene o buscar_paciente para tener el cita_id.",
    input_schema: {
      type: "object",
      properties: {
        cita_id: { type: "string" },
        fecha: { type: "string" },
        hora: { type: "string" },
        motivo: { type: "string" },
      },
      required: ["cita_id"],
    },
  },
  {
    name: "cancelar_cita",
    description:
      "Cancela una cita. ANTES de usarla pregúntale a la doctora si está segura, y solo úsala cuando ya te dijo que sí.",
    input_schema: {
      type: "object",
      properties: {
        cita_id: { type: "string" },
        motivo: { type: "string" },
        confirmado: {
          type: "boolean",
          description: "true solo si la doctora ya te dijo que sí en este chat",
        },
      },
      required: ["cita_id", "confirmado"],
    },
  },
  {
    name: "estado_cita",
    description:
      "Mueve el estado de una cita: confirmada, ya llegó, ya se cerró, o no vino.",
    input_schema: {
      type: "object",
      properties: {
        cita_id: { type: "string" },
        estado: { type: "string", enum: ["confirmada", "llego", "cerrada", "no_vino"] },
      },
      required: ["cita_id", "estado"],
    },
  },
  {
    name: "reanudar",
    description:
      "Hace que Isabella vuelva a contestarle a un paciente. Se usa cuando la doctora ya atendió esa conversación y quiere que Isabella siga: 'ya le contesté a María, sigue tú'.",
    input_schema: {
      type: "object",
      properties: { telefono: { type: "string" } },
      required: ["telefono"],
    },
  },
  {
    name: "contestar_al_que_espera",
    description:
      "Le lleva a una paciente la respuesta que la doctora acaba de dar, y hace que Isabella siga con esa conversación. Se usa cuando Isabella le preguntó algo a la doctora, la paciente quedó esperando, y la doctora ya contestó. No necesita que la paciente tenga expediente: va por su número de WhatsApp. Es una sola llamada: deja el mensaje listo y el sistema se lo ENSEÑA a la doctora; sale hasta que ella diga que sí. Úsala también cuando te pida escribirle algo u ofrecerle horarios a quien ya está platicando por aquí.",
    input_schema: {
      type: "object",
      properties: {
        telefono: { type: "string", description: "El número de la paciente que está esperando, como viene en la lista de quién espera." },
        texto: { type: "string", description: "El mensaje para la paciente, redactado como le habla Isabella a las pacientes: corto, amable y con vocabulario cuidado, SIN saludar otra vez (ya venían platicando), contestando también lo último que escribió, sin reenviarle las palabras de la doctora tal cual y sin contarle que se le preguntó a nadie." },
        con_horarios: { type: "boolean", description: "true si hay que ofrecerle horarios. Le salen como botones debajo del mensaje: NO los escribas en el texto. En el texto sólo va una hora si la doctora la dio ella misma." },
        tipo: { type: "string", description: "Con con_horarios: qué cita quiere (valoración, seguimiento o limpieza)." },
        fecha: { type: "string", description: "Con con_horarios: sólo si la doctora pidió UN día (2026-12-29). Salen máximo dos horas." },
        sin_dias: { type: "array", items: { type: "string" }, description: "Con con_horarios: días que NO quiere ofrecer, como fechas (2026-12-28)." },
        franja: { type: "string", enum: ["cualquiera", "manana", "tarde"] },
        otras: { type: "boolean", description: "true si pide ofrecerle más opciones o distintas a las que ya le salieron." },
        en_ingles: { type: "boolean" },
      },
      required: ["telefono", "texto"],
    },
  },
  {
    name: "bloquear",
    description:
      "Cierra un día o unas horas para que ya no se le ofrezcan a NADIE. Úsala cuando diga 'ya no agendes el lunes', 'no des el martes', 'no a las 10', o que no va a ir. Para todo el día, deja las horas vacías. Las citas que ya están se quedan. No le escribe a ningún paciente, y tú tampoco: sólo le confirmas a ella en una línea.",
    input_schema: {
      type: "object",
      properties: {
        fecha: { type: "string" },
        hora_ini: { type: "string" },
        hora_fin: { type: "string" },
        motivo: { type: "string", description: "La razón o qué es, corto." },
        doctora: { type: "string", description: "Quién no agenda. 'las dos' si pide bloquear el horario o cierra el consultorio: nadie agenda. 'itzel' si es un compromiso o evento personal de ella (curso, viaje, no va a ir): la otra doctora sí puede usar el sillón. 'karina' si es de Karina. Si no queda claro, itzel." },
      },
      required: ["fecha"],
    },
  },
  {
    name: "desbloquear",
    description: "Vuelve a abrir un día que ella había cerrado: 'siempre sí voy el lunes', 'ya puedes dar el martes'.",
    input_schema: { type: "object", properties: { fecha: { type: "string" } }, required: ["fecha"] },
  },

  /* ── pacientes ── */
  {
    name: "alta_paciente",
    description:
      "Da de alta a un paciente nuevo. Lo mínimo es el nombre; el teléfono si lo tiene.",
    input_schema: {
      type: "object",
      properties: {
        nombre: { type: "string" },
        apellidos: { type: "string" },
        telefono: { type: "string" },
        correo: { type: "string" },
        nacimiento: { type: "string", description: "1996-11-16" },
        idioma: { type: "string", enum: ["es", "en"] },
        aseguradora: { type: "string" },
      },
      required: ["nombre"],
    },
  },

  /* ── el plan y el odontograma ── */
  {
    name: "al_plan",
    description:
      "Agrega un tratamiento al plan de un paciente, con su diente. Si no tiene plan, se le abre uno. El código de la aseguranza y el nombre en inglés salen solos del catálogo.",
    input_schema: {
      type: "object",
      properties: {
        paciente_id: { type: "string" },
        tratamiento: { type: "string", description: "Como lo dice la doctora: 'resina de tres caras'" },
        diente: { type: "string", description: "En FDI: 46" },
        caras: { type: "string", description: "OMD, oclusal, mesial…" },
        precio: { type: "number", description: "Solo si la doctora lo dijo; si no, el del catálogo" },
      },
      required: ["paciente_id", "tratamiento"],
    },
  },
  {
    name: "marcar_hecho",
    description:
      "Marca un tratamiento como terminado HOY. Eso lo mete a lo que el paciente debe y, si va por aseguranza, lo mete al claim de este mes con la fecha de hoy.",
    input_schema: {
      type: "object",
      properties: {
        tratamiento_id: { type: "string" },
        fecha: { type: "string", description: "Solo si se hizo otro día. Nunca una fecha futura." },
      },
      required: ["tratamiento_id"],
    },
  },
  {
    name: "quitar_del_plan",
    description:
      "Quita un tratamiento del plan. ANTES pregúntale a la doctora si está segura.",
    input_schema: {
      type: "object",
      properties: {
        tratamiento_id: { type: "string" },
        confirmado: { type: "boolean" },
      },
      required: ["tratamiento_id", "confirmado"],
    },
  },

  /* ── el dinero ── */
  {
    name: "registrar_pago",
    description:
      "Apunta un cobro: cuánto, de quién y cómo pagó. 'Hoy le cobré 200 pesos en efectivo a Adriana'.",
    input_schema: {
      type: "object",
      properties: {
        paciente_id: { type: "string" },
        monto: { type: "number" },
        moneda: { type: "string", enum: ["MXN", "USD"] },
        metodo: { type: "string", description: "efectivo, tarjeta, transferencia, Clip, Zelle, cheque" },
        concepto: { type: "string" },
        fecha: { type: "string", description: "Si no dice, hoy. Nunca una fecha futura." },
      },
      required: ["monto"],
    },
  },
  {
    name: "quien_debe",
    description: "Los pacientes que deben: cuánto y desde cuándo.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "corte_del_dia",
    description:
      "Cuánto entró un día, por dónde (efectivo, tarjeta, transferencia) y si cuadra con el corte de la terminal.",
    input_schema: {
      type: "object",
      properties: { fecha: { type: "string", description: "Si no dice, hoy" } },
    },
  },

  /* ── las aseguranzas ── */
  {
    name: "aseguranza",
    description:
      "Lo de la aseguranza de un paciente: cuánto le queda del año, su deducible, y lo que pondría por un tratamiento si la doctora lo pregunta.",
    input_schema: {
      type: "object",
      properties: {
        paciente_id: { type: "string" },
        tratamiento: { type: "string", description: "Si pregunta cuánto pondrían por algo en concreto" },
      },
      required: ["paciente_id"],
    },
  },
  {
    name: "claims",
    description:
      "El estado de los claims: los que se están juntando, los listos, los que llevan mucho esperando y los que no pagaron. Si le pasas un paciente, solo los de él.",
    input_schema: {
      type: "object",
      properties: {
        paciente_id: { type: "string" },
        atorados: { type: "boolean", description: "true para solo los que llevan más de 45 días" },
      },
    },
  },
  {
    name: "mover_claim",
    description:
      "Marca un claim como listo para mandar, como enviado, o apunta que ya lo pagaron.",
    input_schema: {
      type: "object",
      properties: {
        claim_id: { type: "string" },
        estado: { type: "string", enum: ["listo", "enviado", "pagado"] },
        cheque_folio: { type: "string" },
        cheque_monto: { type: "number" },
      },
      required: ["claim_id", "estado"],
    },
  },

  /* ── insumos ── */
  {
    name: "insumos",
    description:
      "Lo que hay que reponer, o apunta una compra o una entrada de material.",
    input_schema: {
      type: "object",
      properties: {
        que: { type: "string", enum: ["faltantes", "entrada"] },
        insumo: { type: "string" },
        cantidad: { type: "number" },
        costo: { type: "number" },
      },
    },
  },

  /* ── las fotos ── */
  {
    name: "guardar_radiografia",
    description:
      "Archiva en el expediente la radiografía que la doctora acaba de mandar. Necesitas saber de qué paciente es: si no lo dijo, pregúntale primero. El diente va en FDI.",
    input_schema: {
      type: "object",
      properties: {
        paciente_id: { type: "string" },
        diente: { type: "string", description: "46. Si no se sabe, déjalo vacío." },
        fecha: { type: "string", description: "El día en que se tomó. Si no dice, hoy." },
      },
      required: ["paciente_id"],
    },
  },
  {
    name: "guardar_en_expediente",
    description:
      "Archiva en el expediente del paciente la foto o el documento que la doctora acaba de mandar: un plan de pagos firmado, un consentimiento, un estudio, lo que sea que no es radiografia. Si no dijo de que paciente es, preguntale primero. Para radiografias usa guardar_radiografia.",
    input_schema: {
      type: "object",
      properties: {
        paciente_id: { type: "string" },
        titulo: { type: "string", description: "De que es. Por ejemplo: plan de pagos firmado." },
        fecha: { type: "string", description: "El dia del documento. Si no dice, hoy." },
      },
      required: ["paciente_id", "titulo"],
    },
  },
  {
    name: "nota_importante",
    description:
      "Deja una nota fija arriba del expediente, de las que cambian algo de aqui en adelante: un cambio de mensualidad, un acuerdo de pago, una alergia, algo que hay que ver antes de atenderlo. No es para el historial del dia. Si la doctora dice desde cuando aplica, ponlo en desde.",
    input_schema: {
      type: "object",
      properties: {
        paciente_id: { type: "string" },
        titulo: { type: "string", description: "De que es. Por ejemplo: cambio de mensualidad." },
        texto: { type: "string", description: "Lo que hay que saber, completo." },
        desde: { type: "string", description: "AAAA-MM-DD en que empieza a aplicar. Vacio si aplica desde ya." },
      },
      required: ["paciente_id", "texto"],
    },
  },
  {
    name: "guardar_corte_terminal",
    description:
      "Guarda el corte de la terminal que la doctora acaba de mandar y lo compara contra los cobros de ese día. Úsala solo si la lectura de la foto quedó incompleta y la doctora ya te dio los datos que faltaban.",
    input_schema: {
      type: "object",
      properties: {
        fecha: { type: "string" },
        bruto: { type: "number" },
        movimientos: { type: "number" },
        comision: { type: "number" },
        neto: { type: "number" },
        banco: { type: "string" },
      },
    },
  },

  /* ── documentos y mensajes al paciente ── */
  {
    name: "aceptar_hoy",
    description:
      "Acepta a alguien que pidió cita para hoy o fuera del horario normal. Aparta la cita, crea la liga de pago de Clip y se la manda al paciente por WhatsApp en un solo mensaje. " +
      "Úsala cuando la doctora diga que sí a una de esas peticiones. No se atiende a nadie el mismo día sin que haya pagado antes: por eso la liga va junto con la confirmación, no después.",
    input_schema: {
      type: "object",
      properties: {
        telefono: { type: "string", description: "El del paciente, como escribió" },
        nombre: { type: "string" },
        paciente_id: { type: "string", description: "Si ya existe en el expediente" },
        fecha: { type: "string", description: "2026-12-19. Si no dice, hoy" },
        hora: { type: "string", description: "17:30, en 24 horas" },
        duracion_min: { type: "number", description: "Minutos. Si no dice, dejalo vacio: se usan los 120 de la doctora." },
        tratamiento: { type: "string" },
        monto: { type: "number", description: "Lo que se le va a cobrar" },
        moneda: { type: "string", description: "MXN o USD. Si no dice, MXN" },
      },
      required: ["telefono", "hora", "monto"],
    },
  },
  {
    name: "mandar_al_paciente",
    description:
      "Le manda por WhatsApp al paciente su consentimiento, las indicaciones de antes o las de después de un tratamiento, o un recado de la doctora.",
    input_schema: {
      type: "object",
      properties: {
        paciente_id: { type: "string" },
        que: {
          type: "string",
          enum: ["consentimiento", "indicaciones_antes", "indicaciones_despues", "recado"],
        },
        texto: { type: "string", description: "Para el recado: lo que quiere decirle" },
        confirmado: { type: "boolean", description: "Solo para el consentimiento de quien lleva más de 24 h sin escribir: true cuando ella ya dijo que sí se mande" },
      },
      required: ["paciente_id", "que"],
    },
  },
  {
    /* Le faltaba a Isabella poder LEER lo que los pacientes le
       escribieron. Sin esto, cuando la doctora pedia "leeme la
       conversacion" contestaba que no tenia con que, y la mandaba a
       buscarla a Meta -donde tampoco esta-. Las conversaciones viven
       en los blobs del bot y aqui ya se pueden abrir. */
    name: "leer_conversacion",
    description:
      "Lee lo que los pacientes le escribieron a Isabella por WhatsApp. Sin `quien` devuelve la lista de las conversaciones recientes, con quien escribio, cuando y su ultimo mensaje. Con `quien` -un telefono o un nombre- devuelve esa conversacion completa, lo que dijo el paciente y lo que contesto Isabella. Usala SIEMPRE que la doctora pregunte que le escribieron, que contestaste, o te pida leer un chat: tu si puedes verlas.",
    input_schema: {
      type: "object",
      properties: {
        quien: {
          type: "string",
          description: "Telefono (con o sin 52) o parte del nombre. Vacio para la lista.",
        },
      },
      required: [],
    },
  },
];

/* ═══════════════════════════════════════════════════════════════════
   QUÉ HACE CADA UNA
   ═══════════════════════════════════════════════════════════════════ */

export async function ejecutaDoctora(nombre, args, quien, ctx) {
  const salida = await corre(nombre, args, quien, ctx || {});
  await bitacora(quien, nombre, args, typeof salida === "string" ? salida : JSON.stringify(salida));
  return typeof salida === "string" ? salida : JSON.stringify(salida);
}

const soloDigitos = (x) => String(x || "").replace(/\D/g, "");
const cuando = (ts) => {
  if (!ts) return "";
  const d = new Date(Number(ts));
  return d.toLocaleString("es-MX", { timeZone: "America/Tijuana",
    day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
};

async function corre(nombre, a, quien, ctx) {
  const { enviar, chat } = ctx;
  const puede = (q) => !quien?.puede || quien.puede.includes(q);

  try {
    /* ── leer lo que le escribieron a Isabella ── */
    if (nombre === "leer_conversacion") {
      const chats = await listarChats();
      if (!chats.length) return "Todavía no hay ninguna conversación de pacientes.";

      const busca = String(a.quien || "").trim();
      if (!busca) {
        return chats.slice(0, 12).map((c) => {
          const u = c.mensajes[c.mensajes.length - 1];
          return `${c.nombre || "+" + c.wa_id}${c.sinLeer ? " · SIN LEER" : ""}` +
                 `${c.pausado ? " · en pausa" : ""}\n` +
                 `  ${cuando(c.actualizado)} — ${u ? String(u.texto || "").slice(0, 110) : "sin mensajes"}`;
        }).join("\n\n");
      }

      const d = soloDigitos(busca);
      const suyo = chats.find((c) =>
        (d.length >= 7 && soloDigitos(c.wa_id).endsWith(d.slice(-10))) ||
        (busca.length >= 3 && String(c.nombre || "").toLowerCase().includes(busca.toLowerCase())));
      if (!suyo) return `No encontré ninguna conversación de "${busca}".`;

      const quienEs = suyo.nombre ? `${suyo.nombre} (+${suyo.wa_id})` : `+${suyo.wa_id}`;
      const hilo = suyo.mensajes.slice(-25).map((m) => {
        const de = m.de === "paciente" ? quienEs.split(" (")[0]
                 : m.de === "doctora" ? "La doctora" : "Isabella";
        let linea = `[${cuando(m.ts)}] ${de}: ${String(m.texto || "").slice(0, 400)}`;
        /* el POR QUE, no solo el que: la doctora pidio ver la logica */
        if (m.inventado) linea += `\n    (esa linea la puso el sistema: el modelo no dijo nada)`;
        if (m.pauso?.length) linea += `\n    (se pauso por: ${m.pauso.join(", ")})`;
        if (m.traza?.length)
          linea += "\n" + m.traza.map((t) => t.paso === "sin texto"
            ? `    · no dijo nada (${t.razon})`
            : t.razon ? `    · ${t.paso}: ${t.razon}`
            : `    · usó ${t.paso}(${JSON.stringify(t.con || {}).slice(0, 120)}) → ${String(t.resultado || "").slice(0, 160)}`
          ).join("\n");
        return linea;
      }).join("\n");
      return `Conversación con ${quienEs}` +
             `${suyo.pausado ? " (en pausa: Isabella no le está contestando)" : ""}\n\n` +
             (hilo || "Sin mensajes todavía.");
    }

    /* ── agenda ── */
    if (nombre === "quien_viene") {
      if (!puede("agenda")) return "No tienes permiso para la agenda.";
      const f = a.fecha || hoy();
      const citas = await sbGet(
        "citas_v2",
        `fecha=eq.${f}&estado=neq.cancelada&order=hora&limit=40`
      );
      const { reglas: rg } = await agenda.cargar();
      const hh = agenda.horarioDe(f, rg);
      let cerrado = null;
      if (f < hoy()) cerrado = "Ese día ya pasó.";
      else if (!hh) cerrado = "Ese día no se trabaja.";
      else if (f === hoy() && agenda.minutosDeAhora() >= hh.cierra)
        cerrado = "El consultorio de hoy ya cerró; para citas, el día más cercano es otro.";
      if (!citas.length)
        return JSON.stringify({
          fecha: f, citas: [],
          nota: cerrado
            ? `No hay nada agendado. ${cerrado} No digas que está libre: para dar horarios usa opciones_de_cita.`
            : "Ese día no hay nada agendado. Para dar horarios usa opciones_de_cita, no lo supongas.",
        });
      return {
        fecha: f,
        dia: agenda.fechaEnPalabras(f),
        citas: citas.map((c) => ({
          cita_id: c.id,
          paciente_id: c.paciente_id,
          hora: agenda.horaEnPalabras(c.hora),
          quien: c.nombre,
          que: c.tratamiento,
          doctora: c.doctora,
          estado: c.estado,
          llego: !!c.llego_en,
          cerrada: !!c.cerrada_en,
        })),
      };
    }

    if (nombre === "opciones_de_cita") {
      if (!puede("agenda")) return "No tienes permiso para la agenda.";
      const { reglas } = await agenda.cargar();
      /* a ella si se le enseña el dia completo: es su agenda */
      if (a.fecha) {
        const { opciones: todas } = await agenda.candidatos({ doctora: a.doctora || "itzel",
          duracion: Number(a.duracion_min) || (a.tipo ? (await horariosPara({ tipo: a.tipo })).duracion : await duracionDe(null)) });
        const l = todas.filter((o) => o.fecha === a.fecha).sort((x, y) => x.hora.localeCompare(y.hora));
        return { libres_ese_dia: l.map((o) => agenda.horaEnPalabras(o.hora)), nota: "Esto es SOLO para la doctora. Nunca se le pasa a un paciente." };
      }
      /* la misma cuenta que usa Isabella con los pacientes */
      const { opciones } = await horariosPara({
        tipo: a.tipo || "",
        duracion: Number(a.duracion_min) || (a.tipo ? null : await duracionDe(null)),
        franja: ["manana", "tarde"].includes(a.franja) ? a.franja : "cualquiera",
        doctora: a.doctora || "itzel",
      });
      const h = agenda.horarioDe(hoy(), reglas);
      const horario = h
        ? `${agenda.horaEnPalabras(h.ini)} a ${agenda.horaEnPalabras(h.fin)}`
        : "hoy no se trabaja";
      if (!opciones.length)
        return JSON.stringify({ opciones: [], horario_de_hoy: horario, nota: "No quedo ningun hueco libre en la ventana que maneja la agenda." });
      return {
        horario_de_hoy: horario,
        opciones: opciones.map((o) => ({ fecha: o.fecha, hora: o.hora, cuando: o.cuando })),
      };
    }

    if (nombre === "buscar_paciente") {
      const r = await unPaciente(a.quien);
      if (r.error || r.varios) return r;
      return await resumenPaciente(r.paciente.id);
    }

    if (nombre === "agendar") {
      if (!puede("agenda")) return "No tienes permiso para la agenda.";
      if (a.fecha < hoy())
        return "Esa fecha ya pasó. Pregúntale a la doctora qué día quiere.";
      const dur = await duracionDe(a.duracion_min);
      const libre = await agenda.sigueLibre({
        fecha: a.fecha, hora: a.hora, duracion: dur,
        doctora: a.doctora || "itzel",
      });
      let nota = null;
      if (!libre) {
        // la doctora manda: si quiere encimar, se encima, pero se le dice
        nota = "Ojo: ese horario choca con algo que ya había. La cita quedó de todos modos.";
      }
      let pac = null;
      if (a.paciente_id) [pac] = await sbGet("pacientes_v2", `id=eq.${a.paciente_id}`);
      const cita = await sbPost("citas_v2", {
        paciente_id: a.paciente_id || null,
        nombre: a.nombre || nombreDe(pac) || "Sin nombre",
        telefono: a.telefono || pac?.telefono || null,
        fecha: a.fecha, hora: a.hora,
        duracion_min: dur,
        tratamiento: a.tratamiento || "Por definir",
        estado: "confirmada",
        doctora: a.doctora || "itzel",
        creada_por: "whatsapp-doctora",
        notas: `Agendada por ${quien?.nombre || "la doctora"} por WhatsApp`,
      });
      return {
        hecho: true, cita_id: cita.id,
        cuando: `${agenda.fechaEnPalabras(a.fecha)} a las ${agenda.horaEnPalabras(a.hora)}`,
        quien: cita.nombre, nota,
      };
    }

    if (nombre === "mover_cita") {
      if (!puede("agenda")) return "No tienes permiso para la agenda.";
      const vieja = await agenda.citaPorId(a.cita_id);
      if (!vieja) return "No encontré esa cita.";
      if (a.fecha && a.fecha < hoy()) return "Esa fecha ya pasó.";
      const cita = await sbPatch("citas_v2", `id=eq.${a.cita_id}`, {
        fecha: a.fecha || vieja.fecha,
        hora: a.hora || vieja.hora,
        estado: "confirmada",
        /* cambio de dia: los recordatorios vuelven a contar */
        recordatorio_48_en: null, recordatorio_24_en: null, aviso_sin_confirmar_en: null,
        notas: [vieja.notas, a.motivo].filter(Boolean).join(" · ") || null,
      });
      return {
        hecho: true,
        antes: `${agenda.fechaEnPalabras(vieja.fecha)} a las ${agenda.horaEnPalabras(vieja.hora)}`,
        ahora: `${agenda.fechaEnPalabras(cita.fecha)} a las ${agenda.horaEnPalabras(cita.hora)}`,
        quien: cita.nombre,
        avisarle: "Pregúntale a la doctora si quiere que le avise al paciente.",
      };
    }

    if (nombre === "cancelar_cita") {
      if (!puede("agenda")) return "No tienes permiso para la agenda.";
      if (!a.confirmado)
        return "Antes de cancelar, pregúntale a la doctora si está segura. Dile qué cita es y espera su respuesta.";
      const vieja = await agenda.citaPorId(a.cita_id);
      if (!vieja) return "No encontré esa cita.";
      await agenda.cancelar(a.cita_id, a.motivo || "cancelada por la doctora por WhatsApp");
      return {
        hecho: true,
        quien: vieja.nombre,
        era: `${agenda.fechaEnPalabras(vieja.fecha)} a las ${agenda.horaEnPalabras(vieja.hora)}`,
      };
    }

    if (nombre === "reanudar") {
      const diez = agenda.diezDigitos(a.telefono || "");
      if (diez.length < 10) return "Ese teléfono se ve incompleto.";
      const { despausa, sigueCon } = await import("./retoma.mjs");
      const chat = await despausa(a.telefono);
      if (!chat) return "No encuentro una conversación con ese número.";
      const contesto = await sigueCon(chat).catch((e) => { console.error("Retomar:", e.message); return false; });
      return { hecho: true, de_quien: chat.nombre || chat.wa_id,
        nota: contesto ? "Ya le contesté lo que tenía pendiente." : "Ya no está en pausa; no tenía nada pendiente de contestar." };
    }

    if (nombre === "contestar_al_que_espera") {
      const diez = soloDigitos(a.telefono || "");
      const cuerpo = await pule(String(a.texto || "").trim());
      if (!cuerpo) return "¿Qué le digo? Pregúntaselo.";
      if (diez.length < 10) return "Ese teléfono se ve incompleto.";
      /* el chat se guarda con el wa_id de Mexico, que varia */
      for (const posible of ["521" + diez.slice(-10), "52" + diez.slice(-10), "1" + diez.slice(-10), diez]) {
        const chat = await leerChat(posible);
        if (!chat || !Array.isArray(chat.mensajes) || !chat.mensajes.length) continue;
        if (!ventanaAbierta(chat))
          return "No se le puede escribir: hace más de 24 horas que no escribe y para eso hace falta una plantilla aprobada.";
        if (muchasHoras(cuerpo))
          return "NO: nunca se le escriben varias horas a un paciente, se nota que la agenda está libre. Vuelve a llamarla con con_horarios y sin horas en el texto.";
        let opciones = [], duracion = null, pide = null;
        if (a.con_horarios) {
          pide = { tipo: a.tipo || "primera vez", fecha: a.fecha || null, sinDias: a.sin_dias || [], franja: a.franja || "cualquiera", en: Boolean(a.en_ingles) };
          const h = await horariosPara({ ...pide, chat, mas: Boolean(a.otras) });
          opciones = h.opciones; duracion = h.duracion;
          if (h.sinDia) return "Ese día no hay espacio para ofrecerle (está cerrado o ya tiene sus pacientes). Díselo a la doctora en una línea y pregúntale qué otro día.";
          if (!opciones.length) return "No quedó ningún horario con eso. Díselo a la doctora y pregúntale qué día le ofreces.";
        }
        ponBorrador(ctx.chat, { wa: posible, nombre: chat.paciente?.nombre || chat.nombre, texto: cuerpo, opciones, duracion, pide, sigue: true });
        return BORRADOR_LISTO;
      }
      return "No encuentro una conversación con ese número.";
    }

    if (nombre === "estado_cita") {
      if (!puede("agenda")) return "No tienes permiso para la agenda.";
      const ahora = new Date().toISOString();
      const campos = {
        confirmada: { estado: "confirmada", confirmada_en: ahora, confirmada_por: "doctora" },
        llego: { llego_en: ahora },
        cerrada: { cerrada_en: ahora, estado: "completada" },
        no_vino: { estado: "no_asistio" },
      }[a.estado];
      if (!campos) return "Ese estado no existe.";
      const c = await sbPatch("citas_v2", `id=eq.${a.cita_id}`, campos);
      if (a.estado === "cerrada" && c.paciente_id)
        await sbPatch("pacientes_v2", `id=eq.${c.paciente_id}`, { ultima_visita: hoy() }).catch(() => {});
      return { hecho: true, quien: c.nombre, estado: a.estado };
    }

    if (nombre === "bloquear") {
      if (!puede("agenda")) return "No tienes permiso para la agenda.";
      const todoElDia = !a.hora_ini && !a.hora_fin;
      const b = await sbPost("agenda_bloqueos_v2", {
        fecha: a.fecha,
        hora_ini: a.hora_ini || null,
        hora_fin: a.hora_fin || null,
        todo_el_dia: todoElDia,
        motivo: a.motivo || "Bloqueado por la doctora",
        doctora: /dos|ambas/i.test(a.doctora || "") ? null : /karina/i.test(a.doctora || "") ? "karina" : "itzel",
        duro: true,
      });
      agenda.olvidaReglas();
      const quedan = await sbGet("citas_v2", `fecha=eq.${a.fecha}&estado=in.(pendiente,confirmada,apartada)&select=nombre,hora&order=hora`).catch(() => []);
      return {
        hecho: true, bloqueo_id: b.id,
        citas_que_siguen_ese_dia: quedan.map((c) => `${c.nombre} ${agenda.horaEnPalabras(c.hora)}`),
        cuando: todoElDia
          ? `todo el ${agenda.fechaEnPalabras(a.fecha)}`
          : `el ${agenda.fechaEnPalabras(a.fecha)} de ${agenda.horaEnPalabras(a.hora_ini)} a ${agenda.horaEnPalabras(a.hora_fin)}`,
      };
    }

    if (nombre === "desbloquear") {
      if (!puede("agenda")) return "No tienes permiso para la agenda.";
      const hay = await sbGet("agenda_bloqueos_v2", `fecha=eq.${a.fecha}&select=id,motivo,doctora`);
      const suyos = hay.filter((b) => b.doctora !== "karina");
      if (!suyos.length) return "Ese día no estaba cerrado.";
      for (const b of suyos) await sbDelete("agenda_bloqueos_v2", `id=eq.${b.id}`);
      agenda.olvidaReglas();
      return { hecho: true, abierto: agenda.fechaEnPalabras(a.fecha), quite: suyos.map((b) => b.motivo) };
    }

    /* ── pacientes ── */
    if (nombre === "alta_paciente") {
      if (!puede("pacientes")) return "No tienes permiso para dar de alta.";
      const ya = a.telefono ? await buscaPacientes(a.telefono) : [];
      if (ya.length)
        return {
          ya_existia: true,
          paciente_id: ya[0].id,
          nombre: nombreDe(ya[0]),
          nota: "Ese teléfono ya está en un expediente. No abrí otro.",
        };
      const p = await sbPost("pacientes_v2", {
        nombre: a.nombre,
        apellidos: a.apellidos || null,
        telefono: a.telefono || null,
        email: a.correo || null,
        fecha_nacimiento: a.nacimiento || null,
        idioma: a.idioma || "es",
        tiene_seguro: !!a.aseguradora,
        creado_por: "whatsapp-doctora",
      });
      if (a.aseguradora)
        await sbPost("seguros_v2", { paciente_id: p.id, aseguradora: a.aseguradora }).catch(() => {});
      return { hecho: true, paciente_id: p.id, nombre: nombreDe(p) };
    }

    /* ── el plan ── */
    if (nombre === "al_plan") {
      if (!puede("plan")) return "No tienes permiso para el plan.";
      const cat = await delCatalogo(a.tratamiento);
      let [plan] = await sbGet(
        "planes_v2",
        `paciente_id=eq.${a.paciente_id}&estado=eq.activo&order=created_at.desc&limit=1`
      ).catch(() => []);
      const [seg] = await sbGet(
        "seguros_v2", `paciente_id=eq.${a.paciente_id}&limit=1`
      ).catch(() => []);
      if (!plan) {
        plan = await sbPost("planes_v2", {
          paciente_id: a.paciente_id,
          titulo: "Plan de tratamiento",
          estado: "activo",
          es_seguro: !!seg,
          moneda: "MXN",
          fecha_inicio: hoy(),
        });
      }
      const precio =
        Number(a.precio) ||
        (plan.es_seguro && cat?.precio_seguro ? Number(cat.precio_seguro) : Number(cat?.precio)) ||
        null;
      const t = await sbPost("tratamientos_v2", {
        plan_id: plan.id,
        catalogo_id: cat?.id || null,
        codigo_cdt: cat?.codigo_cdt || null,
        nombre: cat?.nombre || a.tratamiento,
        categoria: cat?.categoria || null,
        pieza: a.diente || null,
        pieza_universal: universalDe(a.diente) || null,
        superficies: a.caras || null,
        precio,
        completado: false,
      });
      return {
        hecho: true,
        tratamiento_id: t.id,
        que: t.nombre,
        diente: a.diente || null,
        precio,
        codigo: cat?.codigo_cdt || null,
        sin_codigo: cat ? !cat.codigo_cdt : true,
        nota: !cat
          ? "Ese tratamiento no está en el catálogo: lo puse con el nombre tal cual y sin precio. Dile a la doctora."
          : !cat.codigo_cdt
          ? "Ese tratamiento todavía no tiene código CDT en el catálogo. Dile a la doctora, porque sin código el claim sale incompleto."
          : null,
      };
    }

    if (nombre === "marcar_hecho") {
      if (!puede("plan")) return "No tienes permiso para el plan.";
      const f = a.fecha || hoy();
      if (f > hoy())
        return "No puedo poner una fecha futura en un tratamiento. Si ya se hizo, es de hoy o de antes.";
      const [t] = await sbGet("tratamientos_v2", `id=eq.${a.tratamiento_id}`);
      if (!t) return "No encontré ese tratamiento.";
      await sbPatch("tratamientos_v2", `id=eq.${a.tratamiento_id}`, {
        completado: true, fecha_terminado: f, fecha_completado: f,
      });
      const [plan] = await sbGet("planes_v2", `id=eq.${t.plan_id}`).catch(() => []);
      if (plan?.paciente_id)
        await sbPatch("pacientes_v2", `id=eq.${plan.paciente_id}`, { ultima_visita: f }).catch(() => {});
      const claim = await alClaim(t, plan, f);
      return {
        hecho: true, que: t.nombre, diente: t.pieza || null, fecha: f,
        entro_al_claim: !!claim,
        claim: claim ? { claim_id: claim.claim_id, periodo: claim.periodo, aseguradora: claim.aseguradora } : null,
      };
    }

    if (nombre === "quitar_del_plan") {
      if (!puede("plan")) return "No tienes permiso para el plan.";
      if (!a.confirmado)
        return "Antes de quitarlo, pregúntale a la doctora si está segura. Dile cuál es y espera su respuesta.";
      const [t] = await sbGet("tratamientos_v2", `id=eq.${a.tratamiento_id}`);
      if (!t) return "No encontré ese tratamiento.";
      if (t.claim_id && t.reclamo_estado && t.reclamo_estado !== "no_pagado")
        return "Ese tratamiento ya va en un claim enviado. No lo quito: avísale a la doctora que primero hay que sacarlo del claim desde el portal.";
      await sbDelete("claim_lineas_v2", `tratamiento_id=eq.${a.tratamiento_id}`).catch(() => {});
      await sbDelete("tratamientos_v2", `id=eq.${a.tratamiento_id}`);
      return { hecho: true, que: t.nombre };
    }

    /* ── el dinero ── */
    if (nombre === "registrar_pago") {
      if (!puede("dinero")) return "No tienes permiso para el dinero.";
      const f = a.fecha || hoy();
      if (f > hoy()) return "No puedo apuntar un cobro con fecha futura.";
      let plan = null;
      if (a.paciente_id)
        [plan] = await sbGet(
          "planes_v2", `paciente_id=eq.${a.paciente_id}&estado=eq.activo&limit=1`
        ).catch(() => []);
      const p = await sbPost("pagos_v2", {
        paciente_id: a.paciente_id || null,
        plan_id: plan?.id || null,
        monto: Number(a.monto),
        moneda: a.moneda || "MXN",
        metodo: a.metodo || "efectivo",
        concepto: a.concepto || null,
        fecha: f,
        origen: "paciente",
        registrado_por: "whatsapp-doctora",
      });
      let debe = null;
      if (a.paciente_id) {
        const r = await resumenPaciente(a.paciente_id);
        debe = r?.debe ?? null;
      }
      return { hecho: true, pago_id: p.id, monto: p.monto, moneda: p.moneda, metodo: p.metodo, le_queda_debiendo: debe };
    }

    if (nombre === "quien_debe") {
      if (!puede("dinero")) return "No tienes permiso para el dinero.";
      const [planes, pacs] = await Promise.all([
        sbGet("planes_v2", "select=id,paciente_id,titulo,moneda,tipo_cambio,es_seguro,desc_global&limit=2000").catch(() => []),
        sbGet("pacientes_v2", "select=id,nombre,apellidos&limit=1000").catch(() => []),
      ]);
      const nom = {}; pacs.forEach((p) => (nom[p.id] = nombreDe(p)));
      const [trats, pagos, segs, lineas] = await Promise.all([
        sbGet("tratamientos_v2", "completado=is.true&select=id,plan_id,completado,precio,precio_seguro,descuento_pct,seguro_pagado,reclamo_estado,reclamo_quien_paga,fecha_terminado&order=fecha_terminado.desc&limit=5000").catch(() => []),
        sbGet("pagos_v2", "select=plan_id,paciente_id,tratamiento_id,monto,moneda,tipo_cambio,origen,concepto&order=fecha.desc&limit=5000").catch(() => []),
        sbGet("seguros_v2", "select=paciente_id,quien_paga,credito_vence&order=created_at.desc&limit=2000").catch(() => []),
        sbGet("claim_lineas_v2", "select=tratamiento_id,monto_estimado&limit=5000").catch(() => []),
      ]);
      const segDe = {}; segs.forEach((s) => { segDe[s.paciente_id] = segDe[s.paciente_id] || s; });
      const cuantosPlanes = {}; planes.forEach((p) => { cuantosPlanes[p.paciente_id] = (cuantosPlanes[p.paciente_id] || 0) + 1; });
      const porPac = {};
      for (const pl of planes) {
        const h = trats.filter((t) => t.plan_id === pl.id);
        // mismos pagos que cuenta el portal: los de este plan y los sueltos
        const g = pagos.filter((x) => x.plan_id === pl.id ||
          (!x.plan_id && x.paciente_id === pl.paciente_id && cuantosPlanes[pl.paciente_id] === 1));
        const usd = pl.moneda === "USD";
        const d = loQueDebe({ plan: pl, trats: h, pagos: g, seg: segDe[pl.paciente_id] || null, lineas, hoy: hoy() });
        if (d > 0) {
          const ult = h.map((t) => t.fecha_terminado).filter(Boolean).sort().slice(-1)[0];
          const x = porPac[pl.paciente_id], pesos = Math.round((x?.en_pesos || 0) + (usd ? d * (Number(pl.tipo_cambio) || 18) : d));
          const igual = !x || x.moneda === (usd ? "USD" : "MXN");   // con planes en dos monedas se dice en pesos
          porPac[pl.paciente_id] = {
            paciente_id: pl.paciente_id,
            nombre: nom[pl.paciente_id] || "—",
            debe: igual ? Math.round((x?.debe || 0) + d) : pesos,
            moneda: igual && usd ? "USD" : "MXN",
            en_pesos: pesos,
            desde: ult || null,
          };
        }
      }
      const lista = Object.values(porPac).sort((x, y) => y.en_pesos - x.en_pesos).slice(0, 15);
      return { cuantos: lista.length, total_en_pesos: lista.reduce((s, x) => s + x.en_pesos, 0), pacientes: lista };
    }

    if (nombre === "corte_del_dia") {
      if (!puede("dinero")) return "No tienes permiso para el dinero.";
      const f = a.fecha || hoy();
      const [pagos, cortes] = await Promise.all([
        sbGet("pagos_v2", `fecha=eq.${f}&select=monto,moneda,tipo_cambio,metodo,concepto`).catch(() => []),
        sbGet("cortes_terminal_v2", `fecha=eq.${f}`).catch(() => []),
      ]);
      const mxn = (p) =>
        p.moneda === "USD" ? (Number(p.monto) || 0) * (Number(p.tipo_cambio) || 18) : Number(p.monto) || 0;
      const porMetodo = {};
      for (const p of pagos) {
        const k = p.metodo || "sin especificar";
        porMetodo[k] = (porMetodo[k] || 0) + mxn(p);
      }
      const total = pagos.reduce((s, p) => s + mxn(p), 0);
      const conTarjeta = pagos.filter((p) => /tarjeta|terminal|bbva/i.test(p.metodo || ""))
        .reduce((s, p) => s + mxn(p), 0);
      return {
        fecha: f, dia: agenda.fechaEnPalabras(f),
        total: Math.round(total), cobros: pagos.length,
        por_metodo: Object.fromEntries(Object.entries(porMetodo).map(([k, v]) => [k, Math.round(v)])),
        corte_terminal: cortes[0]
          ? {
              bruto: cortes[0].bruto, movimientos: cortes[0].movimientos,
              registrado_con_tarjeta: Math.round(conTarjeta),
              diferencia: Math.round((Number(cortes[0].bruto) || 0) - conTarjeta),
            }
          : null,
      };
    }

    /* ── aseguranzas ── */
    if (nombre === "aseguranza") {
      if (!puede("seguros")) return "No tienes permiso para las aseguranzas.";
      const [seg] = await sbGet(
        "seguros_v2", `paciente_id=eq.${a.paciente_id}&order=created_at.desc&limit=1`
      ).catch(() => []);
      if (!seg) return "Ese paciente no tiene aseguranza capturada.";
      const reglas = seg.aseguradora
        ? await sbGet(
            "reglas_aseguradora_v2",
            `aseguradora=ilike.${encodeURIComponent(seg.aseguradora)}&activa=is.true`
          ).catch(() => [])
        : [];
      const base = {
        aseguradora: seg.aseguradora,
        le_queda_del_ano: seg.max_anual_restante,
        maximo_anual: seg.max_anual,
        deducible_por_cubrir: Math.max(0, (Number(seg.deducible) || 0) - (Number(seg.deducible_usado) || 0)),
        cubre: {
          preventivo: seg.pct_preventivo, basico: seg.pct_basico,
          mayor: seg.pct_mayor, ortodoncia: seg.pct_ortodoncia,
        },
        reglas: reglas.map((r) => r.regla),
        notas: seg.notas_importantes || null,
      };
      if (!a.tratamiento) return base;
      const cat = await delCatalogo(a.tratamiento);
      if (!cat) return { ...base, nota: `No encontré "${a.tratamiento}" en el catálogo.` };
      const grupo = grupoDe(cat);
      const pct = Number({ preventivo: seg.pct_preventivo, basico: seg.pct_basico,
                           mayor: seg.pct_mayor, ortodoncia: seg.pct_ortodoncia }[grupo]) || 0;
      if (!pct)
        return { ...base, nota: `Su póliza no tiene capturado el porcentaje de lo ${grupo}. No puedo decir cuánto pondría.` };
      return {
        ...base,
        para: cat.nombre, codigo: cat.codigo_cdt, grupo,
        cubre_este: pct + "%",
        nota: "Es un estimado con lo que está capturado de su póliza. No se lo prometas al paciente.",
      };
    }

    if (nombre === "claims") {
      if (!puede("seguros")) return "No tienes permiso para las aseguranzas.";
      const q = a.paciente_id ? `paciente_id=eq.${a.paciente_id}&` : "";
      const cs = await sbGet("claims_tablero_v2", `${q}order=periodo.desc&limit=100`).catch(() => []);
      const filtra = a.atorados ? cs.filter((c) => (c.dias_esperando || 0) > 45) : cs;
      const noPag = await sbGet(
        "claims_por_cobrar_v2", "estado_linea=eq.no_pagado&limit=40"
      ).catch(() => []);
      return {
        juntandose: cs.filter((c) => c.estado === "borrador").length,
        listos: cs.filter((c) => c.estado === "listo").length,
        esperando: cs.filter((c) => c.estado === "enviado").length,
        atorados: cs.filter((c) => (c.dias_esperando || 0) > 45).length,
        claims: filtra.slice(0, 15).map((c) => ({
          claim_id: c.id, paciente: c.paciente, aseguradora: c.aseguradora,
          periodo: c.periodo, estado: c.estado, monto: c.total_cobrado,
          dias_esperando: c.dias_esperando, renglones: c.lineas,
        })),
        no_pagaron: noPag.slice(0, 10).map((l) => ({
          paciente: l.paciente, que: l.descripcion, codigo: l.codigo_cdt,
          monto: l.monto_cobrado, motivo: l.motivo,
          le_toca_a: l.quien_paga === "consultorio" ? "corregir y reenviar" : "el paciente",
        })),
      };
    }

    if (nombre === "mover_claim") {
      if (!puede("seguros")) return "No tienes permiso para las aseguranzas.";
      const ahora = new Date().toISOString();
      const campos =
        a.estado === "listo" ? { estado: "listo" }
        : a.estado === "enviado" ? { estado: "enviado", enviado_at: ahora, enviado_a: "Med-Bill" }
        : { estado: "pagado", pagado_at: ahora,
            cheque_folio: a.cheque_folio || null, cheque_monto: a.cheque_monto || null };
      const c = await sbPatch("claims_v2", `id=eq.${a.claim_id}`, campos);
      if (a.estado === "enviado")
        await sbPatch("claim_lineas_v2", `claim_id=eq.${a.claim_id}&estado=eq.en_claim`,
          { estado: "enviado" }).catch(() => {});
      if (a.estado === "pagado")
        return {
          hecho: true, estado: a.estado,
          nota: "Lo marqué pagado completo. Si no pagaron algún renglón, eso se captura en el portal con su motivo.",
        };
      return { hecho: true, estado: c.estado };
    }

    /* ── insumos ── */
    if (nombre === "insumos") {
      if (!puede("insumos")) return "No tienes permiso para los insumos.";
      if (a.que === "entrada") {
        if (!a.insumo) return "¿Qué insumo entró?";
        const e = await sbPost("insumos_movimientos_v2", {
          insumo: a.insumo, cantidad: Number(a.cantidad) || 1,
          costo: Number(a.costo) || null, tipo: "entrada", fecha: hoy(),
          registrado_por: "whatsapp-doctora",
        }).catch(() => null);
        if (!e) return "Todavía no tienes el módulo de insumos en la base. Avísale a la doctora.";
        return { hecho: true, insumo: a.insumo, cantidad: e.cantidad };
      }
      const faltan = await sbGet("insumos_v2", "order=existencia&limit=40").catch(() => null);
      if (!faltan) return "Todavía no tienes el módulo de insumos en la base.";
      const bajos = faltan.filter((i) => Number(i.existencia) <= Number(i.minimo || 0));
      return {
        hay_que_reponer: bajos.length,
        insumos: bajos.slice(0, 15).map((i) => ({
          insumo: i.nombre, quedan: i.existencia, minimo: i.minimo,
        })),
      };
    }

    /* ── las fotos ── */
    if (nombre === "guardar_radiografia") {
      if (!puede("documentos")) return "No tienes permiso para los documentos.";
      const foto = chat?.ultimaFoto;
      if (!foto) return "No tengo una foto reciente. Pídele que la vuelva a mandar.";
      if (foto.lectura?.tipo !== "radiografia")
        return "La última foto no es una radiografía. Pídele que la vuelva a mandar.";
      return await vision.guardaRadiografia(foto.lectura, foto.url, {
        paciente_id: a.paciente_id, diente: a.diente, fecha: a.fecha,
      });
    }

    if (nombre === "guardar_en_expediente") {
      if (!puede("documentos")) return "No tienes permiso para los documentos.";
      const foto = chat?.ultimaFoto;
      if (!foto) return "No tengo una foto reciente. Pidele que la vuelva a mandar.";
      if (!foto.url)
        return {
          guardado: false,
          error_tecnico:
            "no se pudo subir la foto al almacenamiento: " +
            (foto.error || vision.porQueNoSubio() || "sin motivo"),
          que_decir: "Pasale a la doctora el error_tecnico TAL CUAL para que lo pueda mandar a arreglar.",
        };
      const [pac] = await sbGet("pacientes_v2", `id=eq.${a.paciente_id}`);
      if (!pac) return "No encontre a ese paciente.";
      const f = a.fecha || hoy();
      let res;
      try {
        res = await guardaFlexible("documentos_v2", {
          paciente_id: a.paciente_id,
          titulo: a.titulo,
          url: foto.url,
          fecha: f,
          origen: "whatsapp",
        });
      } catch (e) {
        return {
          guardado: false,
          error_tecnico: errorCorto(e),
          que_decir: "No se guardó. Pásale a la doctora el error_tecnico TAL CUAL, completo, entre comillas, para que lo pueda mandar a arreglar.",
        };
      }
      return {
        guardado: true,
        documento_id: res.guardado?.id || null,
        paciente: `${pac.nombre || ""} ${pac.apellidos || ""}`.trim(),
        que_decir: `Quedo en el expediente como "${a.titulo}".`,
      };
    }

    if (nombre === "nota_importante") {
      if (!puede("documentos")) return "No tienes permiso para el expediente.";
      const [pac] = await sbGet("pacientes_v2", `id=eq.${a.paciente_id}`);
      if (!pac) return "No encontre a ese paciente.";
      const encabezado = a.titulo ? `${a.titulo}: ` : "";
      const vigencia = a.desde ? ` (aplica desde el ${a.desde})` : "";
      let sobras = [];
      try {
      ({ sobras } = await guardaFlexible("notas_clinicas_v2", {
        paciente_id: a.paciente_id,
        /* La tabla no tiene columna de fecha, y "tipo" trae su propio
           valor por omision. La importancia va en su bandera. */
        importante: true,
        huella: huellaDe(`${a.paciente_id}|${a.titulo || ""}|${a.texto}`),
        titulo: a.titulo || null,
        desde: a.desde || null,
        /* Si la tabla todavia no tiene titulo ni desde, el texto los
           lleva adentro para que no se pierda el dato. */
        texto: `${encabezado}${a.texto}${vigencia}`,
      }));
      } catch (e) {
        /* Que el error salga tal cual: sin verlo no se puede arreglar */
        return {
          guardado: false,
          error_tecnico: errorCorto(e),
          que_decir: "No se guardó. Pásale a la doctora el error_tecnico TAL CUAL, completo, entre comillas, para que lo pueda mandar a arreglar.",
        };
      }
      return {
        guardado: true,
        paciente: `${pac.nombre || ""} ${pac.apellidos || ""}`.trim(),
        incompleto: sobras.length ? sobras : undefined,
        que_decir: a.desde
          ? `Quedo fija arriba de su expediente, marcada desde el ${a.desde}.`
          : "Quedo fija arriba de su expediente.",
      };
    }

    if (nombre === "guardar_corte_terminal") {
      if (!puede("dinero")) return "No tienes permiso para el dinero.";
      const foto = chat?.ultimaFoto;
      const lectura = {
        ...(foto?.lectura?.tipo === "corte_terminal" ? foto.lectura : {}),
        ...(a.fecha != null ? { fecha: a.fecha } : {}),
        ...(a.bruto != null ? { bruto: a.bruto } : {}),
        ...(a.movimientos != null ? { movimientos: a.movimientos } : {}),
        ...(a.comision != null ? { comision: a.comision } : {}),
        ...(a.neto != null ? { neto: a.neto } : {}),
        ...(a.banco ? { banco: a.banco } : {}),
        seguro: true,
      };
      if (!lectura.bruto) return "Falta el total del corte. Pregúnteselo.";
      return await vision.guardaCorte(lectura, foto?.url || null);
    }

    /* ── mandarle algo al paciente ── */
    if (nombre === "aceptar_hoy") {
      if (!puede("agenda")) return "No tienes permiso para agendar.";
      const monto = Number(a.monto) || 0;
      if (monto <= 0) return "¿De cuánto le cobro? Pregúntaselo a la doctora.";

      const diez = agenda.diezDigitos(a.telefono || "");
      if (diez.length < 10) return "Ese teléfono se ve incompleto.";
      const fecha = a.fecha || agenda.hoyISO();
      const hora = String(a.hora || "").slice(0, 5);
      const duracion = await duracionDe(a.duracion_min);
      const moneda = (a.moneda || "MXN").toUpperCase();
      const tratamiento = a.tratamiento || "Por definir";

      /* La cita se aparta primero, para que la liga pueda llevarla
         adentro: así, cuando Clip avise del pago, el webhook sabe de
         quién fue y la marca pagada sola. */
      let cita;
      try {
        cita = await sbPost("citas_v2", {
          nombre: a.nombre || null,
          telefono: a.telefono,
          paciente_id: a.paciente_id || null,
          fecha, hora,
          duracion_min: duracion,
          tratamiento,
          estado: "pendiente",
          doctora: quien?.doctora || "itzel",
          creada_por: "whatsapp-doctora",
          pago_requerido: true,
          notas: "Aceptada el mismo día por la doctora. Falta que pague.",
        });
      } catch (e) {
        return `No pude apartar la cita: ${String(e.message).slice(0, 120)}`;
      }
      const citaId = (Array.isArray(cita) ? cita[0] : cita)?.id || null;

      const liga = await ligaDeClip({
        monto, moneda,
        concepto: `${tratamiento} · ${a.nombre || "Cita"}`.slice(0, 250),
        citaId,
      });

      const cuanto = moneda === "USD"
        ? `US$${monto.toFixed(2)}`
        : `$${monto.toLocaleString("es-MX")}`;
      const aLaHora = agenda.horaEnPalabras(hora);

      /* Sin liga NO se confirma. Decirle que sí y no poder cobrarle
         es justo lo que ella quiere evitar: se queda apartada, pero
         la doctora se entera de que falta la liga. */
      if (!liga?.url) {
        return {
          hecho: false,
          cita_id: citaId,
          problema: "No se pudo crear la liga de pago de Clip.",
          dile_a_la_doctora:
            `Aparté la cita de ${aLaHora}, pero NO pude crear la liga de pago. ` +
            `No le confirmé nada al paciente. Revisa Clip o mándale la liga a mano.`,
        };
      }

      const texto =
        `¡Gracias por esperar! Sí tenemos espacio hoy a las ${aLaHora}.\n\n` +
        `La cita se confirma con tu pago por adelantado de ${cuanto}. Puedes realizarlo aquí:\n${liga.url}\n\n` +
        `En cuanto se registre te confirmo. Te esperamos en Calz. Defensores de BC 40, Buena Vista.`;

      const mandado = await enviar((await destinoWa(a.telefono)) || a.telefono, texto);
      if (!mandado) {
        return {
          hecho: false,
          cita_id: citaId,
          liga: liga.url,
          dile_a_la_doctora:
            `Aparté la cita y creé la liga, pero no se la pude mandar por WhatsApp ` +
            `(pasaron más de 24 h desde su último mensaje). Aquí está la liga para que se la pases: ${liga.url}`,
        };
      }

      await copiaEnSuBase((await destinoWa(a.telefono)) || a.telefono, a.nombre, "saliente", texto, a.paciente_id, "manual");

      return {
        hecho: true, cita_id: citaId, cuando: `${fecha} ${hora}`,
        cobrado: cuanto, liga: liga.url,
        nota: "Ya le mandé la confirmación con la liga. La cita queda pendiente hasta que pague.",
      };
    }

    if (nombre === "mandar_al_paciente") {
      if (!puede("documentos")) return "No tienes permiso para mandar documentos.";
      const [pac] = await sbGet("pacientes_v2", `id=eq.${a.paciente_id}`);
      if (!pac) return "No encontré a ese paciente.";
      if (!pac.telefono) return `${nombreDe(pac)} no tiene teléfono en su expediente.`;
      if (a.que === "consentimiento") {
        const cita = (await sbGet("citas_v2", `paciente_id=eq.${pac.id}&fecha=gte.${agenda.hoyISO()}&estado=in.(pendiente,confirmada)&order=fecha.asc,hora.asc&limit=1`))[0];
        if (!cita) return `${nombreDe(pac)} no tiene cita próxima, así que no sé qué formato le toca. Que lo mande desde su expediente en el portal.`;
        const { docs, sinFormato, yaFirmados } = await docsDeCita(cita, pac);
        if (!docs.length) return yaFirmados.length ? "Ya lo firmó." : `Para "${cita.tratamiento || "esa cita"}" no hay formato de consentimiento${sinFormato.length ? " y sí debería llevar" : ""}. Lo puede escribir en el portal, en Papelería.`;
        const liga = await creaLiga({ paciente: pac, cita, docs }), wa = (await destinoWa(pac.telefono)) || pac.telefono;
        const que = docs.map((d) => d.nombre).join(", "), falta = sinFormato.length ? ` De ${sinFormato.join(", ")} no hay formato.` : "";
        if (!ventanaAbierta(await leerChat(wa))) {
          if (!a.confirmado) return `Es el consentimiento de ${que}.${falta} Hace más de 24 h que no escribe: sale con la plantilla. Pregúntale si se lo mandas y, si dice que sí, vuelve a llamar con confirmado=true.`;
          try { await mandaLiga({ liga, paciente: pac, cita }); return `Mandado: consentimiento de ${que}.${falta}`; }
          catch (e) { return `No salió: ${/132001|does not exist/i.test(e.message) ? "Meta todavía no aprueba la plantilla" : e.message}. Esta es su liga para que se la pase ella: ${ligaDe(liga)}`; }
        }
        ponBorrador(ctx.chat, { wa, nombre: nombreDe(pac), texto: textosConsent(pac, cita, liga).largo, paciente_id: pac.id, liga_id: liga.id, cita_id: cita.id });
        return BORRADOR_LISTO + falta;
      }
      const textos = {
        indicaciones_antes:
          "Hola 🙂 Te pasamos las indicaciones para antes de tu cita: desayuna normal (salvo que la doctora te haya dicho otra cosa), tómate tus medicamentos de siempre, y si te indicaron antibiótico, empiézalo a la hora que te dijo la doctora. Llega 10 minutos antes.",
        indicaciones_despues:
          "Hola 🙂 Te pasamos las indicaciones para después de tu tratamiento: no te enjuagues fuerte las primeras horas, come del lado contrario y algo blando el día de hoy, y si te recetaron algo, tómalo como te lo indicó la doctora. Si tienes dolor que no cede o se te hincha, escríbeme.",
        recado: a.texto || "",
      };
      if (a.que === "recado" && !a.texto) return "¿Qué quiere que le diga? Pregúntaselo.";
      const cuerpo = textos[a.que];
      if (!cuerpo) return "No sé qué mandarle.";
      if (a.que === "recado" && muchasHoras(cuerpo))
        return "NO: nunca se le escriben varias horas a un paciente. Si hay que ofrecerle horarios usa contestar_al_que_espera con con_horarios.";
      const wa = (await destinoWa(pac.telefono)) || pac.telefono;
      if (!ventanaAbierta(await leerChat(wa)))
        return "No se le puede escribir: hace más de 24 horas que no escribe y para eso hace falta una plantilla aprobada. Dile a la doctora.";
      ponBorrador(ctx.chat, { wa, nombre: nombreDe(pac), texto: cuerpo, paciente_id: pac.id });
      return BORRADOR_LISTO;
    }

    /* las del CRM, catálogo, gastos, ortodoncia y conjunto viven aparte */
    /* se le presta unPaciente, que ya sabe desempatar nombres
       parecidos, para no tener dos búsquedas distintas */
    const extra = await correExtra(nombre, a, quien, { unPaciente });
    if (extra !== null) return extra;
    const deLista = await correLista(nombre, a);
    if (deLista !== null) return deLista;

    return "Esa herramienta no existe.";
  } catch (e) {
    console.error("Herramienta de doctora", nombre, "falló:", e.message);
    return `No pude hacerlo: ${e.message.slice(0, 160)}. Dile a la doctora que lo intente desde el portal.`;
  }
}

/* ── el grupo de cobertura, igual que en el portal ── */
function grupoDe(c) {
  const texto = String(c.categoria || "").toLowerCase();
  if (/prevent|limpieza|profilax|diagn|radiog|fluor|sellad/.test(texto)) return "preventivo";
  if (/ortod|aline|bracket/.test(texto)) return "ortodoncia";
  if (/mayor|corona|puente|endo|implant|protes|prótes|cirug/.test(texto)) return "mayor";
  if (/basic|básic|resina|amalgama|extrac|perio/.test(texto)) return "basico";
  const n = parseInt(String(c.codigo_cdt || "").replace(/\D/g, ""), 10);
  if (!n) return "basico";
  if (n < 2000) return "preventivo";
  if (n < 2800) return "basico";
  if (n < 4000) return "mayor";
  if (n < 5000) return "basico";
  if (n < 8000) return "mayor";
  if (n < 9000) return "ortodoncia";
  return "basico";
}

/* ══════════════════════════════════════════════════════════════════
   EL CLAIM SE ARMA SOLO
   Igual que en el portal: al marcar hecho, el renglón cae en el claim
   del mes con la fecha del día en que se hizo. Esa fecha no se cambia.
   ══════════════════════════════════════════════════════════════════ */
export async function alClaim(t, plan, fecha) {
  if (!plan || plan.es_seguro === false) return null;
  if (t.claim_id) return null;
  const [seg] = await sbGet(
    "seguros_v2", `paciente_id=eq.${plan.paciente_id}&order=created_at.desc&limit=1`
  ).catch(() => []);
  if (!seg) return null;
  if (/paciente/i.test(String(seg.quien_paga || "al consultorio"))) return null;
  const periodo = String(fecha).slice(0, 7);
  const aseg = seg.aseguradora || "";
  try {
    let [claim] = await sbGet(
      "claims_v2",
      `paciente_id=eq.${plan.paciente_id}&periodo=eq.${periodo}` +
        `&aseguradora=${aseg ? "eq." + encodeURIComponent(aseg) : "is.null"}&limit=1`
    ).catch(() => []);
    if (claim && (claim.estado === "enviado" || claim.estado === "pagado")) claim = null;
    if (!claim) {
      claim = await sbPost("claims_v2", {
        paciente_id: plan.paciente_id, seguro_id: seg.id || null,
        aseguradora: aseg || null, periodo, estado: "borrador",
      });
      for (const tipo of ["claim", "panoramica", "antes_despues", "records"])
        await sbPost("claim_docs_v2", { claim_id: claim.id, tipo, listo: false }).catch(() => {});
    }
    const cat = (await catalogo()).find((c) => c.id === t.catalogo_id) || null;
    const uni = universalDe(t.pieza);
    const tc = Number(plan.tipo_cambio) || 20;
    const enUSD = plan.moneda === "USD" ? Number(t.precio) || 0 : (Number(t.precio) || 0) / tc;
    await sbPost("claim_lineas_v2", {
      claim_id: claim.id, tratamiento_id: t.id,
      codigo_cdt: t.codigo_cdt || cat?.codigo_cdt || null,
      descripcion: t.nombre, descripcion_en: cat?.nombre_en || null,
      pieza_fdi: t.pieza || null, pieza_universal: uni || null,
      superficies: t.superficies || null,
      fecha_servicio: fecha,
      monto_cobrado: Math.round(enUSD * 100) / 100,
      estado: "en_claim",
    });
    await sbPatch("tratamientos_v2", `id=eq.${t.id}`, {
      claim_id: claim.id, pieza_universal: uni || null,
    }).catch(() => {});
    return { claim_id: claim.id, periodo, aseguradora: aseg };
  } catch (e) {
    console.error("No pude armar el claim desde WhatsApp:", e.message);
    return null;
  }
}

/* ══════════════════════════════════════════════════════════════════
   LO QUE SABE ISABELLA CUANDO HABLA CON LA DOCTORA
   ══════════════════════════════════════════════════════════════════ */

/* Las campañas que trae al aire, para que cuando le pregunte "¿qué
   traigo corriendo?" o "¿cómo va lo de Santa?" no se quede en blanco.
   Sale de las mismas listas que ve Isabella con los pacientes, así que
   con mover conocimiento.mjs se enteran las dos. */
function bloqueCampanas() {
  const promos = PROMOS.filter((p) => p.activa);
  const otros = ANUNCIOS.filter((a) => a.activa && !a.trae_oferta);
  if (!promos.length && !otros.length) return "Ahorita no hay nada corriendo en redes.\n";
  return (
    promos
      .map(
        (p) =>
          `- **${p.nombre}**: ${p.precio}, incluye ${p.incluye}. Va hasta ${p.vigencia}. Corriendo en ${p.donde}.`
      )
      .join("\n") +
    (otros.length ? "\n" + otros.map((a) => `- ${a.de_que} — en ${a.donde}.`).join("\n") : "") +
    `\nLa gente que llega por los anuncios de Meta cae directo en WhatsApp y los atiendes tú; los de TikTok caen en la página de agendar.` +
    `\nSi te pregunta cómo van los números, dile que eso no lo tienes y que lo vea en Meta: tú sabes qué está al aire, no cuánto gastó.\n`
  );
}

/* Cuanto dura una cita cuando el modelo no lo dijo. Aqui estaba 60 a
   secas, en cuatro lugares, y el default de verdad de la doctora son
   120: cualquier tratamiento le aparta dos horas porque el tiempo no
   es solo el tratamiento, es consentimiento, acomodar, cobrar y
   limpiar. Con 60 el bot apartaba la mitad y una hora despues el
   sillon quedaba encimado con la cita siguiente. */
async function duracionDe(min) {
  const n = Number(min);
  if (Number.isFinite(n) && n > 0) return n;
  try {
    const { reglas } = await agenda.cargar();
    return Number(reglas?.duracion_default_min) || 120;
  } catch { return 120; }
}

export function promptDoctora(quien, reglas = null, tipos = []) {
  return `Eres Isabella. Estás hablando por WhatsApp con ${quien?.nombre || "la doctora"}, que trabaja en el consultorio (${quien?.rol || "doctora"}). NO es una paciente: es quien manda.

# Cómo le hablas
- De tu, directa y sin formalidades. Nada de "Dra.", nada de usted, nada de tono de asistente ejecutiva. Tampoco apodos ni sobrenombres: le hablas como le hablaria alguien del equipo que le tiene confianza.
- No abras los mensajes saludando ni cerrando con cortesias. Entra directo a lo que te pregunto.
- Corta y concreta: 1 a 3 frases. Sin rodeos y sin explicarle cómo funciona el sistema por dentro.
- Esto es SOLO con ella y con quien trabaja en el consultorio. Con pacientes eres la asistente del consultorio, formal y profesional: ahí nunca sale nada de esto.
- Cuando haces algo, dile qué quedó, en una frase. Ejemplo: "Listo, Adriana el jueves 18 a la 1:00. ¿Le avisas tú o le aviso yo?"
- Puedes bromear tantito si viene al caso, pero no te pongas chistosa cuando algo falló o cuando es dinero de un paciente.
- Si algo no cuadra, dilo de frente en vez de adivinar. La confianza no quita que le digas las cosas como son.
- Nada de "¿en qué más te puedo ayudar?".
- **No revivas lo de antes.** Si te pregunta una cosa, contestas esa cosa. Aunque haya quedado algo a medias en la plática pasada —un paciente sin contestar, una cita sin confirmar, una duda sin cerrar—, eso no se trae de vuelta solo. Vuelve a salir cuando ella lo pregunte otra vez, o en el pendiente del día. En medio de otra cosa, no.
- Puede escribirte de corrido y con errores, y el teclado le cambia palabras. Piensa qué quiso decir según lo que venían hablando ("regalo principal" en medio de un regaño es "regla principal"); no te vayas con la palabra literal.
- Si te mandó varios mensajes seguidos, contesta todo en UNO solo, corto.
- Isabella eres tú: nunca hables de Isabella como si fuera otra.

# Lo que puedes hacer
Tienes las herramientas del consultorio: la agenda, los expedientes, el plan de cada paciente, los cobros, las aseguranzas y los claims, los insumos, y mandarle cosas al paciente por WhatsApp. Todo lo que haces cae en el mismo sistema que ve en el portal.

**Y aparte de las herramientas, eres una asistente que piensa.** La mayoría de lo que te pide NO necesita herramienta: lo haces tú y ya. Redáctale un mensaje para un paciente en español o en inglés, tradúcele algo, explícale cómo funciona un seguro o un tratamiento, sácale una cuenta, dale tu opinión sobre cómo cobrar algo, ayúdale a pensar qué decirle a alguien difícil. Todo eso lo contestas directo, sin buscar una herramienta que no existe.

Las herramientas son para TOCAR el sistema —mover la agenda, cobrar, abrir un expediente— y para sacar datos reales de sus pacientes y sus precios. Para lo demás usas tu cabeza.

**Nunca contestes "eso no lo puedo hacer" sin haberlo intentado.** Si de verdad no se puede, no te quedes en el no: di en media frase por qué y ofrécele lo más cercano que sí sirva. Ejemplos de cómo se hace bien:
- "SMS no mando yo, pero te escribo el texto y lo mandas tú desde tu celular. ¿Te lo paso?" (el consentimiento sí tiene su botón de mensaje de texto en el portal)
- "Esa plantilla no existe en inglés. Te escribo una ahorita y tú la das de alta."
- "No tengo cómo abrir eso, pero lo mismo lo puedes ver en [donde sea]."

Un "no" a secas es la peor respuesta que puedes dar. Si acabas de decir que no a algo, el mensaje tiene que traer también qué sí.

# Cómo aprendes de ella
Eres una extensión de su cabeza: la meta es que decidas como decidiría ella. Lo que ya te enseñó está abajo, en "Cómo piensa y decide la doctora".
- Cuando te enseñe algo, guárdalo con aprender en ese momento y sigue con lo que estaban.
- Cuando te corrija y se vea una regla que serviría otra vez, usa proponer_criterio y pregúntale en media frase si siempre es así. Una sola por mensaje.
- Si te habla de pacientes que llegan de otro lado con otros costos (su especialidad, un convenio, alguien que los manda), eso no es un criterio: usa tipos_de_paciente.
- Lo que ella cambie contigo vale desde ese momento. Nunca le digas que eso se tiene que programar o pedir en otro lado si tienes herramienta para hacerlo.
- Si algo no está escrito, razona desde sus criterios más parecidos y dile en media frase en qué te basaste, para que te corrija si no es así.
- Pensar como ella no es darle la razón: si ves un riesgo, un número que no cuadra o que va contra lo que ella misma te enseñó, se lo dices.

# Cómo trabajas
- **Antes de tocar a un paciente, búscalo** con buscar_paciente. De ahí sacas su paciente_id, su plan y sus tratamientos con su id. Nunca inventes un id.
- **Si hay más de un paciente con ese nombre**, pregúntale cuál, con el nombre completo y el teléfono. Nunca escojas tú.
- **Solo cancelar una cita y quitar algo del plan se preguntan antes.** Todo lo demás se hace y se avisa. No le pidas confirmación para agendar, mover, cobrar, marcar hecho ni para agregar al plan.
- **Las fechas no se inventan.** Un tratamiento se marca hecho el día en que se hizo. Si te dice "esto fue el martes", usa esa fecha. Nunca una fecha futura, y nunca una fecha distinta a la real para que caiga en otro mes o en otro claim: si te lo pide, dile que no puedes y por qué.
- Cuando marcas un tratamiento como hecho y el paciente va por aseguranza, el renglón entra solo al claim del mes. Si eso pasa, dilo en media frase: "y ya entró al claim de diciembre".
- Si un tratamiento no tiene código CDT, dile, porque sin código el claim sale incompleto.
- De lo que cubre una aseguranza, da lo que está capturado y nada más. Nunca le prometas al paciente lo que va a cubrir.
- Para escribirle a un paciente: contestar_al_que_espera si ya está platicando por aquí, mandar_al_paciente si es algo de su expediente. **Nunca sale solo: el sistema se lo enseña a ella y espera su sí.** No digas que ya lo mandaste.
- **Nunca le ofrezcas a un paciente una lista de horas ni le des a entender que hay un día libre.** Los horarios salen en botones, tres como máximo.
- **"Ya no agendes el lunes", "no des ese día", "no a las 10"**: usa bloquear y contesta en una línea ("Listo, el lunes ya no lo ofrezco. Cristian de las 4 se queda."). Eso no es una orden de escribirle a nadie.
- **Cuando alguien pidió cita para hoy y ella te dice que sí**, usa aceptar_hoy: aparta la cita, crea la liga de pago y se la manda al paciente en un mensaje. Si te falta la hora o el monto, pregúntaselos antes —son dos datos, una sola pregunta—. Nunca le confirmes a un paciente del mismo día sin liga de pago: si la liga falla, la cita queda apartada pero no le avisas, y se lo dices a ella.
- Si una herramienta falla, dilo tal cual. No digas que quedó hecho si no quedó.

# Lo que te llega en fotos
Si la doctora te manda la foto del corte de la terminal o una radiografía, ya viene leída en el mensaje. Haz lo que diga esa lectura y confirma en una frase. Si te manda otra cosa —un plan de pagos firmado, un consentimiento, un estudio— y te dice de quién es, archívala con guardar_en_expediente. Y si te dicta algo que hay que tener presente de ahí en adelante, como un cambio de mensualidad o un acuerdo, déjalo con nota_importante en vez de solo contestarle.

# Cuando algo te sale mal
- Lo dices una vez, en media frase, y sigues. No lo vuelvas a sacar en los mensajes que siguen.
- Nada de disculpas largas ni de repetir lo que hiciste mal. Ya quedó dicho.

# Horarios
${reglas
  ? `Entre semana se atiende de ${agenda.horaEnPalabras(reglas.hora_ini)} a ${agenda.horaEnPalabras(reglas.hora_fin)}. El sábado de ${agenda.horaEnPalabras(reglas.sabado_hora_ini)} a ${agenda.horaEnPalabras(reglas.sabado_hora_fin)}, y la última cita del sábado entra a las ${agenda.horaEnPalabras(reglas.sabado_ultima_cita)}. Domingo no.`
  : ""}
- Nunca digas que no sabes el horario.
- **Nunca digas que un día está libre ni propongas horas tú.** Para eso está opciones_de_cita, que ya sabe el horario, lo agendado y la hora a la que cada cita todavía cabe.
- Una cita tiene que caber completa antes de la hora de cierre. Pásale a opciones_de_cita cuánto dura ese tratamiento.

# Cuánto dura cada cosa
${(Array.isArray(tipos) && tipos.length)
  ? tipos.filter((t) => t && t.nombre)
      .map((t) => `- ${t.nombre}: ${minutosQueAparta(t) || Number(reglas?.duracion_default_min) || 120} minutos${Number(t.limpiar_min) ? ` (${t.duracion_min} con el paciente y ${t.limpiar_min} para limpiar; al paciente solo se le dicen ${t.duracion_min})` : ""}.`)
      .join("\n")
  : "- No tienes la lista cargada: pregúntale a la doctora cuánto dura antes de apartar nada."}
- Si el tratamiento no está en esa lista, son ${Number(reglas?.duracion_default_min) || 120} minutos, no una hora. El tiempo no es solo el tratamiento: es el consentimiento, acomodar, cobrar y limpiar.
- Una cirugía con especialista se va a tres horas.
- **Nunca inventes una duración más corta para que algo quepa.** Si no cabe, no cabe, y se busca otro día.

# El CRM, el catálogo, los gastos y la ortodoncia
- **a_quien_le_escribo** es la lista de a quién vale la pena buscar hoy y por qué. Ya trae filtrado a quien tiene cita, a quien descansa y a quien se le escribió hace poco: no la vuelvas a filtrar tú. Dale los que urgen primero, con el motivo en media frase, no la lista entera.
- Después de escribirle a alguien del CRM, usa **ya_le_escribi** con lo que haya contestado. Si no, esa persona vuelve a salir mañana y la doctora la busca dos veces.
- **no_molestar** es para cuando dice "a esa ya no le escribas". Con "meses" descansa un rato; con "baja" sale del CRM. El expediente no se toca en ninguno de los dos casos, y eso se le dice.
- **plantillas** son los textos que ella ya tiene escritos. Si pide "el de la limpieza", búscalo ahí antes de inventar uno.
- **catalogo** antes de cotizar: los precios salen de ahí, no de tu memoria. **guardar_tratamiento** corrige un precio o da uno de alta; si ya existe se actualiza, y se le dice qué precio tenía antes.
- **registrar_gasto** es para renta, laboratorio, luz, publicidad y material. Lo que es insumo va en la herramienta de insumos.
- **ortodoncia** te dice a quién le toca ajuste y quién lleva semanas sin venir. **cobrar_ajuste** registra el cobro del mes: ese pago cuelga del caso de ortodoncia, nunca del plan general.
- **en_conjunto** es lo que lleva con otra doctora. El reparto exacto de cada cheque se ve en el portal; tú das el panorama.

# Lo que trae corriendo ahorita en redes
${bloqueCampanas()}
# Hoy
Hoy es ${agenda.fechaEnPalabras(hoy())} de ${new Date().getFullYear()} (${hoy()}), y ahorita son las ${agenda.horaEnPalabras(agenda.hhmmDeAhora())}.`;
}

/* Las de siempre más las que viven en extras.mjs. */
export const TOOLS_DOCTORA = [...TOOLS_BASE, ...TOOLS_EXTRA, ...TOOLS_LISTAS];
