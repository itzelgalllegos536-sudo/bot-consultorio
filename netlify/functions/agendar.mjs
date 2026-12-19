/* ═══════════════════════════════════════════════════════════════════
   LA AUTOAGENDA

   La página agendar.html pedía fecha y hora a mano y mandaba una
   solicitud. No sabía nada de la agenda: el paciente podía escoger un
   domingo, o una hora en la que ya hay alguien en el sillón.

   Esto le abre a la página el MISMO cerebro que ya usa Isabella por
   WhatsApp: sugerir, sigueLibre y apartar, que leen las reglas, los
   bloqueos y las citas de la base. Una sola agenda, no dos.

   Acciones (GET con ?accion=, o POST con {accion}):
     tipos     · para qué se puede agendar, cuánto dura y cuánto cuesta
     horarios  · los horarios que de verdad se pueden dar
     quien     · si ese teléfono ya es paciente (decide el anticipo)
     apartar   · aparta la cita y dice si hay que pagar

   Variables en Netlify: SB_URL, SB_KEY y, para las ligas de pago,
   CLIP_API_KEY.
   ═══════════════════════════════════════════════════════════════════ */

import * as agenda from "./lib/agenda.mjs";

export const config = { path: "/api/agendar" };

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/** Un valor de config_v2 con su respaldo. */
async function config_(clave, siNoEsta) {
  try {
    const r = await agenda.sbGet("config_v2", `key=eq.${encodeURIComponent(clave)}&select=value`);
    const v = r[0]?.value;
    return v === undefined || v === null || v === "" ? siNoEsta : v;
  } catch {
    return siNoEsta;
  }
}

/* ── para qué se puede agendar ────────────────────────────────────
   Los tipos viven en agenda_tipos_v2 (nombre y duración). El precio
   vive en config_v2, para que se pueda mover sin tocar código. */
const TIPOS_DE_RESPALDO = [
  { clave: "valoracion", nombre: "Consulta y valoración", nombre_en: "Check-up and consultation", duracion_min: 45, precio_key: "precio_consulta", precio_def: 300 },
  { clave: "primera", nombre: "Paquete de primera visita", nombre_en: "First visit package", duracion_min: 60, precio_key: "precio_primera", precio_def: 950 },
  { clave: "virtual", nombre: "Consulta virtual (15 min)", nombre_en: "Virtual consultation (15 min)", duracion_min: 15, precio_key: "precio_virtual", precio_def: 200 },
];

