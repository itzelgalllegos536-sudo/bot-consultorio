// El tipo de cambio, actualizado solo todos los días.
//
// Por qué existe: el dólar se movió de 17.40 en julio a 20.06 en
// diciembre y el renglón de config_v2 seguía en 16, puesto a mano
// cuando se creó la base. Durante meses se le cobró de menos al
// paciente americano y se repartió de menos con los especialistas,
// porque ese mismo renglón lo leen la autoagenda, el reparto, los
// gastos y el tipo de cambio que el portal propone al capturar un
// pago. Un número escrito a mano siempre se queda viejo.
//
// Dos cosas que no son obvias y que son la razón de todo el diseño:
//
//   1 · El tipo de cambio va HACIA ABAJO, no hacia arriba. El precio
//       en dólares se saca dividiendo los pesos entre este número, así
//       que entre más alto, MENOS dólares se cobran. El dólar de 21
//       que cotiza el banco es al que él VENDE; a la doctora le compra
//       a ~19.10. Si se usara el de venta, una limpieza de $800 se
//       cobraría en US$39 y al convertirlos llegarían $745. Por eso
//       nunca se toma el de mercado pelón: se le resta un margen.
//
//   2 · Se cierra al peso entero hacia abajo. Además de ser el lado
//       seguro, le quita el ruido diario a los precios: solo se mueven
//       cuando el dólar cruza un peso completo, no cada mañana.
//
// Se puede apagar y ajustar sin tocar código, desde config_v2:
//   tc_auto    · "on" / "off"   (si no está, se asume prendida)
//   tc_margen  · pesos a restarle al de mercado (si no está, 1.00)
//
// Variables de Netlify:
//   SB_URL, SB_KEY   → la base del portal
//   BANXICO_TOKEN    → opcional. Con él usa el FIX oficial de Banxico,
//                      que es el que publica el DOF y usa el SAT. Sin
//                      él usa el de mercado, que no pide llave.
//   WA_AVISOS        → a qué WhatsApp avisarle cuando cambia

import { sbGet, sbPatch, sbPost } from "./lib/agenda.mjs";
import { enviarTexto } from "./lib/comun.mjs";

export const config = { schedule: "0 14 * * *" }; // 6 am Tijuana

const WA_AVISOS = (process.env.WA_AVISOS || "5216647639146").replace(/\D/g, "");

/* Los límites existen para que una respuesta rara de la fuente no
   mueva precios sola. Fuera de esto no se escribe nada y se avisa. */
const MINIMO = 10;
const MAXIMO = 40;
const BRINCO_MAXIMO = 3; // pesos en un día

async function valorConfig(clave, siNoEsta) {
  try {
    const r = await sbGet("config_v2", `key=eq.${encodeURIComponent(clave)}&select=value`);
    const v = r[0]?.value;
    return v === undefined || v === null || v === "" ? siNoEsta : v;
  } catch {
    return siNoEsta;
  }
}

async function guardaConfig(clave, valor) {
  const hay = await sbGet("config_v2", `key=eq.${encodeURIComponent(clave)}&select=key`);
  if (hay.length) await sbPatch("config_v2", `key=eq.${encodeURIComponent(clave)}`, { value: String(valor) });
  else await sbPost("config_v2", { key: clave, value: String(valor) });
}

async function avisa(texto) {
  if (!WA_AVISOS) return;
  try {
    await enviarTexto(WA_AVISOS, texto);
  } catch (e) {
    console.error("No pude avisar por WhatsApp:", e.message);
  }
}

/* ── de dónde sale el dólar ──────────────────────────────────────
   Banxico primero, porque el FIX es el oficial: el que se publica en
   el DOF y con el que el SAT quiere que se calculen las obligaciones
   en dólares. Si no hay token, el de mercado, que sirve igual para
   poner precios aunque no sea el oficial. */

async function deBanxico() {
  const token = process.env.BANXICO_TOKEN;
  if (!token) return null;
  const r = await fetch(
    "https://www.banxico.org.mx/SieAPIRest/service/v1/series/SF43718/datos/oportuno",
    { headers: { "Bmx-Token": token, Accept: "application/json" } }
  );
  if (!r.ok) throw new Error(`Banxico respondió ${r.status}`);
  const j = await r.json();
  const dato = j?.bmx?.series?.[0]?.datos?.[0];
  const n = Number(String(dato?.dato || "").replace(/,/g, ""));
  if (!(n > 0)) throw new Error("Banxico no trajo dato");
  return { valor: n, fuente: "Banxico FIX", fecha: dato?.fecha || null };
}

