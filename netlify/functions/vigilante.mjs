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
import { MODELO } from "./lib/cerebro.mjs";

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
      model: MODELO,
      max_tokens: 16, output_config: { effort: "low" },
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

/* ── QUE LOS RECORDATORIOS DE VERDAD SALGAN ───────────────────
   Esto nacio de otro problema real: la doctora tenia citas de
   prueba a su nombre y no le llego ni una sola confirmacion. La
   ventana del primer recordatorio era de cuatro horas y se perdia
   sola; por fuera se veia igual que un dia sin citas.

   Un recordatorio que no sale no se nota hasta que la paciente no
   llega. Asi que se revisa al reves: si hay una cita dentro de las
   proximas 24 horas que nunca recibio su aviso, algo esta mal. */
async function revisaRecordatorios() {
  const { reglas } = await agenda.cargar();
  const hoy = agenda.hoyISO();
  const limite = Number(reglas.limite_horas_antes) || 12;
  const citas = await agenda.sbGet(
    "citas_v2",
    `fecha=gte.${hoy}&fecha=lte.${agenda.sumaDias(hoy, 1)}&estado=eq.pendiente` +
    `&select=nombre,telefono,fecha,hora,created_at,recordatorio_48_en,recordatorio_24_en`
  );
  const mudas = (citas || []).filter((c) => {
    if (c.recordatorio_48_en || c.recordatorio_24_en) return false;
    if (agenda.diezDigitos(c.telefono).length < 10) return false;
    const cuando = agenda.instanteDe(c.fecha, c.hora).getTime();
    const faltan = (cuando - Date.now()) / 36e5;
    /* la que se aparto de ultima hora no alcanzaba recordatorio */
    const conCuanto = (cuando - Date.parse(c.created_at || 0)) / 36e5;
    return faltan > 0 && faltan <= Math.max(limite, 22) && conCuanto >= 25;
  });
  if (mudas.length)
    throw new Error(
      `${mudas.length} cita(s) a menos de 24 h sin recordatorio: ` +
      mudas.slice(0, 3).map((c) => `${c.nombre} (${c.fecha} ${String(c.hora).slice(0, 5)})`).join(", ")
    );
  return true;
}

/* La copia de la agenda en Google. El portal anota como le fue en cada
   vuelta; si lleva mas de dos horas sin poder, ella lo tiene que saber:
   estaria viendo una agenda vieja en el telefono. */
async function revisaCalendario() {
  const [f] = await agenda.sbGet("config_v2", "key=eq.google_agenda_estado&select=value&limit=1");
  if (!f?.value) return true;                       // no lo ha conectado
  const e = JSON.parse(f.value);
  const hace = Date.now() - Date.parse(e.ok ? e.en : e.desde || e.en || 0);
  if (e.ok === false && (e.reconectar || hace > 2 * 36e5))
    throw new Error(e.reconectar ? "se desconectó: vuelve a conectarlo en Configuración" : e.porque || "no se está actualizando");
  if (e.ok && hace > 2 * 36e5) throw new Error("lleva más de 2 horas sin actualizarse");
  return true;
}

/* El respaldo corre solo cada domingo. Si dejo de correr, el dia que se
   necesite ya es tarde para enterarse. */
async function revisaRespaldo() {
  const [f] = await agenda.sbGet("config_v2", "key=eq.respaldo_estado&select=value&limit=1");
  if (!f?.value) return true;                       // todavia no ha corrido la primera vez
  const e = JSON.parse(f.value);
  if (e.ok === false) throw new Error(e.porque || "no se pudo guardar");
  if (Date.now() - Date.parse(e.en) > 9 * 864e5) throw new Error("lleva más de una semana sin guardarse");
  return true;
}

const QUE_REVISA = [
  ["la base de datos", revisaBase],
  ["WhatsApp", revisaWhatsApp],
  ["Isabella (API de Claude)", revisaClaude],
  ["la página de citas", revisaAgenda],
  ["los recordatorios", revisaRecordatorios],
  ["Google Calendar", revisaCalendario],
  ["el respaldo de cada domingo", revisaRespaldo],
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
        (cayeron.every((x) => x.startsWith("Google Calendar"))
          ? `Tu agenda del portal está bien; lo que puede estar atrasado es lo que ves en Google.`
          : `Mientras esté así, puede que los pacientes no reciban respuesta.`)
    );
  }
  if (revivieron.length) {
    await avisaALaDoctora(`🟢 Ya funciona otra vez\n\n${revivieron.map((x) => `· ${x}`).join("\n")}`);
  }

  await guardaEstado(ahora);
  return Response.json({ ahora, cayeron, revivieron });
};