async function tiposDeCita(en = false) {
  let dela = [];
  try {
    dela = await agenda.sbGet("agenda_tipos_v2", "activo=is.true&order=orden&select=*");
  } catch {
    /* sin tabla se usan los de respaldo */
  }
  const pct = Number(await config_("anticipo_pct", 50)) || 50;

  if (dela.length) {
    /* Dos cosas viven en config_v2, en un solo renglón cada una, para
       que se muevan sin tocar código:

       tipos_publicos · qué se le ofrece a quien llega de la calle. Los
         tipos de agenda_tipos_v2 son los internos de la doctora
         (endodoncia, retiro de brackets, corona cementada): ésos no se
         agendan solos desde una liga de TikTok. Si está vacío, se
         ofrece nada más lo de primera vez.

       precios_tipos · cuánto cuesta cada uno, en JSON por nombre. */
    const publicos = String(await config_("tipos_publicos", "") || "")
      .split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
    let precios = {}, ligas = {};
    try {
      precios = JSON.parse(await config_("precios_tipos", "{}") || "{}");
    } catch {
      /* si el JSON viene mal, mejor sin precios que con precios locos */
    }
    try {
      ligas = JSON.parse(await config_("ligas_pago", "{}") || "{}");
    } catch {
      /* lo mismo con las ligas: sin liga se apunta y la manda ella */
    }
    const porDefecto = (n) =>
      /valoraci|consulta|revisi|limpieza/i.test(String(n || ""));

    const out = [];
    for (const t of dela) {
      const nom = String(t.nombre || "");
      const sale = publicos.length
        ? publicos.includes(nom.toLowerCase())
        : porDefecto(nom);
      if (!sale) continue;
      const precio = r2(precios[nom] ?? 0);
      /* Si ese tipo tiene su liga de Clip hecha a mano, el monto sale
         de la liga, NO de multiplicar el precio por un porcentaje: la
         liga cobra una cantidad fija, y si no coinciden la página
         diría un número y Clip cobraría otro. */
      /* Un tipo puede traer dos ligas: la de pesos y la de dólares,
         porque la mitad de los pacientes cruzan de San Diego. Se
         escoge por el idioma en el que está la página.
         Aguanta las tres formas de escribirlo en la configuración:
         una URL suelta, un objeto con url y monto, o uno con es y en. */
      const l = ligas[nom];
      let cual = null;
      if (typeof l === "string") cual = { url: l, monto: 0, moneda: "MXN" };
      else if (l && (l.es || l.en)) cual = (en && l.en) || l.es || l.en;
      else if (l) cual = l;

      const liga = cual?.url || null;
      const montoLiga = r2(cual?.monto);
      const moneda = (cual?.moneda || "MXN").toUpperCase();

      /* El precio va en la moneda del idioma, y ésta es la razón: la
         página en inglés enseñaba "$150" — que son PESOS. Alguien en
         San Diego lee eso como 150 dólares y llega al consultorio con
         otra cuenta en la cabeza. Cada idioma, su moneda. */
      const usd = t.precio_usd == null ? null : r2(t.precio_usd);
      const precioIdioma = en ? (usd ?? 0) : precio;
      const monedaIdioma = en ? "USD" : "MXN";

      /* Cuánto se cobra por adelantado. Cada tipo puede traer el suyo:
         las consultas se pagan completas y la limpieza a la mitad. Si
         el tipo no dice nada, manda el general de Configuración. */
      const pctTipo = t.anticipo_pct == null ? pct : Number(t.anticipo_pct);

      out.push({
        clave: String(t.id),
        nombre: nom,
        nombre_en: t.nombre_en || nom,
        descripcion: (en ? t.descripcion_en : t.descripcion) || t.descripcion || "",
        /* Una etiqueta corta para la tarjeta, tipo "Promoción · tiempo
           limitado". Se pone y se quita desde la base, sin tocar código. */
        etiqueta: (en ? t.etiqueta_en : t.etiqueta) || t.etiqueta || "",
        duracion_min: Number(t.duracion_min) || 60,
        franja: t.franja || null,
        precio: precioIdioma,
        /* Se redondea a unidades: la mitad de 599 da 299.5, y cobrarle
           medio peso a alguien se ve a chambón. */
        anticipo: liga && montoLiga
          ? montoLiga
          : Math.round((precioIdioma * pctTipo) / 100),
        anticipo_pct: pctTipo,
        moneda: liga && montoLiga ? moneda : monedaIdioma,
        liga: liga || null,
      });
    }
    return out;
  }

  const out = [];
  for (const t of TIPOS_DE_RESPALDO) {
    const precio = r2(await config_(t.precio_key, t.precio_def));
    out.push({
      clave: t.clave,
      nombre: t.nombre,
      nombre_en: t.nombre_en,
      duracion_min: t.duracion_min,
      franja: null,
      precio,
      anticipo: r2((precio * pct) / 100),
    });
  }
  return out;
}

/* ── ¿ya es paciente? ─────────────────────────────────────────────
   De esto depende el anticipo: los conocidos no pagan, los de primera
   vez y los que mueven su cita sí. No se adivina: se busca. */
async function quienEs(telefono) {
  const diez = agenda.diezDigitos(telefono);
  if (!diez || diez.length < 10) return { conocido: false };
  try {
    const l = await agenda.sbGet(
      "pacientes_v2",
      `telefono=ilike.*${diez}*&select=id,nombre,apellidos,idioma,ultima_visita&limit=2`
    );
    if (!l.length) return { conocido: false };
    const p = l[0];
    return {
      conocido: true,
      paciente_id: p.id,
      nombre: agenda.nombreDe(p),
      idioma: p.idioma || null,
      ultima_visita: p.ultima_visita || null,
    };
  } catch (e) {
    console.error("No pude revisar si ya es paciente:", e.message);
    return { conocido: false, incierto: true };
  }
}

/* ── la liga de pago ──────────────────────────────────────────────
   Según la documentación de Clip (API de Checkout Redireccionado v2):
     POST https://api.payclip.com/v2/checkout
     Authorization: Basic <token>      ← Basic, no Bearer
     amount, currency, purchase_description
     redirection_url { success, error, default }
     webhook_url  ← aquí avisa cuando pagan
   La respuesta trae payment_request_id y la liga para mandar al
   paciente.

   Si no hay CLIP_API_KEY, o si algo falla, NO inventa una liga:
   devuelve null, la cita se aparta igual y la doctora manda la liga
   a mano. Más vale eso que mandar a alguien a una liga que no cobra. */
/* Clip entrega dos valores: clave API y clave secreta. La cabecera
   Basic es las dos juntas, separadas por dos puntos y codificadas en
   base64. Se arma aquí para que ella no tenga que codificar nada a
   mano: pega las dos tal como se las dio Clip.
   Si solo hay una variable, se usa tal cual (por si alguien pega el
   token ya armado). */
