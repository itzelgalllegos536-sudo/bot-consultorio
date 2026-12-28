// La agenda, para Isabella.
// Lee y escribe en el mismo Supabase del portal: citas_v2, pacientes_v2,
// agenda_reglas_v2 y agenda_bloqueos_v2.
//
// Hace falta poner en Netlify dos variables:
//   SB_URL  = https://xxxxx.supabase.co
//   SB_KEY  = la llave de servicio (service_role) del proyecto
// La llave de servicio NO se la damos a nadie más: vive solo aquí, en el
// servidor. Si se usa la llave anon, las reglas de RLS pueden bloquear
// escrituras y el bot no podrá confirmar citas.

// Los nombres de las variables cambiaron con el tiempo: se aceptan los dos,
// para que no haya que volver a copiar la llave cada vez que algo se renombra.
// Sin espacios ni diagonal al final: el almacenamiento es quisquilloso con
// la direccion y contesta "TenantNotFound" si le llega con basura.
const SB_URL = String(
  process.env.SB_URL ||
  process.env.SUPABASE_URL ||
  ""
).trim().replace(/\/+$/, "");
const SB_KEY =
  process.env.SB_KEY ||
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_KEY;

if (!SB_URL || !SB_KEY) {
  console.error(
    "Falta la conexion a Supabase. Hay que poner SB_URL y SB_KEY (o SUPABASE_URL y " +
      "SUPABASE_SERVICE_ROLE_KEY) en las variables del sitio, con scope de Functions."
  );
}

function cabeceras(extra = {}) {
  return {
    apikey: SB_KEY,
    Authorization: `Bearer ${SB_KEY}`,
    "Content-Type": "application/json",
    ...extra,
  };
}

export function hayAgenda() {
  return Boolean(SB_URL && SB_KEY);
}

export async function sbGet(tabla, consulta = "") {
  const r = await fetch(`${SB_URL}/rest/v1/${tabla}?${consulta}`, { headers: cabeceras() });
  if (!r.ok) throw new Error(`${tabla}: ${await r.text()}`);
  return r.json();
}

/* Una columna que no existe tumbaba el renglon COMPLETO: por mandar
   tipo_id las citas entraban sin duracion ni cobro, y mover una cita
   fallaba siempre por movida_en. Ahora se quita nada mas esa columna,
   se deja dicho en el registro, y lo demas se guarda. */
async function escribe(metodo, tabla, consulta, cuerpo) {
  let va = cuerpo;
  for (let vuelta = 0; ; vuelta++) {
    const r = await fetch(`${SB_URL}/rest/v1/${tabla}${consulta ? "?" + consulta : ""}`, {
      method: metodo,
      headers: cabeceras({ Prefer: "return=representation" }),
      body: JSON.stringify(va),
    });
    if (r.ok) {
      const filas = await r.json();
      return Array.isArray(filas) ? filas[0] : filas;
    }
    const error = await r.text();
    const falta = error.match(/Could not find the '([^']+)' column/)?.[1];
    if (falta && vuelta < 8 && va && !Array.isArray(va) && falta in va && Object.keys(va).length > 1) {
      console.error(`${tabla} no tiene la columna ${falta}: se guarda sin ella`);
      const { [falta]: _, ...resto } = va;
      va = resto;
      continue;
    }
    throw new Error(`${tabla}: ${error}`);
  }
}

export const sbPost = (tabla, cuerpo) => escribe("POST", tabla, "", cuerpo);
export const sbPatch = (tabla, consulta, cuerpo) => escribe("PATCH", tabla, consulta, cuerpo);

export async function sbDelete(tabla, consulta) {
  const r = await fetch(`${SB_URL}/rest/v1/${tabla}?${consulta}`, {
    method: "DELETE",
    headers: cabeceras({ Prefer: "return=representation" }),
  });
  if (!r.ok) throw new Error(`${tabla}: ${await r.text()}`);
  return r.json().catch(() => []);
}

/** Sube un archivo a Supabase Storage y devuelve su liga pública. */
export async function sbSubir(bucket, ruta, cuerpo, mime) {
  const r = await fetch(`${SB_URL}/storage/v1/object/${bucket}/${ruta}`, {
    method: "POST",
    headers: {
      apikey: SB_KEY,
      Authorization: `Bearer ${SB_KEY}`,
      "Content-Type": mime || "application/octet-stream",
      "x-upsert": "true",
    },
    body: cuerpo,
  });
  if (!r.ok) {
    /* Decir a que direccion se le pidio: sin eso no se puede saber si el
       problema es la direccion del proyecto o el bucket. */
    let donde = SB_URL;
    try { donde = new URL(SB_URL).host; } catch (e) {}
    throw new Error(`storage (${donde}, bucket ${bucket}): ${await r.text()}`);
  }
  return `${SB_URL}/storage/v1/object/public/${bucket}/${ruta}`;
}

