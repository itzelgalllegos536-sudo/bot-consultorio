// Los correos que salen del consultorio.
//
//   · aviso de cita al especialista, cuando se le agenda o se le mueve
//   · corte semanal de los domingos, con lo que le corresponde a cada uno
//
// Salen desde la cuenta de contacto que ya está conectada en el portal:
// los permisos viven en config_v2 → gmail_tokens. Si esos permisos ya
// caducaron, no se inventa nada: se avisa y se deja el pendiente.
//
// Variables en Netlify: SB_URL, SB_KEY, GOOGLE_CLIENT_ID,
// GOOGLE_CLIENT_SECRET, CORREO_DE (opcional, el remitente)

const SB_URL = process.env.SB_URL || process.env.SUPABASE_URL;
const SB_KEY = process.env.SB_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;
const DE = process.env.CORREO_DE || "contactdentistijuanaitzel@gmail.com";

const cab = () => ({ apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json" });

export async function sb(tabla, consulta = "") {
  const r = await fetch(`${SB_URL}/rest/v1/${tabla}${consulta ? "?" + consulta : ""}`, { headers: cab() });
  if (!r.ok) throw new Error(`${tabla}: ${await r.text()}`);
  return r.json();
}
export async function sbPatch(tabla, consulta, datos) {
  const r = await fetch(`${SB_URL}/rest/v1/${tabla}?${consulta}`, {
    method: "PATCH", headers: { ...cab(), Prefer: "return=representation" }, body: JSON.stringify(datos),
  });
  if (!r.ok) throw new Error(`${tabla}: ${await r.text()}`);
  return r.json();
}

/* ─────────── el permiso de Gmail ─────────── */
async function tokenDeGmail() {
  const filas = await sb("config_v2", "key=eq.gmail_tokens&limit=1");
  const crudo = filas[0]?.value;
  if (!crudo) throw new Error("La cuenta de correo no está conectada en el portal.");
  const t = typeof crudo === "string" ? JSON.parse(crudo) : crudo;
  if (!t.refresh_token) throw new Error("Falta volver a conectar la cuenta de correo.");

  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      refresh_token: t.refresh_token,
      grant_type: "refresh_token",
    }),
  });
  const data = await r.json();
  if (!r.ok || !data.access_token)
    throw new Error("La cuenta de correo necesita volver a conectarse.");
  return data.access_token;
}

/* Gmail pide el mensaje completo en base64url. */
function arma({ para, asunto, html }) {
  const lineas = [
    `From: Consultorio Dra. Itzel Gallegos <${DE}>`,
    `To: ${para}`,
    `Subject: =?UTF-8?B?${Buffer.from(asunto).toString("base64")}?=`,
    "MIME-Version: 1.0",
    'Content-Type: text/html; charset="UTF-8"',
    "",
    html,
  ].join("\r\n");
  return Buffer.from(lineas).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function mandaCorreo({ para, asunto, html }) {
  if (!para) throw new Error("Sin correo");
  const token = await tokenDeGmail();
  const r = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ raw: arma({ para, asunto, html }) }),
  });
  if (!r.ok) throw new Error(`Gmail ${r.status}: ${await r.text()}`);
  return r.json();
}

/* ─────────── cómo se ven los correos ─────────── */
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];