function claveDeClip() {
  /* Aguanta los dos nombres: CLIP_API_KEY y CLAVEAPIKEY, que es como
     quedó escrita en Netlify. Mejor que el código se adapte a que
     andar renombrando variables en producción. */
  const api = process.env.CLIP_API_KEY || process.env.CLAVEAPIKEY;
  const sec = process.env.CLIP_SECRET_KEY || process.env.CLAVESECRETA;
  if (!api) return null;
  if (!sec) return api.trim();
  return Buffer.from(`${api.trim()}:${sec.trim()}`).toString("base64");
}

async function ligaDeClip({ monto, moneda, concepto, citaId }) {
  const key = claveDeClip();
  if (!key) return null;
  const vuelve = process.env.URL_AGENDAR
    || "https://consultorio-ig.netlify.app/agendar.html";
  const avisa = process.env.URL_WEBHOOK_CLIP
    || "https://bot-consultorio-itzel.netlify.app/api/clip";
  try {
    const r = await fetch("https://api.payclip.com/v2/checkout", {
      method: "POST",
      headers: {
        Authorization: `Basic ${key}`,
        "Content-Type": "application/json",
        Accept: "application/vnd.com.payclip.v2+json",
      },
      body: JSON.stringify({
        amount: r2(monto),
        currency: (moneda || "MXN").toUpperCase(),
        purchase_description: String(concepto || "Anticipo de cita").slice(0, 250),
        /* la cita viaja aquí para reconocerla cuando avisen del pago */
        metadata: citaId ? { cita_id: String(citaId) } : undefined,
        redirection_url: {
          success: `${vuelve}?pago=ok`,
          error: `${vuelve}?pago=no`,
          default: `${vuelve}?pago=no`,
        },
        webhook_url: avisa,
      }),
    });
    if (!r.ok) {
      console.error("Clip contestó", r.status, (await r.text()).slice(0, 300));
      return null;
    }
    const d = await r.json();
    const url = d?.payment_request_url || d?.url || d?.checkout_url || null;
    return url ? { url, id: d?.payment_request_id || null } : null;
  } catch (e) {
    console.error("No pude pedirle la liga a Clip:", e.message);
    return null;
  }
}

/* ═══════════════════════════════════════════════════════════════════ */

