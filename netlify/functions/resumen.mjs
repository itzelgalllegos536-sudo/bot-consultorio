/* ═══════════════════════════════════════════════════════════════════
   EL RESUMEN DEL DÍA

   Por qué existe: la doctora no puede abrir WhatsApp con el número de
   Isabella —un número en la API de Meta deja de funcionar en la app—,
   así que su única ventana a lo que pasa es el portal. Si no entra, no
   sabe si hubo movimiento o si el sistema está muerto.

   Esto le manda un WhatsApp al cierre del día con lo que pasó. No es
   para que conteste: es para que sepa que hay movimiento, o que no lo
   hay, que también es información.

   Corre a las 9 de la noche de Tijuana. Si no pasó NADA en todo el
   día, igual avisa: un silencio que no se explica se siente como que
   el sistema se cayó, y ese silencio es justo el que hay que poder
   distinguir de "hoy nadie escribió".

   Variables en Netlify: SB_URL, SB_KEY, WA_PHONE_ID, WA_TOKEN,
   WA_AVISOS.
   ═══════════════════════════════════════════════════════════════════ */

import * as agenda from "./lib/agenda.mjs";
import { listarChats } from "./lib/comun.mjs";
import { avisaALaDoctora } from "./lib/avisos-cita.mjs";

import { enLaboratorio } from "./lib/listas.mjs";
export const config = { schedule: "0 5 * * *" }; // 9 pm Tijuana

const DIA = 24 * 60 * 60 * 1000;
const dinero = (n, m) => ((m || "MXN").toUpperCase() === "USD" ? `US$${n}` : `$${n}`);

/* Las citas que ENTRARON hoy, no las que son para hoy: lo que importa
   es el movimiento, no la agenda. */
async function citasQueEntraron(hoy) {
  try {
    return await agenda.sbGet(
      "citas_v2",
      `created_at=gte.${encodeURIComponent(agenda.instanteDe(hoy, "00:00").toISOString())}&select=nombre,telefono,fecha,hora,tratamiento,pago_estado,pago_monto,pago_moneda&order=created_at.asc`
    );
  } catch (e) {
    console.error("No pude leer las citas:", e.message);
    return [];
  }
}

async function pagosDeHoy(hoy) {
  try {
    return await agenda.sbGet("pagos_v2", `fecha=eq.${hoy}&select=monto,moneda,metodo,concepto`);
  } catch (e) {
    console.error("No pude leer los pagos:", e.message);
    return [];
  }
}

async function citasDeManana(manana) {
  try {
    return await agenda.sbGet(
      "citas_v2",
      `fecha=eq.${manana}&estado=in.(pendiente,confirmada,completada)&select=nombre,hora,tratamiento,estado,pago_estado&order=hora.asc`
    );
  } catch {
    return [];
  }
}

/* Quién escribió hoy y si quedó algo sin responder. Los chats viven en
   el almacén del bot, no en la base. */
async function conversaciones() {
  const desde = Date.now() - DIA;
  try {
    const chats = await listarChats();
    const deHoy = chats.filter((c) => Number(c?.actualizado || 0) >= desde);
    const pendientes = deHoy.filter(
      (c) => (c?.avisos || []).some((v) => v && !v.resuelto)
    );
    return { deHoy, pendientes };
  } catch (e) {
    console.error("No pude leer los chats:", e.message);
    return { deHoy: [], pendientes: [] };
  }
}