/* ─────────── fechas, siempre en la hora de Tijuana ─────────── */

export const ZONA = process.env.ZONA_HORARIA || "America/Tijuana";

/** La fecha de hoy allá, como 2026-12-09 */
export function hoyISO(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(d);
}

/** La hora de allá en minutos desde medianoche */
export function minutosDeAhora(d = new Date()) {
  const p = new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONA, hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(d);
  const h = Number(p.find((x) => x.type === "hour").value);
  const m = Number(p.find((x) => x.type === "minute").value);
  return h * 60 + m;
}

/** Cuántos minutos va la zona adelante de UTC en ese momento (cambia con el horario de verano) */
function desfaseZona(instante) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: ZONA, hour12: false,
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
    })
      .formatToParts(instante)
      .map((x) => [x.type, x.value])
  );
  const comoUTC = Date.UTC(
    Number(p.year), Number(p.month) - 1, Number(p.day),
    p.hour === "24" ? 0 : Number(p.hour), Number(p.minute), Number(p.second)
  );
  return (comoUTC - instante.getTime()) / 60000;
}

/** La fecha y hora de la cita (que están en hora de Tijuana) como momento real */
export function instanteDe(fecha, hora = "00:00") {
  const [Y, M, D] = String(fecha).split("-").map(Number);
  const [h, m] = String(hora).split(":").map(Number);
  const supuesto = Date.UTC(Y, M - 1, D, h || 0, m || 0);
  const off = desfaseZona(new Date(supuesto));
  return new Date(supuesto - off * 60000);
}

/** Hasta cuándo puede confirmar esa cita, como momento real */
export function limiteDe(cita, reglas) {
  const h = Number(reglas.limite_horas_antes) || 12;
  return new Date(instanteDe(cita.fecha, cita.hora).getTime() - h * 60 * 60 * 1000);
}