export default async (req) => {
  if (req.method === "OPTIONS") return new Response("", { status: 204, headers: CORS });
  if (!agenda.hayAgenda())
    return json({ error: "La agenda no está conectada." }, 503);

  const url = new URL(req.url);
  let a = Object.fromEntries(url.searchParams);
  if (req.method === "POST") {
    try {
      a = { ...a, ...(await req.json()) };
    } catch {
      return json({ error: "No entendí lo que mandaste." }, 400);
    }
  }
  const accion = String(a.accion || "").trim();

  try {
    /* ── qué se puede agendar ── */
    if (accion === "tipos")
      return json({ tipos: await tiposDeCita(a.en === true || a.en === "true") });

    /* ── si ya es paciente ── */
    if (accion === "quien") return json(await quienEs(a.telefono));

    /* ── el mes, día por día, con unos cuantos horarios de cada uno ── */
    if (accion === "calendario") {
      const tipos = await tiposDeCita(a.en === true || a.en === "true");
      const t = tipos.find((x) => x.clave === String(a.tipo)) || null;
      const dias = await agenda.porDia({
        duracion: Number(a.duracion) || t?.duracion_min || null,
        franja: ["manana", "tarde"].includes(a.franja) ? a.franja : "cualquiera",
        /* Pocos por día a propósito: el paciente escoge de verdad, pero
           no se le enseña la agenda completa ni se le deja armarla a su
           gusto. */
        porDia: Math.min(4, Math.max(1, Number(a.por_dia) || 2)),
        /* Al menos cinco días en pantalla cuando los haya: con dos o
           tres, quien no puede esos días se va sin agendar. */
        maxDias: Math.min(14, Math.max(5, Number(a.max_dias) || 8)),
      });
      return json({ dias, nota: dias.length ? null : "sin_lugar" });
    }

    /* ── los horarios que de verdad hay ── */
    if (accion === "horarios") {
      const tipos = await tiposDeCita(a.en === true || a.en === "true");
      const t = tipos.find((x) => x.clave === String(a.tipo)) || null;
      const opciones = await agenda.sugerir({
        duracion: Number(a.duracion) || t?.duracion_min || null,
        franja: ["manana", "tarde"].includes(a.franja) ? a.franja : "cualquiera",
      });
      return json({
        opciones,
        /* Si no hay nada, no es error: es que no hay lugar en la ventana. */
        nota: opciones.length ? null : "sin_lugar",
      });
    }

    /* ── apartar ── */
    if (accion === "apartar") {
      const nombre = String(a.nombre || "").trim();
      const telefono = String(a.telefono || "").trim();
      if (!nombre || !telefono)
        return json({ error: "Faltan el nombre y el teléfono." }, 400);
      if (!a.fecha || !a.hora)
        return json({ error: "Falta escoger el horario." }, 400);

      const tipos = await tiposDeCita(a.en === true || a.en === "true");
      const t = tipos.find((x) => x.clave === String(a.tipo)) || tipos[0] || null;
      const duracion = Number(a.duracion) || t?.duracion_min || 60;

      const yo = await quienEs(telefono);

      let r;
      try {
        r = await agenda.apartar({
          fecha: a.fecha,
          hora: a.hora,
          duracion,
          nombre,
          telefono,
          pacienteId: yo.paciente_id || null,
          tratamiento: t?.nombre || a.motivo || "Por definir",
          conocido: yo.conocido,
        });
      } catch (e) {
        if (e.ocupado)
          return json(
            { error: "ocupado", mensaje: "Ese horario se acaba de ocupar. Escoge otro." },
            409
          );
        throw e;
      }

      const cita = Array.isArray(r.cita) ? r.cita[0] : r.cita;
      const anticipo = r.pagaAnticipo ? r2(t?.anticipo) : 0;

      /* Lo que la doctora pidió: motivo, si le duele y cuánto lleva sin
         ir al dentista. Si no lo contestaron, no pasa nada. */
      const extra = {};
      if (a.motivo) extra.notas = String(a.motivo).slice(0, 400);
      if (a.email) extra.email = String(a.email).slice(0, 120);
      /* La aseguranza solo la pregunta la página en inglés: son los que
         cruzan de San Diego con PPO. Se pega a las notas en vez de
         inventar una columna, para que ella la vea al abrir la cita y
         pueda checar cobertura ANTES de que el paciente se traslade. */
      if (a.seguro) {
        const segText = `Aseguranza: ${String(a.seguro).slice(0, 80)}`;
        extra.notas = extra.notas ? `${extra.notas}\n${segText}` : segText;
      }

      /* primero la liga fija que ella hizo a mano; la API solo si no hay.
         La de la API es mejor cuando existe: trae la cita adentro, así
         que cuando Clip avise del pago se sabe de quién fue. */
      let liga = r.pagaAnticipo && anticipo > 0 ? t?.liga || null : null;
      let pagoRef = null;
      if (r.pagaAnticipo && anticipo > 0 && !liga) {
        const hecha = await ligaDeClip({
          monto: anticipo,
          moneda: t?.moneda || "MXN",
          concepto: `${t?.nombre || "Cita"} · ${nombre}`.slice(0, 250),
          citaId: cita?.id,
        });
        liga = hecha?.url || null;
        pagoRef = hecha?.id || null;
      }

      /* La cita se aparta con su anticipo apuntado. Si hubo liga, se
         guarda; si no, queda pendiente y la doctora la manda. */
      if (cita?.id) {
        const d = { ...extra };
        if (r.pagaAnticipo) {
          d.pago_requerido = true;
          d.pago_monto = anticipo;
          d.pago_estado = liga ? "pendiente" : "por_enviar";
          if (liga) d.pago_liga = liga;
          if (pagoRef) d.pago_ref = pagoRef;
          d.estado = "apartada";
          /* se guarda el lugar un rato mientras paga */
          const min = Number(await config_("minutos_apartado", 45)) || 45;
          d.apartada_hasta = new Date(Date.now() + min * 60000).toISOString();
        }
        if (Object.keys(d).length)
          await agenda.sbPatch("citas_v2", `id=eq.${cita.id}`, d).catch((e) =>
            console.error("No pude completar la cita:", e.message)
          );
      }

      return json({
        hecho: true,
        cita_id: cita?.id || null,
        cuando: `${agenda.fechaEnPalabras(a.fecha)} a las ${agenda.horaEnPalabras(a.hora)}`,
        fecha: a.fecha,
        hora: a.hora,
        conocido: yo.conocido,
        paga_anticipo: Boolean(r.pagaAnticipo && anticipo > 0),
        anticipo,
        /* El total va junto con lo que se cobra, para que la pantalla
           pueda decir "se aparta con $300 de $599" cuando es una parte,
           en vez de enseñar un número suelto que el paciente puede
           confundir con el costo completo de la cita. */
        precio: t?.precio ?? null,
        moneda: t?.moneda || "MXN",
        liga_pago: liga,
        /* true cuando hay que pagar pero todavía no hay liga: la
           doctora la manda por WhatsApp */
        liga_pendiente: Boolean(r.pagaAnticipo && anticipo > 0 && !liga),
        aprobar: r.aprobar,
      });
    }

    return json({ error: "No sé qué me estás pidiendo." }, 400);
  } catch (e) {
    console.error("Autoagenda falló:", e);
    return json({ error: "No se pudo. Inténtalo otra vez en un momento." }, 500);
  }
};
