/* ═══════════════════════════════════════════════════════════════════
   PARA QUÉ SE PUEDE AGENDAR, Y CUÁNTO CUESTA

   Esto vivía dentro del endpoint de la página, así que Isabella no
   podía leerlo: ella traía los precios escritos a mano en su prompt y
   se quedaron viejos. Llegó a decir que la valoración eran 28 dólares
   —de un tipo de cambio de 10.70— mientras la página cobraba 17, y que
   el anticipo era del 50% cuando ya todos pagan completo.

   Ahora las dos leen de aquí. Un precio se cambia en el catálogo y se
   mueve en la página y en WhatsApp a la vez, o no se mueve en ninguna.
   ═══════════════════════════════════════════════════════════════════ */

import * as agenda from "./agenda.mjs";

export const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/* El precio en dólares sale del de pesos al tipo de cambio, al dólar
   entero de arriba. Entero porque si no hay que andar batallando con
   centavos, y hacia arriba para que nunca quede por debajo de la
   conversión. Al t.c. 18: $300 → 17, $200 → 12, $800 → 45. */
const enDolares = (pesos, cambio) => {
  const p = Number(pesos), c = Number(cambio);
  if (!(p > 0) || !(c > 0)) return null;
  return Math.ceil(p / c);
};

/** Un valor de config_v2 con su respaldo. */
export async function config_(clave, siNoEsta) {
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
  { clave: "valoracion", clase: "primera", nombre: "Valoración (primera vez)", nombre_en: "First visit consultation", duracion_min: 45, limpiar_min: 15, precio: 300 },
  { clave: "revision", clase: "seguimiento", nombre: "Consulta de revisión", nombre_en: "Follow-up visit", duracion_min: 45, precio: 200 },
  { clave: "limpieza", clase: "limpieza", nombre: "Limpieza", nombre_en: "Dental cleaning", duracion_min: 60, precio: 599 },
];

/* ── POR AHORA SOLO HAY TRES CITAS ────────────────────────────────
   Primera vez, seguimiento y la limpieza en promocion. Decision de la
   doctora (dic 2026): no se avanza con otras hasta que estas queden.
   El precio y la duracion siguen saliendo de su base; aqui solo se
   decide cual es cual. */