export function fechaLarga(iso) {
  const [a, m, d] = String(iso).split("-").map(Number);
  const f = new Date(a, m - 1, d);
  return `${DIAS[f.getDay()]} ${d} de ${MESES[m - 1]}`;
}
export function hora12(hhmm) {
  const [h, m] = String(hhmm).split(":").map(Number);
  const ap = h >= 12 ? "pm" : "am";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${ap}`;
}
const dinero = n => "$" + Number(n || 0).toLocaleString("es-MX");

/* El logo va como imagen desde el sitio, no incrustado: así pesa nada
   y se puede cambiar sin volver a tocar el código. El alt lleva el
   nombre por si el correo bloquea imágenes, que muchos lo hacen. */
const LOGO = process.env.URL_LOGO
  || "https://consultorio-ig.netlify.app/logo-itzel-transparente.png";

const MARCO = (titulo, cuerpo) => `
<div style="font-family:-apple-system,'Helvetica Neue',Arial,sans-serif;background:#F3EFEE;padding:28px 16px">
  <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:18px;padding:30px 28px 26px">
    <div style="text-align:center;margin-bottom:4px">
      <img src="${LOGO}" alt="Itzel Gallegos · Cirujana Dentista"
           width="132" style="width:132px;max-width:52%;height:auto;display:inline-block">
    </div>
    <div style="width:46px;height:1px;background:#E3C9C5;margin:16px auto 20px"></div>
    <h1 style="font-size:21px;margin:0 0 18px;color:#241F1E;text-align:center">${titulo}</h1>
    ${cuerpo}
    <div style="margin-top:26px;padding-top:14px;border-top:1px solid #f0eceb;font-size:12px;color:#857B79;text-align:center;line-height:1.7">
      Calz. Defensores de Baja California 40, Buena Vista · Tijuana<br>
      WhatsApp (663) 118-03-76 · Llamadas (664) 763-91-46
    </div>
  </div>
</div>`;

/* Aviso de cita a un especialista */
export function correoDeCita(esp, cita, paciente) {
  const cuerpo = `
    <p style="font-size:15px;color:#241F1E;margin:0 0 16px">
      Hola ${String(esp.nombre || "").split(" ")[1] || esp.nombre}, te agendamos un paciente.</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px;color:#241F1E">
      <tr><td style="padding:8px 0;color:#857B79;width:110px">Paciente</td><td><b>${paciente || cita.nombre || ""}</b></td></tr>
      <tr><td style="padding:8px 0;color:#857B79">Día</td><td>${fechaLarga(cita.fecha)}</td></tr>
      <tr><td style="padding:8px 0;color:#857B79">Hora</td><td>${hora12(cita.hora)}${
        cita.duracion_min ? ` · ${cita.duracion_min} min` : ""}</td></tr>
      <tr><td style="padding:8px 0;color:#857B79">Qué es</td><td>${cita.subtitulo || cita.tratamiento || "Por definir"}</td></tr>
    </table>`;
  return { asunto: `Cita ${fechaLarga(cita.fecha)} · ${paciente || cita.nombre || ""}`, html: MARCO("Tienes una cita", cuerpo) };
}

/* ── el correo del paciente ───────────────────────────────────────
   El WhatsApp puede no llegar: si nunca nos ha escrito, la ventana de
   24 h está cerrada y depende de que la plantilla de Meta pegue. El
   correo no depende de nada de eso, y además le queda al paciente algo
   que puede volver a abrir el día de su cita para ver la dirección. */
export function correoParaPaciente(cita, { pagado, monto, moneda, en, politica } = {}) {
  const n = String(cita.nombre || "").split(" ")[0];
  const m = (moneda || "MXN").toUpperCase() === "USD" ? `US$${monto}` : `$${monto}`;
  const MAPA = "https://www.google.com/maps/dir/?api=1&destination=Calz.+Defensores+de+Baja+California+40%2C+Buena+Vista%2C+Tijuana%2C+B.C.";
  const t = en
    ? {
        hola: `Hi ${n},`,
        linea: pagado
          ? `your payment of ${m} came through and your visit is confirmed.`
          : `your appointment is booked.`,
        dia: "Day", hora: "Time", que: "What for", donde: "Where",
        comoLlegar: "Get directions",
        nota: "There's a 15-minute grace period. If you need to move it, let us know 24 hours ahead.",
        titulo: pagado ? "Your visit is confirmed" : "Your visit is booked",
        asunto: `${pagado ? "Confirmed" : "Booked"} · ${fechaLarga(cita.fecha)}`,
      }
    : {
        hola: `Hola ${n},`,
        linea: pagado
          ? `tu pago de ${m} entró y tu cita quedó confirmada.`
          : `tu cita quedó agendada.`,
        dia: "Día", hora: "Hora", que: "Qué es", donde: "Dónde",
        comoLlegar: "Cómo llegar",
        nota: "Hay 15 minutos de tolerancia. Si necesitas moverla, avísanos con 24 horas de anticipación.",
        titulo: pagado ? "Tu cita quedó confirmada" : "Tu cita quedó agendada",
        asunto: `${pagado ? "Cita confirmada" : "Cita agendada"} · ${fechaLarga(cita.fecha)}`,
      };

  const cuerpo = `
    <p style="font-size:15px;color:#241F1E;margin:0 0 16px">${t.hola} ${t.linea}</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px;color:#241F1E">
      <tr><td style="padding:8px 0;color:#857B79;width:110px">${t.dia}</td><td><b>${fechaLarga(cita.fecha)}</b></td></tr>
      <tr><td style="padding:8px 0;color:#857B79">${t.hora}</td><td><b>${hora12(cita.hora)}</b></td></tr>
      <tr><td style="padding:8px 0;color:#857B79">${t.que}</td><td>${cita.tratamiento || cita.subtitulo || "—"}</td></tr>
      <tr><td style="padding:8px 0;color:#857B79">${t.donde}</td><td>Calz. Defensores de Baja California 40<br>Buena Vista, Tijuana</td></tr>
    </table>
    <p style="margin:18px 0 0"><a href="${MAPA}" style="color:#C98C86">${t.comoLlegar}</a></p>
    <p style="font-size:13px;color:#857B79;margin:18px 0 0">${t.nota}</p>
    ${politica ? `<p style="font-size:12.5px;color:#9b918f;margin:12px 0 0;line-height:1.65">${politica}</p>` : ""}`;
  return { asunto: t.asunto, html: MARCO(t.titulo, cuerpo) };
}

/* Corte semanal de un especialista */
export function correoDeCorte(esp, { desde, hasta, hechos, pendientes }) {
  const fila = t => `
    <tr>
      <td style="padding:9px 0;border-top:1px solid #f0eceb">${t.paciente || ""}<br>
        <span style="color:#857B79;font-size:12.5px">${t.nombre || ""}</span></td>
      <td style="padding:9px 0;border-top:1px solid #f0eceb;text-align:right;white-space:nowrap">
        ${dinero(t.costo_especialista)}</td>
    </tr>`;
  const suma = l => l.reduce((a, t) => a + (Number(t.costo_especialista) || 0), 0);

  const cuerpo = `
    <p style="font-size:15px;color:#241F1E;margin:0 0 6px">
      Hola ${String(esp.nombre || "").split(" ")[1] || esp.nombre}, este es tu corte.</p>
    <p style="font-size:13px;color:#857B79;margin:0 0 18px">Del ${fechaLarga(desde)} al ${fechaLarga(hasta)}</p>

    ${hechos.length ? `
      <div style="font-size:11px;letter-spacing:.09em;text-transform:uppercase;color:#857B79;font-weight:700;margin-bottom:4px">
        De esta semana</div>
      <table style="width:100%;border-collapse:collapse;font-size:14px;color:#241F1E">
        ${hechos.map(fila).join("")}
        <tr><td style="padding:11px 0;border-top:2px solid #241F1E;font-weight:700">Total</td>
            <td style="padding:11px 0;border-top:2px solid #241F1E;text-align:right;font-weight:700">
              ${dinero(suma(hechos))}</td></tr>
      </table>` : `<p style="font-size:14px;color:#857B79">Esta semana no hubo tratamientos terminados.</p>`}

    ${pendientes.length ? `
      <div style="font-size:11px;letter-spacing:.09em;text-transform:uppercase;color:#B98334;font-weight:700;margin:22px 0 4px">
        Pendiente de pago</div>
      <table style="width:100%;border-collapse:collapse;font-size:14px;color:#241F1E">
        ${pendientes.map(fila).join("")}
        <tr><td style="padding:11px 0;border-top:2px solid #241F1E;font-weight:700">Total pendiente</td>
            <td style="padding:11px 0;border-top:2px solid #241F1E;text-align:right;font-weight:700">
              ${dinero(suma(pendientes))}</td></tr>
      </table>` : ""}`;

  return { asunto: `Tu corte del ${fechaLarga(desde)} al ${fechaLarga(hasta)}`, html: MARCO("Corte de la semana", cuerpo) };
}
