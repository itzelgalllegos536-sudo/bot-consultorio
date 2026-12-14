// ═══════════════════════════════════════════════════════════════════
//  LAS FOTOS QUE LE MANDA LA DOCTORA
//
//  Dos cosas:
//  1. El corte del día de la terminal BBVA → se guarda y se compara
//     contra los cobros que registró ese día.
//  2. Una radiografía, cuando no jaló el enlace del equipo → se sube
//     al expediente del paciente, con su diente y su fecha.
//
//  REGLA: nunca adivinar a quién es. Si no está claro, se le pregunta.
// ═══════════════════════════════════════════════════════════════════

import * as agenda from "./agenda.mjs";
const { sbGet, sbPost, sbPatch, sbSubir } = agenda;

const MODELO = process.env.CLAUDE_MODEL || "claude-sonnet-5-5";
const hoy = () => agenda.hoyISO();

/** Lee la foto y dice qué es y qué trae. No decide nada. */
export async function leeFoto(base64, mime) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: MODELO,
      max_tokens: 700,
      system:
        "Lees fotos que manda una dentista desde su consultorio. Devuelves SOLO un JSON, sin nada alrededor y sin ```.\n\n" +
        'Formas posibles:\n' +
        '{"tipo":"corte_terminal","banco":"BBVA","terminal":"1","fecha":"2026-12-09","bruto":4800,"movimientos":3,"comision":86,"neto":4714,"seguro":true}\n' +
        '{"tipo":"radiografia","clase":"periapical|panoramica|bitewing","dientes":["46"],"seguro":true}\n' +
        '{"tipo":"otra","describe":"qué se ve, en una frase"}\n\n' +
        "Reglas:\n" +
        "- Un corte o voucher de terminal bancaria trae un total, a veces el número de movimientos, la comisión y el neto. Las cantidades son pesos mexicanos: devuélvelas como número, sin signo ni comas.\n" +
        "- La fecha, en 2026-12-09. Si la foto no la trae, NO la inventes: déjala en null.\n" +
        '- Si un dato no se alcanza a leer, ponlo en null. Nunca inventes un número.\n' +
        '- En una radiografía, pon los dientes solo si de verdad se distinguen y los puedes numerar en FDI. Si no, deja la lista vacía.\n' +
        '- "seguro" es false cuando la foto está borrosa, cortada, o no estás seguro de lo que leíste.',
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: mime, data: base64 } },
            { type: "text", text: "¿Qué es y qué trae?" },
          ],
        },
      ],
    }),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data?.error?.message || `Claude ${r.status}`);
  const texto = (data.content || []).filter((c) => c.type === "text").map((c) => c.text).join("");
  const limpio = texto.replace(/```json?|```/g, "").trim();
  try {
    return JSON.parse(limpio);
  } catch (e) {
    const m = limpio.match(/\{[\s\S]*\}/);
    if (m) { try { return JSON.parse(m[0]); } catch (e2) {} }
    return { tipo: "otra", describe: limpio.slice(0, 200) };
  }
}

/* ══════════════════════════════════════════════════════════════════
   EL CORTE DE LA TERMINAL
   ══════════════════════════════════════════════════════════════════ */
export async function guardaCorte(lectura, urlFoto) {
  const fecha = lectura.fecha || hoy();
  if (lectura.fecha && lectura.fecha > hoy())
    return { aviso: `El corte dice ${lectura.fecha}, que todavía no llega. Revísalo con la doctora antes de guardarlo.` };

  // lo que registró ese día con tarjeta
  const pagos = await sbGet(
    "pagos_v2",
    `fecha=eq.${fecha}&select=id,monto,moneda,tipo_cambio,metodo,concepto,paciente_id`
  ).catch(() => []);
  const mxn = (p) =>
    p.moneda === "USD" ? (Number(p.monto) || 0) * (Number(p.tipo_cambio) || 18) : Number(p.monto) || 0;
  const conTarjeta = pagos.filter((p) => /tarjeta|terminal|bbva/i.test(p.metodo || ""));
  const registrado = conTarjeta.reduce((s, p) => s + mxn(p), 0);
  const bruto = Number(lectura.bruto) || 0;
  const dif = Math.round((bruto - registrado) * 100) / 100;
  const cuadra = Math.abs(dif) <= 1;

  // ¿ya había corte de ese día?
  const [ya] = await sbGet(
    "cortes_terminal_v2",
    `fecha=eq.${fecha}&banco=eq.${encodeURIComponent(lectura.banco || "BBVA")}&limit=1`
  ).catch(() => []);

  const fila = {
    fecha,
    banco: lectura.banco || "BBVA",
    terminal: lectura.terminal || null,
    bruto: lectura.bruto ?? null,
    movimientos: lectura.movimientos ?? null,
    comision: lectura.comision ?? null,
    neto: lectura.neto ?? null,
    foto_url: urlFoto || null,
    registrado: Math.round(registrado * 100) / 100,
    conciliado: cuadra,
    diferencia: dif,
    creado_por: "whatsapp",
  };
  let guardado;
  if (ya) guardado = await sbPatch("cortes_terminal_v2", `id=eq.${ya.id}`, fila);
  else guardado = await sbPost("cortes_terminal_v2", fila);

  // los cobros con tarjeta de ese día quedan amarrados al corte
  if (guardado?.id)
    for (const p of conTarjeta)
      await sbPatch("pagos_v2", `id=eq.${p.id}`, { corte_id: guardado.id }).catch(() => {});

  const nombres = {};
  if (conTarjeta.some((p) => p.paciente_id)) {
    const pacs = await sbGet("pacientes_v2", "select=id,nombre,apellidos&limit=1000").catch(() => []);
    pacs.forEach((x) => (nombres[x.id] = `${x.nombre || ""} ${x.apellidos || ""}`.trim()));
  }

  return {
    guardado: true,
    reemplazo: !!ya,
    fecha,
    dia: agenda.fechaEnPalabras(fecha),
    corte: { bruto: lectura.bruto, movimientos: lectura.movimientos, comision: lectura.comision, neto: lectura.neto },
    registrado_con_tarjeta: Math.round(registrado),
    cobros_del_dia: conTarjeta.map((p) => ({
      quien: nombres[p.paciente_id] || p.concepto || "sin nombre",
      monto: Math.round(mxn(p)),
    })),
    cuadra,
    diferencia: dif,
    que_decir: cuadra
      ? "Cuadra con lo que registró ese día."
      : dif > 0
      ? `La terminal cobró $${Math.round(Math.abs(dif))} más de lo que está registrado: falta capturar algún cobro. Dile cuáles sí están y pregúntale cuál falta.`
      : `Hay $${Math.round(Math.abs(dif))} registrados de más con tarjeta: alguno de esos cobros a lo mejor no fue con la terminal. Dile cuáles están y pregúntale.`,
    sin_certeza: lectura.seguro === false,
  };
}

