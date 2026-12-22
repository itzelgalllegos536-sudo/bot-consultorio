/* ═══════════════════════════════════════════════════════════════════
   EL VIGILANTE

   Revisa cada media hora que el sistema de verdad sirva, y avisa si
   algo se cayó.

   Esto nació de un problema real: la API de Claude se quedó sin saldo
   y Isabella dejó de contestarle a los pacientes. Por fuera se veía
   exactamente igual que un día tranquilo —nadie escribe, no pasa
   nada— y así se pueden ir días. Un sistema callado y un sistema
   muerto se ven iguales; lo único que los distingue es que alguien
   pregunte.

   Revisa cuatro cosas, que son las cuatro de las que depende todo:
     · la base de datos (sin ella no hay agenda ni pacientes)
     · WhatsApp (sin eso Isabella no habla)
     · la API de Claude (sin saldo, Isabella no piensa)
     · la página de citas (si truena, nadie agenda)

   Avisa UNA vez cuando algo se cae y UNA vez cuando se recupera. No
   repite cada media hora: un aviso que se repite se vuelve ruido y se
   deja de leer, que es justo lo que no queremos de este.

   Variables en Netlify: SB_URL, SB_KEY, WA_PHONE_ID, WA_TOKEN,
   WA_AVISOS, ANTHROPIC_API_KEY.
   ═══════════════════════════════════════════════════════════════════ */

import * as agenda from "./lib/agenda.mjs";
import { avisaALaDoctora } from "./lib/avisos-cita.mjs";

export const config = { schedule: "*/30 * * * *" };

const CLAVE_ESTADO = "vigilante_estado";

async function revisaBase() {
  await agenda.sbGet("config_v2", "select=key&limit=1");
  return true;
}

async function revisaWhatsApp() {
  const id = process.env.WA_PHONE_ID;
  const token = process.env.WA_TOKEN;
  if (!id || !token) throw new Error("faltan WA_PHONE_ID o WA_TOKEN");
  const r = await fetch(`https://graph.facebook.com/v21.0/${id}?fields=id`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!r.ok) throw new Error(`Meta contestó ${r.status}: ${(await r.text()).slice(0, 120)}`);
  return true;
}

/* El mensaje más barato posible: lo que importa no es la respuesta,
   es que la cuenta conteste en vez de rebotar por saldo o por llave. */
async function revisaClaude() {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("falta ANTHROPIC_API_KEY");
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.CLAUDE_MODEL || "claude-sonnet-5-5",
      max_tokens: 1,
      messages: [{ role: "user", content: "ok" }],
    }),
  });
  if (r.ok) return true;
  const t = (await r.text()).slice(0, 200);
  if (/credit|balance|quota|insufficient/i.test(t))
    throw new Error("SIN SALDO en la API de Claude");
  throw new Error(`Claude contestó ${r.status}: ${t}`);
}

async function revisaAgenda() {
  const url =
    process.env.URL_API_AGENDAR ||
    "https://bot-consultorio-itzel.netlify.app/api/agendar?accion=tipos";
  const r = await fetch(url);
  if (!r.ok) throw new Error(`la página de citas contestó ${r.status}`);
  const d = await r.json();
  if (!Array.isArray(d?.tipos) || !d.tipos.length)
    throw new Error("la página de citas no trae ningún tipo de cita");
  return true;
}

const QUE_REVISA = [
  ["la base de datos", revisaBase],
  ["WhatsApp", revisaWhatsApp],
  ["Isabella (API de Claude)", revisaClaude],
  ["la página de citas", revisaAgenda],
];

/* El estado de la vuelta pasada vive en config_v2, para saber qué ya
   se avisó y no repetirlo. */
async function estadoAnterior() {
  try {
    const r = await agenda.sbGet("config_v2", `key=eq.${CLAVE_ESTADO}&select=value`);
    return JSON.parse(r[0]?.value || "{}");
  } catch {
    return {};
  }
}

async function guardaEstado(estado) {
  const valor = JSON.stringify(estado);
  try {
    const hay = await agenda.sbGet("config_v2", `key=eq.${CLAVE_ESTADO}&select=key`);
    if (hay.length) await agenda.sbPatch("config_v2", `key=eq.${CLAVE_ESTADO}`, { value: valor });
    else await agenda.sbPost("config_v2", { key: CLAVE_ESTADO, value: valor });
  } catch (e) {
    console.error("No pude guardar el estado del vigilante:", e.message);
  }
}

export default async () => {
  const antes = await estadoAnterior();
  const ahora = {};
  const cayeron = [];
  const revivieron = [];

  for (const [nombre, revisa] of QUE_REVISA) {
    let bien = true, porque = "";
    try {
      await revisa();
    } catch (e) {
      bien = false;
      porque = e.message;
    }
    ahora[nombre] = bien;
    if (!bien && antes[nombre] !== false) cayeron.push(`${nombre}: ${porque}`);
    if (bien && antes[nombre] === false) revivieron.push(nombre);
  }

  if (cayeron.length) {
    await avisaALaDoctora(
      `🔴 Algo se cayó\n\n${cayeron.map((x) => `· ${x}`).join("\n")}\n\n` +
        `Mientras esté así, puede que los pacientes no reciban respuesta.`
    );
  }
  if (revivieron.length) {
    await avisaALaDoctora(`🟢 Ya funciona otra vez\n\n${revivieron.map((x) => `· ${x}`).join("\n")}`);
  }

  await guardaEstado(ahora);
  return Response.json({ ahora, cayeron, revivieron });
};