export function sumaDias(iso, n) {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 0 = domingo … 6 = sábado */
export function diaSemana(iso) {
  return new Date(iso + "T12:00:00Z").getUTCDay();
}

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
const DAYS = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

/** "martes 9 de diciembre" — o "Tuesday, December 9" si el paciente habla inglés */
export function fechaEnPalabras(iso, en = false) {
  const d = new Date(iso + "T12:00:00Z");
  return en
    ? `${DAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`
    : `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`;
}

/** "1:00 pm" */
export function horaEnPalabras(hhmm) {
  const [h, m] = String(hhmm || "00:00").split(":").map(Number);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m || 0).padStart(2, "0")} ${h >= 12 ? "pm" : "am"}`;
}

const min = (hhmm) => {
  const [h, m] = String(hhmm || "00:00").split(":").map(Number);
  return h * 60 + (m || 0);
};
const hhmm = (minutos) =>
  `${String(Math.floor(minutos / 60)).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`;

/* ─────────── teléfonos ───────────
   El wa_id llega como 5216647639146 o 526647639146, y en los expedientes
   los números están capturados de mil formas. Comparamos por los últimos
   10 dígitos, que es lo único confiable. */

export function diezDigitos(n) {
  let d = String(n || "").replace(/\D/g, "");
  if (d.startsWith("521") && d.length === 13) d = d.slice(3);
  if (d.startsWith("52") && d.length === 12) d = d.slice(2);
  if (d.startsWith("1") && d.length === 11) d = d.slice(1); // EE. UU.
  return d.slice(-10);
}

/* ─────────── reglas y bloqueos ─────────── */

const REGLAS_DEF = {
  hora_ini: "09:00", hora_fin: "18:30",
  sabado_hora_ini: "08:00", sabado_hora_fin: "16:00",
  ultima_cita: null, sabado_ultima_cita: "14:00",
  // Un tratamiento no es solo el tratamiento: es consentimiento, acomodar,
  // hacerlo, cobrar y limpiar. Por eso se aparta de dos horas para arriba.
  duracion_default_min: 120,
  min_citas_dia: 3, tope_citas_dia: 5, min_dias_semana: 3,
  max_opciones: 3, anticipacion_horas: 24, ventana_dias: 14,
  limite_horas_antes: 12, corte_manana: "13:00",
  limite_manana_hora: "21:00", limite_tarde_hora: "10:00",
  recordatorio_1_horas: 48, recordatorio_2_horas: 24, cancela_sola: false,
  aprobar_antes: true, apartado_minutos: 30,
  pago_primera_vez_pct: 50, pago_reagenda: true, pago_conocidos: false,
  /* El abono de una cita con especialista. El numero de verdad sale
     del tipo de cita -anticipo_fijo, o anticipo_pct sobre su precio:
     el 50% de una cita de 1,500 son los 750 que se piden-. Esto es
     solo el respaldo, y decia 1000. */
  pago_especialista: 750,
};

/* Las reglas se guardan en memoria para no pedirlas en cada llamada,
   pero con fecha de caducidad. Antes se guardaban PARA SIEMPRE: la
   doctora cambiaba su horario en el portal y el servidor seguía
   ofreciendo el viejo hasta que el servidor se reiniciara por su
   cuenta, que puede tardar horas. Un minuto es suficiente para no
   pegarle de más a la base y que un cambio se vea casi luego. */
let _cache = null, _cacheHasta = 0;
const CACHE_MS = 60 * 1000;

/** Olvida lo guardado, para que la próxima llamada lo vuelva a leer. */
export function olvidaReglas() { _cache = null; _cacheHasta = 0; }

export async function cargar() {
  if (_cache && Date.now() < _cacheHasta) return _cache;
  let reglas = REGLAS_DEF, bloqueos = [], tipos = [];
  try {
    const r = await sbGet("agenda_reglas_v2", "id=eq.1");
    if (r[0]) reglas = { ...REGLAS_DEF, ...r[0] };
  } catch (e) { console.error("Sin reglas de agenda:", e.message); }
  try { bloqueos = await sbGet("agenda_bloqueos_v2", "select=*"); }
  catch (e) { console.error("Sin bloqueos:", e.message); }
  try { tipos = await sbGet("agenda_tipos_v2", "activo=eq.true&order=orden.asc"); }
  catch (e) { /* los tipos son opcionales */ }
  _cache = { reglas, bloqueos, tipos };
  _cacheHasta = Date.now() + CACHE_MS;
  return _cache;
}

/** La hora de ahorita en Tijuana, como 20:45. */
export function hhmmDeAhora(d = new Date()) {
  return hhmm(minutosDeAhora(d));
}

/** El horario de ESE dia. null = ese dia no se trabaja.
    `ultima` es la hora mas tarde a la que puede EMPEZAR una cita. */
export function horarioDe(fecha, reglas) {
  const d = diaSemana(fecha);
  if (d === 0) return null;                        // domingo no
  const sab = d === 6;
  const ini = sab ? (reglas.sabado_hora_ini || reglas.hora_ini) : reglas.hora_ini;
  const fin = sab ? (reglas.sabado_hora_fin || reglas.hora_fin) : reglas.hora_fin;
  const ult = sab ? reglas.sabado_ultima_cita : reglas.ultima_cita;
  return { abre: min(ini), cierra: min(fin), ultima: ult ? min(ult) : null, ini, fin, ultima_txt: ult || null };
}

/** ¿ese rango choca con un bloqueo DURO de esa doctora? */
function chocaConBloqueo(bloqueos, fecha, ini, fin, doctora) {
  return bloqueos.some((b) => {
    if (b.duro === false) return false;                 // la comida no estorba
    if (b.doctora && b.doctora !== doctora) return false; // es de la otra doctora
    const cuando = b.fecha ? b.fecha === fecha
      : (b.dia_semana == null || Number(b.dia_semana) === diaSemana(fecha));
    if (!cuando) return false;
    if (b.todo_el_dia) return true;
    return ini < min(b.hora_fin) && fin > min(b.hora_ini);
  });
}

/* ─────────── pacientes y citas ─────────── */

/** Busca al paciente por su número de WhatsApp. null si no está en el expediente. */
export async function pacientePorWa(waId) {
  const diez = diezDigitos(waId);
  if (diez.length < 10) return null;
  try {
    // primero lo barato: buscar por los últimos 7 dígitos
    const pocos = await sbGet(
      "pacientes_v2",
      `telefono=ilike.*${diez.slice(-7)}*&select=id,nombre,apellidos,telefono,idioma&limit=20`
    );
    const hallado = pocos.find((p) => diezDigitos(p.telefono) === diez);
    if (hallado) return hallado;
  } catch (e) { console.error("Búsqueda rápida falló:", e.message); }
  try {
    // si no, se revisan todos (son pocos cientos) por si el número trae espacios
    const todos = await sbGet("pacientes_v2", "select=id,nombre,apellidos,telefono,idioma&telefono=not.is.null");
    return todos.find((p) => diezDigitos(p.telefono) === diez) || null;
  } catch (e) { console.error("Búsqueda completa falló:", e.message); return null; }
}

/** Mapa teléfono (10 dígitos) → idioma del expediente. Se lee una vez por vuelta. */
export async function idiomasPorTelefono() {
  const mapa = new Map();
  try {
    const filas = await sbGet("pacientes_v2", "select=telefono,idioma&telefono=not.is.null");
    for (const p of filas) {
      const d = diezDigitos(p.telefono);
      if (d.length === 10 && p.idioma) mapa.set(d, String(p.idioma).toLowerCase());
    }
  } catch (e) {
    console.error("No pude leer los idiomas:", e.message);
  }
  return mapa;
}

export function nombreDe(paciente) {
  if (!paciente) return "";
  return [paciente.nombre, paciente.apellidos].filter(Boolean).join(" ").trim();
}

/** Las próximas citas de ese número (de hoy en adelante, sin canceladas) */
export async function citasDe(waId, paciente = null) {
  const diez = diezDigitos(waId);
  const hoy = hoyISO();
  const filas = await sbGet(
    "citas_v2",
    `fecha=gte.${hoy}&estado=in.(pendiente,confirmada,apartada)&order=fecha.asc,hora.asc&limit=1000`
  );
  return filas.filter(
    (c) => diezDigitos(c.telefono) === diez || (paciente && c.paciente_id === paciente.id)
  );
}

export async function citaPorId(id) {
  const filas = await sbGet("citas_v2", `id=eq.${id}&limit=1`);
  return filas[0] || null;
}

/** Hora a la que el paciente ya no puede confirmar */
export function limiteEnPalabras(cita, reglas, en = false) {
  // La regla quedó pareja: 12 horas antes de la cita, sea de mañana o de tarde.
  const h = Number(reglas.limite_horas_antes) || 12;
  return en ? `${h} hours before your appointment` : `${h} horas antes de tu cita`;
}

export async function confirmar(id) {
  return sbPatch("citas_v2", `id=eq.${id}`, {
    estado: "confirmada",
    confirmada_en: new Date().toISOString(),
    confirmada_por: "whatsapp",
  });
}

export async function cancelar(id, motivo = "cancelada por el paciente por WhatsApp") {
  return sbPatch("citas_v2", `id=eq.${id}`, {
    estado: "cancelada",
    cancelada_en: new Date().toISOString(),
    cancelada_motivo: motivo,
  });
}

export async function marcarAvisoSinConfirmar(id) {
  return sbPatch("citas_v2", `id=eq.${id}`, { aviso_sin_confirmar_en: new Date().toISOString() });
}

export async function marcarRecordatorio(id, cual) {
  const campo = cual === 1 ? "recordatorio_48_en" : "recordatorio_24_en";
  return sbPatch("citas_v2", `id=eq.${id}`, { [campo]: new Date().toISOString() });
}

/* ─────────── qué horarios ofrecer ───────────
   Las reglas que dio la doctora, en orden:
   · nunca antes del tiempo mínimo de aviso ni fuera de la ventana
   · nunca en domingo, ni encima de un bloqueo duro, ni en un día lleno
   · se prefiere un día que YA tiene citas pero no llega al mínimo
     (así no abre un día nuevo nada más por una persona)
   · se prefiere pegar la cita con las que ya hay, para no dejar huecos
   · entre iguales, lo más pronto posible                              */

/** Todos los huecos que cumplen las reglas, con su puntaje, sin recortar.
 *  De aquí comen las dos vistas: las 3 sugerencias de siempre y la del
 *  calendario del mes. */
export async function candidatos({ duracion = null, doctora = "itzel", franja = "cualquiera" } = {}) {
  const { reglas, bloqueos } = await cargar();
  duracion = Number(duracion) || Number(reglas.duracion_default_min) || 120;
  const hoy = hoyISO();
  const desdeMin = minutosDeAhora() + Number(reglas.anticipacion_horas || 24) * 60;
  const ventana = Number(reglas.ventana_dias || 14);

  const citas = await sbGet(
    "citas_v2",
    `fecha=gte.${hoy}&fecha=lte.${sumaDias(hoy, ventana)}&estado=in.(pendiente,confirmada,apartada)&order=fecha.asc,hora.asc&limit=300`
  );
  const porDia = {};
  for (const c of citas) (porDia[c.fecha] ||= []).push(c);

  const corte = min(reglas.corte_manana);
  const opciones = [];

  for (let i = 0; i <= ventana; i++) {
    const fecha = sumaDias(hoy, i);
    const horario = horarioDe(fecha, reglas);
    if (!horario) continue;                                     // domingo no
    const { abre, cierra, ultima } = horario;
    const delDia = porDia[fecha] || [];
    if (delDia.length >= Number(reglas.tope_citas_dia || 5)) continue; // día lleno

    // cuánto falta para que ese día "valga la pena"
    const faltan = Number(reglas.min_citas_dia || 3) - delDia.length;
    const empezado = delDia.length > 0 && faltan > 0;   // día que conviene llenar
    const suficiente = faltan <= 0;                     // ya llegó al mínimo: mejor otro día
    let puntosDia = empezado ? 40 : delDia.length === 0 ? 8 : 0;

    /* El viernes es el día que ella prefiere no trabajar: se castiga
       fuerte para que solo salga cuando de verdad no hay de otra —y
       cuando sale, nada más por la mañana (abajo). */
    const esViernes = diaSemana(fecha) === 5;
    if (esViernes) puntosDia -= 45;
    if (suficiente) puntosDia -= 60;    // que no lo rescate nada, ni estar pegada
    puntosDia -= i * 3;                 // mejor pronto

    for (let t = abre; t + duracion <= cierra; t += 30) {
      if (ultima != null && t > ultima) break;   // ya no se dan citas a esa hora
      const minutosDesdeHoy = i * 24 * 60 + t;
      if (minutosDesdeHoy < desdeMin) continue;                 // muy pegado
      if (esViernes && t > corte) continue;        // viernes solo por la mañana
      if (franja === "manana" && t > corte) continue;
      if (franja === "tarde" && t <= corte) continue;
      if (chocaConBloqueo(bloqueos, fecha, t, t + duracion, doctora)) continue;

      // no encimarse con otra cita (el sillón es uno solo)
      const encima = delDia.some((c) => {
        const ini = min(c.hora), fin = ini + (Number(c.duracion_min) || 60);
        return t < fin && t + duracion > ini;
      });
      if (encima) continue;

      // pegada a una cita que ya existe: vale más, pero solo sirve para
      // terminar de llenar un día que todavía no llega al mínimo
      const pegada = empezado && delDia.some((c) => {
        const ini = min(c.hora), fin = ini + (Number(c.duracion_min) || 60);
        return fin === t || ini === t + duracion;
      });

      opciones.push({
        fecha, hora: hhmm(t), duracion,
        puntos: puntosDia + (pegada ? 25 : 0) - Math.floor(t / 60) * 0.1,
      });
    }
  }

  opciones.sort((a, b) => b.puntos - a.puntos || (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
  return { opciones, reglas, citas, bloqueos };
}

const conPalabras = (o) => ({
  ...o,
  cuando: `${fechaEnPalabras(o.fecha)} a las ${horaEnPalabras(o.hora)}`,
});

/* ── QUÉ SE LE ENSEÑA A UN PACIENTE ──────────────────────────────
   Nunca la agenda. Una opción por día, en días distintos y en distinta
   parte del día, para que nadie note qué tan libre está la semana:

   · el día que ya tiene pacientes suyos: pegado a sus citas, sin dejar
     huecos ni regarlas de 9 a 6;
   · el día vacío: una sola hora, rotando mañana, medio día y tarde;
   · el día que ya llegó a su mínimo de pacientes no se ofrece;
   · el viernes, sólo si no hay de otra. */
const CERCA = 120;
const parteDe = (t) => (t < 12 * 60 ? "manana" : t < 14 * 60 ? "medio" : "tarde");
const CENTRO = { manana: 10 * 60, medio: 12 * 60, tarde: 15 * 60 };
const clave = (o) => `${o.fecha}|${String(o.hora).slice(0, 5)}`;

async function porDias({ duracion = null, doctora = "itzel", franja = "cualquiera", fuera = [], sinDias = [] } = {}) {
  const { opciones, reglas, citas, bloqueos } = await candidatos({ duracion, doctora, franja });
  const dura = Number(duracion) || Number(reglas.duracion_default_min) || 120;
  const no = new Set(fuera.map(clave));
  const dias = new Map();
  for (const o of opciones) {
    if (no.has(clave(o)) || sinDias.includes(o.fecha)) continue;
    if (!dias.has(o.fecha)) dias.set(o.fecha, []);
    dias.get(o.fecha).push({ ...o, t: min(o.hora) });
  }
  /* la comida no cierra la agenda, pero se evita si hay de dónde */
  const comida = (fecha, t) => bloqueos.some((b) => b.duro === false && !b.todo_el_dia && b.hora_ini && b.hora_fin &&
    (!b.doctora || b.doctora === doctora) && (b.fecha ? b.fecha === fecha : b.dia_semana == null || Number(b.dia_semana) === diaSemana(fecha)) &&
    t < min(b.hora_fin) && t + dura > min(b.hora_ini));

  const salen = [];
  for (const [fecha, todas] of dias) {
    const suyas = citas.filter((c) => c.fecha === fecha && (c.doctora || "itzel") === doctora);
    if (suyas.length >= Number(reglas.min_citas_dia || 3)) continue;
    const sinComer = todas.filter((o) => !comida(fecha, o.t));
    let l = sinComer.length ? sinComer : todas;
    if (suyas.length) {
      const hueco = (t) => Math.min(...suyas.map((c) => {
        const ini = min(c.hora), fin = ini + (Number(c.duracion_min) || 60);
        return t >= fin ? t - fin : ini - (t + dura);
      }));
      l = l.map((o) => ({ ...o, hueco: hueco(o.t) })).filter((o) => o.hueco <= CERCA).sort((a, b) => a.hueco - b.hueco || b.t - a.t);
      if (!l.length) continue;
    }
    salen.push({ fecha, empezado: suyas.length > 0, viernes: diaSemana(fecha) === 5, l });
  }
  return { dias: salen.sort((a, b) => a.fecha.localeCompare(b.fecha)), dura };
}

/* Dentro de una parte del día, a la hora en punto y variando un poco:
   todos los días a las 10:00 se lee a máquina. */
function deParte(dia, parte) {
  const l = dia.l.filter((o) => parteDe(o.t) === parte);
  const enPunto = l.filter((o) => o.t % 60 === 0);
  const buenas = (enPunto.length ? enPunto : l).sort((a, b) => Math.abs(a.t - CENTRO[parte]) - Math.abs(b.t - CENTRO[parte]) || a.t - b.t);
  return buenas[(Number(dia.fecha.slice(8)) + 1) % 2] || buenas[0] || null;
}
const limpia = ({ fecha, hora, duracion, puntos }) => conPalabras({ fecha, hora, duracion, puntos });

/** Una opción por día. `yaVistos` son días que ya se le ofrecieron: van
 *  al final, para que "otras opciones" sean de verdad otras. */
export async function repartidos({ cuantos = 3, yaVistos = [], ...args } = {}) {
  const { dias } = await porDias(args);
  const orden = [...dias].sort((a, b) =>
    (a.viernes - b.viernes) || (yaVistos.includes(a.fecha) - yaVistos.includes(b.fecha)) ||
    (b.empezado - a.empezado) || a.fecha.localeCompare(b.fecha));
  const elegidos = orden.slice(0, Math.max(1, cuantos)).sort((a, b) => a.fecha.localeCompare(b.fecha));

  let usadas = new Set(elegidos.filter((d) => d.empezado).map((d) => parteDe(d.l[0].t)));
  const salen = [];
  for (const d of elegidos) {
    if (d.empezado) { salen.push(d.l[0]); continue; }
    const hay = ["manana", "medio", "tarde"].filter((p) => deParte(d, p));
    let p = hay.find((x) => !usadas.has(x));
    if (!p) { usadas = new Set(); p = hay.find((x) => x !== parteDe(salen.at(-1)?.t ?? -1)) || hay[0]; }
    usadas.add(p);
    salen.push(deParte(d, p));
  }
  return salen.filter(Boolean).map(limpia);
}

/** Pidió un día en especial: dos horas, y ya. */
export async function deUnDia({ fecha, ...args }) {
  const { dias, dura } = await porDias(args);
  const d = dias.find((x) => x.fecha === fecha);
  if (!d) return [];
  const una = d.empezado ? d.l[0] : deParte(d, "manana") || deParte(d, "medio") || deParte(d, "tarde");
  const resto = d.l.filter((o) => Math.abs(o.t - una.t) >= dura);
  const dos = d.empezado ? resto[0]
    : ["tarde", "medio", "manana"].map((p) => deParte({ ...d, l: resto }, p)).find(Boolean);
  return [una, dos].filter(Boolean).sort((a, b) => a.t - b.t).map(limpia);
}

/** ¿Esa hora exacta está libre Y conviene? */
export async function conviene({ fecha, hora, ...args }) {
  const { dias } = await porDias(args);
  const o = dias.find((x) => x.fecha === fecha)?.l.find((x) => x.hora === hora);
  return o ? limpia(o) : null;
}

/** Los días de la página de citas, con la misma regla que Isabella. */
export async function porDia({ maxDias = 8, ...args } = {}) {
  const l = await repartidos({ ...args, cuantos: maxDias });
  return l.map((o) => ({ fecha: o.fecha, dia_txt: fechaEnPalabras(o.fecha), horas: [o] }));
}

export async function sigueLibre({ fecha, hora, duracion = null, doctora = "itzel" }) {
  const { reglas, bloqueos } = await cargar();
  /* Sin duracion se usaba una hora. El default de la doctora son dos:
     con 60 esta comprobacion daba por libre un hueco donde la cita no
     cabia, y el sillon quedaba encimado con la de despues. */
  duracion = Number(duracion) || Number(reglas.duracion_default_min) || 120;
  const t = min(hora);

  /* El horario del DIA, no uno global. El sabado abre y cierra a otra
     hora y da su ultima cita a las 2, y esto no lo miraba: usaba
     hora_ini y hora_fin de entre semana. Resultado: el calendario
     ofrecia las 8:00 del sabado -que son validas- y al apartarlas esta
     comprobacion las rechazaba, y el paciente leia "ese horario ya se
     ocupo" sobre un horario que estaba libre.

     Las dos vistas tienen que medir con la misma regla o el calendario
     promete cosas que el apartado no cumple. */
  const horario = horarioDe(fecha, reglas);
  if (!horario) return false;                        // domingo
  if (t < horario.abre || t + duracion > horario.cierra) return false;
  if (horario.ultima != null && t > horario.ultima) return false;
  if (chocaConBloqueo(bloqueos, fecha, t, t + duracion, doctora)) return false;
  const delDia = await sbGet(
    "citas_v2",
    `fecha=eq.${fecha}&estado=in.(pendiente,confirmada,apartada)&limit=50`
  );
  if (delDia.length >= Number(reglas.tope_citas_dia || 5)) return false;
  return !delDia.some((c) => {
    const ini = min(c.hora), fin = ini + (Number(c.duracion_min) || 60);
    return t < fin && t + duracion > ini;
  });
}

/**
 * Aparta la cita. Queda SIEMPRE como pendiente: nadie se cita solo sin que
 * la doctora lo vea. Devuelve { cita, pagaAnticipo, aprobar }.
 */
export async function apartar({
  fecha, hora, duracion = null, doctora = "itzel",
  nombre, telefono, pacienteId = null, tratamiento = "", conocido = false,
  /* Cual de los tipos de cita es. No se guardaba, y sin esto la
     pantalla de "ya pagaste" no puede decir de que era la cita: salia
     "Por definir" despues de cobrarle. */
  tipoId = null,
  /* De donde salio la cita. No es un detalle: la doctora necesita
     saber si la persona escogio sola en la pagina o si Isabella le
     dio opciones por WhatsApp, porque son dos conversaciones
     distintas y se atienden distinto. Antes todo decia WhatsApp. */
  origen = "pagina",
  en = false,
  motivo = "",
}) {
  const { reglas } = await cargar();
  /* Se normaliza ANTES de usarla: mas abajo se guarda tal cual en
     duracion_min, y sin esto la cita se apartaba con duracion nula. */
  const duracionPedida = duracion;
  duracion = Number(duracion) || Number(reglas.duracion_default_min) || 120;

  /* El tipo de cita, que es donde vive la verdad: su duracion, su
     anticipo y su liga fija si la hay. */
  let tipo = null;
  if (tipoId) {
    try {
      const { tiposDeCita, citaDePrueba } = await import("./tipos.mjs");
      tipo = String(tipoId).startsWith("g:") ? await (await import("./grupos.mjs")).tipoDeGrupo(tipoId, en)
        : tipoId === "prueba" ? citaDePrueba() : (await tiposDeCita(en)).find((x) => String(x.clave) === String(tipoId)) || null;
    } catch (e) {
      console.error("No pude leer el tipo", tipoId, "-", e.message);
    }
  }
  /* Una limpieza son 60 minutos, no los 120 de default. Isabella
     decia "dura unas 2 horas" porque su herramienta le dice que
     cualquier tratamiento son 120: el tipo manda sobre eso, salvo
     que a ella le hayan pedido otra duracion a proposito. */
  if (tipo?.duracion_min && !Number(duracionPedida)) {
    duracion = Number(tipo.duracion_min) + Math.max(0, Number(tipo.limpiar_min) || 0);
  }

  /* el hueco se comprueba ya con la duracion buena: con la de
     default se apartaban dos horas para algo de una */
  if (!(await sigueLibre({ fecha, hora, duracion, doctora }))) {
    const e = new Error("Ese horario ya se ocupó");
    e.ocupado = true;
    throw e;
  }
  /* Todos pagan, tambien los que ya vienen: lo que cambia es cuanto. */
  const pagaAnticipo = true;

  /* El monto sale del mismo tipo que usa la pagina: asi el anticipo
     de WhatsApp y el de la pagina son el mismo numero. */
  let montoAnticipo = 0, monedaAnticipo = "MXN", ligaPago = null, refPago = null, reservaMin = 30;
  if (pagaAnticipo && tipo) {
    montoAnticipo = Math.round((Number(tipo.anticipo) || 0) * 100) / 100;
    monedaAnticipo = tipo.moneda || "MXN";
  }

  /* ── SI AGENDAN, SE LES ABRE EXPEDIENTE ───────────────────────
     Quien escribe por primera vez no tiene expediente todavia -es
     obvio: la doctora no la conoce-. Pero en cuanto AGENDA deja de
     ser un contacto y es una paciente, y su cita tiene que quedar
     colgada de un expediente para que aparezca en su ficha, en su
     historial y en todo lo que el portal arma por paciente_id.

     Antes esto se guardaba con paciente_id en null: la cita quedaba
     suelta, con el nombre escrito a mano y nada mas, y la doctora
     tenia que capturar el expediente despues. Ahora se abre aqui, con
     lo unico que se tiene por WhatsApp -nombre y telefono-, y queda
     marcado de donde salio para que ella lo complete cuando llegue.

     Si la creacion falla, la cita se aparta de todos modos: vale mas
     una cita sin expediente que perder la cita. */
  if (!pacienteId && nombre) {
    try {
      const partes = String(nombre).trim().split(/\s+/);
      const base = {
        nombre: partes[0] || String(nombre).trim(),
        apellidos: partes.slice(1).join(" "),
        telefono,
      };
      let abierto;
      try {
        abierto = await sbPost("pacientes_v2", {
          ...base,
          origen: "whatsapp",
          notas: "Expediente abierto solo al agendar por WhatsApp: faltan sus datos.",
        });
      } catch (e) {
        /* si la tabla no tiene esas columnas, se abre con lo minimo:
           nombre y telefono bastan para que la cita quede colgada */
        console.error("Expediente completo falló, voy con lo mínimo:", e.message);
        abierto = await sbPost("pacientes_v2", base);
      }
      const id = Array.isArray(abierto) ? abierto[0]?.id : abierto?.id;
      if (id) pacienteId = id;
    } catch (e) {
      console.error("No pude abrirle expediente a", nombre, "-", e.message);
    }
  }

  const cuerpo = {
    nombre, telefono,
    paciente_id: pacienteId,
    fecha, hora,
    tratamiento: tratamiento || "Por definir",
    estado: "pendiente",
    duracion_min: duracion,
    doctora,
    creada_por: origen === "whatsapp" ? "whatsapp" : "pagina",
    requiere_aprobacion: Boolean(reglas.aprobar_antes),
    pago_requerido: pagaAnticipo,
    /* ── CUANTO ES EL ANTICIPO ────────────────────────────────
       Se apuntaba que SI habia que pagar anticipo, pero nunca
       cuanto: la cita quedaba con pago_monto en null. La pagina de
       citas si lo calculaba aparte; las de WhatsApp no, y en la
       agenda salian como "Anticipo $0".

       No es un detalle cosmetico: el seguimiento le dice al
       paciente "apartaste y no pagaste $0", y la liga de cobro
       saldria por cero. */
    ...(pagaAnticipo && montoAnticipo > 0
        ? { pago_monto: montoAnticipo, pago_moneda: monedaAnticipo, pago_estado: "por_enviar" }
        : {}),
    notas: (origen === "whatsapp" ? "Apartada por WhatsApp con Isabella" : "Apartada desde la pagina de citas") +
      (motivo ? `\nMotivo: ${String(motivo).slice(0, 300)}` : ""),
  };
  let cita;
  try {
    cita = await sbPost("citas_v2", cuerpo);
  } catch (e) {
    // si la base todavía no tiene las columnas nuevas, se guarda lo básico
    console.error("Guardado completo falló, voy con lo mínimo:", e.message);
    cita = await sbPost("citas_v2", {
      nombre, telefono, paciente_id: pacienteId, fecha, hora,
      tratamiento: tratamiento || "Por definir", estado: "pendiente",
      notas: origen === "whatsapp" ? "Apartada por WhatsApp con Isabella" : "Apartada desde la pagina de citas",
    });
  }
  /* ── LA LIGA DE PAGO ──────────────────────────────────────
     Solo la creaba la pagina de citas. Las de WhatsApp quedaban con
     pago_requerido y sin liga: Isabella le decia a la persona "la
     doctora te manda la liga de pago" y nadie se la mandaba nunca.

     Primero la liga fija que ella dejo puesta para ese tipo; la de
     la API solo si no hay, porque esa trae la cita adentro y cuando
     Clip avise del pago se sabe de quien fue. */
  const unaCita = Array.isArray(cita) ? cita[0] : cita;
  /* La pagina (agendar.mjs) hace su propia liga: sin esto salian dos. */
  if (origen === "whatsapp" && pagaAnticipo && montoAnticipo > 0 && unaCita?.id) {
    ligaPago = tipo?.liga || null;
    if (!ligaPago) {
      try {
        const { ligaDeClip } = await import("./clip.mjs");
        const hecha = await ligaDeClip({
          monto: montoAnticipo,
          moneda: monedaAnticipo,
          concepto: `${tipo?.nombre || "Cita"} · ${nombre}`.slice(0, 250),
          citaId: unaCita.id,
        });
        ligaPago = hecha?.url || null;
        refPago = hecha?.id || null;
      } catch (e) {
        console.error("No pude hacer la liga de pago:", e.message);
      }
    }
    if (ligaPago) {
      const { config_ } = await import("./tipos.mjs");
      reservaMin = Number(await config_("minutos_apartado", 30)) || 30;
      try {
        await sbPatch("citas_v2", `id=eq.${unaCita.id}`, {
          pago_liga: ligaPago, pago_estado: "pendiente",
          ...(refPago ? { pago_ref: refPago } : {}),
          /* se le dice que su horario queda reservado media hora, asi que
             tiene que ser cierto: seguimiento.mjs lo libera */
          apartada_hasta: new Date(Date.now() + reservaMin * 60000).toISOString(),
        });
      } catch (e) {
        console.error("No pude guardar la liga en la cita:", e.message);
      }
    }
  }

  return {
    cita, pagaAnticipo, aprobar: Boolean(reglas.aprobar_antes),
    anticipo: montoAnticipo, moneda: monedaAnticipo, liga: ligaPago, reservaMin,
  };
}

/** Citas que les toca recordatorio o que ya se pasaron del límite */
export async function citasParaRevisar(dias = 3) {
  const hoy = hoyISO();
  return sbGet(
    "citas_v2",
    `fecha=gte.${hoy}&fecha=lte.${sumaDias(hoy, dias)}&estado=in.(pendiente,confirmada)&order=fecha.asc,hora.asc&limit=200`
  );
}