/* ══════════════════════════════════════════════════════════════════
   LA RADIOGRAFÍA
   Nunca se adivina de quién es. Si la doctora no dijo el nombre, se
   le pregunta; si dijo uno y hay varios parecidos, se le dan las
   opciones.
   ══════════════════════════════════════════════════════════════════ */
export async function guardaRadiografia(lectura, urlFoto, pistas) {
  const { paciente_id, diente, fecha } = pistas || {};
  if (!paciente_id)
    return {
      falta: "de quién es",
      que_decir: "Pregúntale de qué paciente es la radiografía antes de guardarla.",
    };
  const [pac] = await sbGet("pacientes_v2", `id=eq.${paciente_id}`);
  if (!pac) return { falta: "el paciente", que_decir: "No encontré a ese paciente." };

  const pieza = diente || (lectura.dientes && lectura.dientes[0]) || null;
  const f = fecha || hoy();
  if (f > hoy())
    return { que_decir: "Esa fecha todavía no llega; la radiografía se guarda con la fecha en que se tomó." };

  const comoSeLlama = `${lectura.clase || "radiografía"}${pieza ? " " + pieza : ""}`;
  const doc = await guardaFlexible("documentos_v2", {
    paciente_id,
    tipo: lectura.clase === "panoramica" ? "panoramica"
        : lectura.clase === "bitewing" ? "bitewing" : "periapical",
    titulo: comoSeLlama,
    nombre: comoSeLlama,
    url: urlFoto || null,
    pieza: pieza || null,
    fecha: f,
    fecha_toma: f,
    origen: "whatsapp",
  });
  return {
    guardado: true,
    documento_id: doc.id,
    paciente: `${pac.nombre || ""} ${pac.apellidos || ""}`.trim(),
    clase: lectura.clase || "radiografía",
    diente: pieza,
    fecha: f,
    sin_diente: !pieza,
    que_decir: pieza
      ? null
      : "No se alcanza a saber de qué diente es. Pregúntale, para que quede en su lugar.",
  };
}

/* Guardar sin que una columna de menos tire todo. Si la tabla no tiene
   esa columna, Postgres contesta "Could not find the 'X' column": la
   quitamos y volvemos a intentar con lo que si cabe. */
async function guardaFlexible(tabla, fila) {
  let cuerpo = { ...fila };
  for (let i = 0; i < 8; i++) {
    try {
      return await sbPost(tabla, cuerpo);
    } catch (e) {
      const m = String(e.message || "").match(/Could not find the '([^']+)' column/);
      if (!m || !(m[1] in cuerpo)) throw e;
      delete cuerpo[m[1]];
    }
  }
  throw new Error(`${tabla}: no se pudo guardar`);
}

/* Por qué no se pudo subir la última foto. Sirve para decirlo tal cual. */
export let ultimoFalloFoto = null;
export const porQueNoSubio = () => ultimoFalloFoto;

/** Sube la foto a Supabase y devuelve su liga. Si no se puede, null. */
export async function subeFoto(buffer, mime, carpeta) {
  try {
    const ext = (mime || "").includes("png") ? "png" : (mime || "").includes("webp") ? "webp" : "jpg";
    const ruta = `${carpeta}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    // usa los buckets que ya existen; si cambian, se pone BUCKET_FOTOS
    const bucket = process.env.BUCKET_FOTOS || "fotos";
    return await sbSubir(bucket, ruta, buffer, mime);
  } catch (e) {
    /* El motivo se guarda para poder decirlo, en vez de solo "no se pudo" */
    ultimoFalloFoto = String(e.message || e).slice(0, 220);
    console.error("No pude subir la foto:", e.message);
    return null;
  }
}