export async function armaResumen() {
  const hoy = agenda.hoyISO();
  const manana = agenda.sumaDias(hoy, 1);

  const [entraron, pagos, manianaCitas, { deHoy, pendientes }] = await Promise.all([
    citasQueEntraron(hoy),
    pagosDeHoy(hoy),
    citasDeManana(manana),
    conversaciones(),
  ]);

  const partes = [`📋 Resumen del ${agenda.fechaEnPalabras(hoy)}`];

  /* ── citas nuevas ── */
  if (entraron.length) {
    const l = entraron.map((c) => {
      const pagada = String(c.pago_estado || "") === "pagado";
      return `· ${c.nombre || "Sin nombre"} — ${agenda.fechaEnPalabras(c.fecha)} ${agenda.horaEnPalabras(c.hora)}` +
        (c.tratamiento ? `, ${c.tratamiento}` : "") +
        (pagada ? " ✅ pagada" : " ⏳ falta pago");
    });
    partes.push(`\n🗓️ Entraron ${entraron.length} cita${entraron.length > 1 ? "s" : ""}:\n${l.join("\n")}`);
  } else {
    partes.push("\n🗓️ No entró ninguna cita.");
  }

  /* ── dinero ── */
  if (pagos.length) {
    const porMoneda = {};
    for (const p of pagos) {
      const m = (p.moneda || "MXN").toUpperCase();
      porMoneda[m] = (porMoneda[m] || 0) + (Number(p.monto) || 0);
    }
    const suma = Object.entries(porMoneda).map(([m, n]) => dinero(Math.round(n * 100) / 100, m));
    partes.push(`\n💰 Entraron ${pagos.length} pago${pagos.length > 1 ? "s" : ""}: ${suma.join(" + ")}`);
  }

  /* ── conversaciones ── */
  if (deHoy.length) {
    partes.push(`\n💬 Te escribieron ${deHoy.length} persona${deHoy.length > 1 ? "s" : ""}.`);
    if (pendientes.length) {
      const quienes = pendientes
        .slice(0, 6)
        .map((c) => `· ${c.nombre || "+" + c.wa_id}`)
        .join("\n");
      partes.push(
        `\n⚠️ ${pendientes.length} esperan algo de ti:\n${quienes}` +
          (pendientes.length > 6 ? `\n· y ${pendientes.length - 6} más` : "")
      );
    }
  } else {
    partes.push("\n💬 Nadie escribió hoy.");
  }

  /* ── mañana ── */
  if (manianaCitas.length) {
    const l = manianaCitas.map(
      (c) =>
        `· ${agenda.horaEnPalabras(c.hora)} — ${c.nombre || "Sin nombre"}` +
        (c.tratamiento ? `, ${c.tratamiento}` : "") +
        (String(c.estado || "") === "confirmada" ? " ✅" : "")
    );
    partes.push(`\n⏰ Mañana tienes ${manianaCitas.length}:\n${l.join("\n")}`);
  } else {
    partes.push("\n⏰ Mañana no tienes citas.");
  }

  /* ── lo del laboratorio que puede tirar una cita ── */
  try {
    const mal = (await enLaboratorio()).filter((x) => x.atrasado || x.noLlega);
    if (mal.length) partes.push(`\n🧪 Laboratorio:\n${mal.slice(0, 5).map((x) => `· ${x.trabajo}${x.pieza ? " " + x.pieza : ""} de ${x.paciente}: ${x.atrasado ? `debió llegar el ${agenda.fechaEnPalabras(x.promete)}` : `llega el ${agenda.fechaEnPalabras(x.promete)} y su cita es el ${agenda.fechaEnPalabras(x.cita.fecha)}`}`).join("\n")}`);
  } catch (e) { console.error("Laboratorio:", e.message); }

  return partes.join("\n");
}

export default async () => {
  try {
    const texto = await armaResumen();
    await avisaALaDoctora(texto);
    return Response.json({ hecho: true });
  } catch (e) {
    console.error("El resumen falló:", e.message);
    /* Que falle el resumen no puede dejarla sin saber nada: se le dice
       que falló, en vez de quedarse callado y parecer un día sin
       movimiento. */
    await avisaALaDoctora(`⚠️ No pude armar el resumen de hoy: ${e.message}`);
    return Response.json({ hecho: false, error: e.message }, { status: 500 });
  }
};