export function claseDe(nombre) {
  const n = String(nombre || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  /* la de la doctora, para probar el cobro completo con $1 */
  if (/\bprueba\b/.test(n)) return "prueba";
  if (!n || /especialista|specialist|virtual|paquete|package|profunda|deep/.test(n)) return null;
  if (/limpieza|profilaxis|cleaning/.test(n)) return "limpieza";
  if (/valoracion|primera (vez|visita)|diagnostico|first|check-?up/.test(n)) return "primera";
  /* el control mensual de ortodoncia no es la consulta de $200: tiene
     su propio costo en el plan */
  if (/revision|seguimiento|control|follow/.test(n))
    return /ortodon|bracket|alineador|retenedor/.test(n) ? null : "seguimiento";
  if (/consult/.test(n)) return "primera";
  return null;
}

/* Cuanto se aparta de verdad: lo que dura con el paciente mas lo que la
   doctora necesita para limpiar. Al paciente solo se le dice lo que dura
   (duracion_min); el hueco de la agenda siempre sale de aqui. */
export const minutosQueAparta = (t) =>
  t && Number(t.duracion_min) ? Number(t.duracion_min) + Math.max(0, Number(t.limpiar_min) || 0) : null;

/* La cita de prueba no se le ensena a nadie: ni en la pagina ni en la
   lista de Isabella. Solo sale si se pide por su nombre. */
export const citaDePrueba = () => ({
  clave: "prueba", clase: "prueba", nombre: "Cita de prueba", nombre_en: "Test appointment",
  duracion_min: 15, precio: 1, anticipo: 1, anticipo_pct: 100, franja: null,
  moneda: "MXN", descripcion: "", etiqueta: "", liga: null,
});

function lasTres(lista, en, cambio) {
  return TIPOS_DE_RESPALDO.map((r) => {
    const suya = lista.find((t) => claseDe(t.nombre) === r.clase && t.precio > 0);
    if (suya) return { ...suya, clase: r.clase };
    const precio = en ? enDolares(r.precio, cambio) : r.precio;
    return { ...r, precio, anticipo: precio, anticipo_pct: 100, franja: null,
             moneda: en ? "USD" : "MXN", descripcion: "", etiqueta: "", liga: null };
  });
}

/* ── la política de cambios y faltas ──────────────────────────────
   Vivía escrita en la página y en ningún otro lado: ni los correos ni
   Isabella la mencionaban, así que el paciente la leía una vez al
   pagar y nunca más. Ahora sale de aquí y la usan los tres.

   El texto vive en config_v2 para que se pueda cambiar sin tocar
   código; lo de abajo es lo que dice si nadie lo ha cambiado.

   Lo que decidió la doctora: el pago se respeta UNA vez si avisan
   tarde, y se pierde si no avisan. No hay cuota extra por faltar
   porque ya todos pagan por adelantado: el anticipo es la cuota. */
const POLITICA_ES =
  "El pago se abona al costo de tu visita. Puedes cambiar tu cita avisando con 24 horas de anticipación. " +
  "Si avisas con menos de 24 horas, te respetamos lo pagado para una nueva cita, por única vez. " +
  "Si no asistes y no avisas, el pago no se devuelve.";

const POLITICA_EN =
  "Your payment goes toward the cost of your visit. You can reschedule with 24 hours' notice. " +
  "With less than 24 hours' notice we'll honor your payment for one new appointment, once only. " +
  "If you don't show up and don't let us know, the payment isn't refunded.";

export async function politicaDeCitas(en = false) {
  const guardada = await config_(en ? "politica_en" : "politica_es", "");
  return String(guardada || "").trim() || (en ? POLITICA_EN : POLITICA_ES);
}

export async function tiposDeCita(en = false) {
  let dela = [];
  try {
    dela = await agenda.sbGet("agenda_tipos_v2", "activo=is.true&order=orden&select=*");
  } catch {
    /* sin tabla se usan los de respaldo */
  }
  const pct = Number(await config_("anticipo_pct", 50)) || 50;
  /* El mismo renglón de config_v2 que usan el portal, el reparto y los
     gastos. Se mueve ahí y se mueve en todos lados a la vez. */
  const cambio = Number(await config_("tipo_cambio", 18)) || 18;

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
    /* ── el catálogo manda ──────────────────────────────────────
       Los precios estaban duplicados: el catálogo del portal por un
       lado y precios_tipos por otro. En cuanto se movía uno, el otro
       mentía — y el plan de tratamiento usa el catálogo, así que la
       autoagenda podía ofrecer un precio y el Plan A decir otro.

       Ahora, si el tipo de cita trae catalogo_id, el precio en pesos
       y la duración salen del catálogo. El de dólares no se guarda en
       ningún lado: sale de los pesos al tipo de cambio. precios_tipos
       se queda nada más de respaldo para los tipos que no estén
       ligados a nada. */
    const idsCat = [...new Set(dela.map((t) => t.catalogo_id).filter(Boolean))];
    const cat = {};
    if (idsCat.length) {
      try {
        const filas = await agenda.sbGet(
          "catalogo_tratamientos",
          `id=in.(${idsCat.join(",")})&select=id,nombre,precio,minutos`
        );
        for (const f of filas) cat[f.id] = f;
      } catch (e) {
        /* si el catálogo no responde, se sigue con precios_tipos en
           vez de dejar la página sin precios */
        console.error("No pude leer el catálogo:", e.message);
      }
    }

    const porDefecto = (n) =>
      /valoraci|consulta|revisi|limpieza/i.test(String(n || ""));

    const out = [];
    for (const t of dela) {
      const nom = String(t.nombre || "");
      const sale = publicos.length
        ? publicos.includes(nom.toLowerCase())
        : porDefecto(nom);
      /* las tres pasan aunque falten en tipos_publicos */
      if (claseDe(nom) === "prueba" || (!sale && !claseDe(nom))) continue;
      const delCat = cat[t.catalogo_id] || null;
      /* El catálogo trae el precio NORMAL. Una promoción es temporal
         y no vive ahí: va en precio_promo del tipo de cita y gana
         mientras esté puesta. Se borra ese campo y vuelve solo el
         precio del catálogo, sin tocar nada más. */
      const promo = t.precio_promo == null ? null : r2(t.precio_promo);
      const precio = r2(promo ?? delCat?.precio ?? precios[nom] ?? 0);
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
      /* El dólar no es un precio aparte: es el de pesos al tipo de
         cambio del día, igual que en el portal y en el reparto. Se
         deja poner uno a mano por si alguna vez hace falta, pero si
         no, sale solo y nunca se queda viejo. */
      const usd = t.precio_usd != null ? r2(t.precio_usd) : enDolares(precio, cambio);
      const precioIdioma = en ? (usd ?? 0) : precio;
      const monedaIdioma = en ? "USD" : "MXN";

      /* Cuánto se cobra por adelantado. Cada tipo puede traer el suyo:
         las consultas se pagan completas y la limpieza a la mitad. Si
         el tipo no dice nada, manda el general de Configuración. */
      const pctTipo = t.anticipo_pct == null ? pct : Number(t.anticipo_pct);

      /* ── el abono, en pesos o en porcentaje ──────────────────
         Hay cobros que se piensan como monto, no como fracción: la
         revisión con especialista cuesta $1,500 y se aparta con $500.
         Eso en porcentaje es 33.33% y sale $499.95, que es justo el
         medio peso chambón que ya se evitaba más abajo. Si el tipo
         trae anticipo_fijo, ése manda; si no, se usa el porcentaje
         como siempre.

         En dólares el fijo se convierte al mismo tipo de cambio, para
         que no haya que capturar dos abonos distintos y que uno se
         quede viejo. */
      const fijoMXN = t.anticipo_fijo == null ? null : Number(t.anticipo_fijo);
      const fijoIdioma = fijoMXN == null || !(fijoMXN > 0)
        ? null
        : (en ? enDolares(fijoMXN, cambio) : r2(fijoMXN));
      /* Nunca se cobra de abono más que el precio: si alguien pone un
         fijo de 500 en algo de 300, se cobra el precio completo. */
      const abono = fijoIdioma == null
        ? Math.round((precioIdioma * pctTipo) / 100)
        : Math.min(fijoIdioma, precioIdioma);

      out.push({
        clave: String(t.id),
        nombre: nom,
        nombre_en: t.nombre_en || nom,
        descripcion: (en ? t.descripcion_en : t.descripcion) || t.descripcion || "",
        /* Una etiqueta corta para la tarjeta, tipo "Promoción · tiempo
           limitado". Se pone y se quita desde la base, sin tocar código. */
        etiqueta: (en ? t.etiqueta_en : t.etiqueta) || t.etiqueta || "",
        /* La duración también sale del catálogo si está ligada: así
           el tiempo que aparta la autoagenda es el mismo que tiene el
           tratamiento en el portal. */
        duracion_min: Number(t.duracion_min) || Number(delCat?.minutos) || 60,
        limpiar_min: Math.max(0, Number(t.limpiar_min) || 0),
        franja: t.franja || null,
        precio: precioIdioma,
        /* Se redondea a unidades: la mitad de 599 da 299.5, y cobrarle
           medio peso a alguien se ve a chambón. */
        anticipo: liga && montoLiga ? montoLiga : abono,
        anticipo_pct: pctTipo,
        moneda: liga && montoLiga ? moneda : monedaIdioma,
        liga: liga || null,
      });
    }
    return lasTres(out, en, cambio);
  }

  return lasTres([], en, cambio);
}