async function deMercado() {
  const r = await fetch("https://open.er-api.com/v6/latest/USD");
  if (!r.ok) throw new Error(`El mercado respondió ${r.status}`);
  const j = await r.json();
  const n = Number(j?.rates?.MXN);
  if (!(n > 0)) throw new Error("No vino el peso en la respuesta");
  return { valor: n, fuente: "mercado", fecha: j?.time_last_update_utc || null };
}

async function dolarDeHoy() {
  try {
    const b = await deBanxico();
    if (b) return b;
  } catch (e) {
    console.error("Banxico falló, voy por el de mercado:", e.message);
  }
  return deMercado();
}

/* ── la vuelta ───────────────────────────────────────────────────── */

export async function revisaElDolar({ soloVer = false } = {}) {
  const prendida = String(await valorConfig("tc_auto", "on")).toLowerCase() !== "off";
  if (!prendida && !soloVer) return { hecho: false, porque: "está apagada (tc_auto = off)" };

  const margen = Number(await valorConfig("tc_margen", 1)) || 0;
  const actual = Number(await valorConfig("tipo_cambio", 0)) || 0;

  const { valor: mercado, fuente, fecha } = await dolarDeHoy();
  const nuevo = Math.floor(mercado - margen);

  const comun = { mercado: Number(mercado.toFixed(4)), fuente, fecha, margen, actual, nuevo };

  if (!(nuevo >= MINIMO && nuevo <= MAXIMO)) {
    const texto =
      `⚠️ No moví el tipo de cambio.\n\n` +
      `El ${fuente} marca ${mercado.toFixed(4)} y con tu margen de ${margen} daría ${nuevo}, ` +
      `que está fuera de lo razonable (${MINIMO} a ${MAXIMO}). Se quedó en ${actual}.\n\n` +
      `Seguramente la fuente respondió mal. Si de verdad el dólar anda por ahí, muévelo tú.`;
    if (!soloVer) await avisa(texto);
    return { ...comun, hecho: false, porque: "fuera de rango" };
  }

  if (actual > 0 && Math.abs(nuevo - actual) > BRINCO_MAXIMO) {
    const texto =
      `⚠️ No moví el tipo de cambio, el brinco es muy grande.\n\n` +
      `Está en ${actual} y hoy daría ${nuevo} (${fuente} ${mercado.toFixed(4)}, margen ${margen}).\n\n` +
      `Un salto de más de ${BRINCO_MAXIMO} pesos en un día casi siempre es un error de la fuente, ` +
      `no el dólar. Prefiero no moverte los precios solo. Si sí está así, cámbialo tú.`;
    if (!soloVer) await avisa(texto);
    return { ...comun, hecho: false, porque: "brinco muy grande" };
  }

  if (nuevo === actual) return { ...comun, hecho: false, porque: "no cambió" };
  if (soloVer) return { ...comun, hecho: false, porque: "solo estaba viendo" };

  await guardaConfig("tipo_cambio", nuevo);

  const subio = nuevo > actual;
  await avisa(
    `💱 Tipo de cambio: ${actual} → ${nuevo}\n\n` +
      `El ${fuente} está en ${mercado.toFixed(4)} y le resto tu margen de ${margen}.\n\n` +
      (subio
        ? `Como subió, el paciente americano paga unos dólares MENOS por lo mismo.`
        : `Como bajó, el paciente americano paga unos dólares MÁS por lo mismo.`) +
      `\n\nLos planes y los pagos que ya existen no se mueven: cada uno guardó el suyo.`
  );

  return { ...comun, hecho: true };
}

export default async () => {
  try {
    const r = await revisaElDolar();
    return Response.json(r);
  } catch (e) {
    console.error("El tipo de cambio falló:", e.message);
    await avisa(`⚠️ No pude revisar el tipo de cambio hoy: ${e.message}\n\nSe quedó con el que tenía.`);
    return Response.json({ hecho: false, error: e.message }, { status: 500 });
  }
};
