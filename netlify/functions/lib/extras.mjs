/* ═══════════════════════════════════════════════════════════════════
   LO QUE LE FALTABA A ISABELLA

   El portal tiene trece secciones. Isabella alcanzaba seis: agenda,
   pacientes, plan, dinero, seguros y expediente. Las otras siete se
   quedaban del otro lado, y por eso la doctora se tenía que meter al
   portal para cosas de un minuto.

   Aquí están esas siete: el CRM, el catálogo, los gastos, la
   ortodoncia y lo del reparto con Karina.

   Se hizo aparte de doctora.mjs a propósito: ese archivo ya pesa
   1,400 líneas y mezclar todo ahí lo vuelve imposible de revisar.
   ═══════════════════════════════════════════════════════════════════ */

import { sbGet, sbPost, sbPatch, hoyISO, nombreDe, fechaEnPalabras } from "./agenda.mjs";

/* ── de uso común ─────────────────────────────────────────────── */

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const pesos = (n) => "$" + r2(n).toLocaleString("es-MX", { minimumFractionDigits: 2 });

/** Un valor de config_v2, con su respaldo si no está. */
async function config(clave, siNoEsta = null) {
  try {
    const r = await sbGet("config_v2", `key=eq.${encodeURIComponent(clave)}&select=value`);
    const v = r[0]?.value;
    return v === undefined || v === null || v === "" ? siNoEsta : v;
  } catch {
    return siNoEsta;
  }
}

/** Meses completos desde una fecha. null si no hay fecha. */
function mesesDesde(iso) {
  if (!iso) return null;
  const d = new Date(String(iso).slice(0, 10) + "T12:00:00");
  if (isNaN(d)) return null;
  return Math.floor((Date.now() - d.getTime()) / (30.44 * 86400000));
}

/** Días que faltan para una fecha. Negativo si ya pasó. */
function diasPara(iso) {
  if (!iso) return null;
  const d = new Date(String(iso).slice(0, 10) + "T12:00:00");
  if (isNaN(d)) return null;
  return Math.round((d.getTime() - Date.now()) / 86400000);
}

/* Buscar un paciente lo hace doctora.mjs, que ya sabe desempatar
   nombres parecidos y lleva meses funcionando. Se recibe prestada en
   vez de escribir una segunda búsqueda que se comporte distinto. */
let _unPaciente = null;

/** Devuelve {uno} o {varios} para preguntar, o {error}. */
async function buscaUno(texto) {
  const q = String(texto || "").trim();
  if (!q) return { error: "Falta el nombre del paciente." };
  if (!_unPaciente) return { error: "No puedo buscar pacientes ahorita." };
  const r = await _unPaciente(q);
  if (r.error) return { error: r.error };
  if (r.varios) return { varios: r.varios };
  return { uno: r.paciente };
}

/* ═══════════════════════════════════════════════════════════════════
   LAS HERRAMIENTAS
   ═══════════════════════════════════════════════════════════════════ */

export const TOOLS_EXTRA = [
  /* ── CRM ── */
  {
    name: "a_quien_le_escribo",
    description:
      "La lista de a quién vale la pena escribirle hoy y por qué: los que llevan meses sin venir, los que cumplen años, los que tienen saldo a favor por vencerse y los recién capturados que nunca han recibido un mensaje. Ya deja fuera a los que tienen cita próxima, a los que descansan y a los que ya se les escribió hace poco.",
    input_schema: {
      type: "object",
      properties: {
        cuantos: { type: "number", description: "Cuántos devolver. Por defecto 15." },
      },
    },
  },
  {
    name: "ya_le_escribi",
    description:
      "Deja apuntado que ya se le escribió a un paciente del CRM, con lo que contestó. Úsala después de mandarle algo, para que no vuelva a salir en la lista.",
    input_schema: {
      type: "object",
      properties: {
        paciente: { type: "string", description: "Nombre del paciente" },
        resultado: {
          type: "string",
          description:
            "contesto, agendo, no_contesto, no_interesa o dato_malo (número equivocado)",
        },
        nota: { type: "string", description: "Lo que haya que recordar de esa plática" },
      },
      required: ["paciente"],
    },
  },
  {
    name: "no_molestar",
    description:
      "Deja descansar a un paciente del CRM un tiempo, o lo da de baja de la lista. Su expediente NO se toca: sigue siendo paciente, nada más deja de salir en el CRM.",
    input_schema: {
      type: "object",
      properties: {
        paciente: { type: "string" },
        meses: { type: "number", description: "Cuántos meses descansa. Si no dice, 3." },
        baja: {
          type: "string",
          description:
            "Para darlo de baja en vez de descansar: mudanza, otro_dent, no_quiere, fallecio u otro",
        },
      },
      required: ["paciente"],
    },
  },
  {
    name: "plantillas",
    description:
      "Los textos que la doctora ya tiene guardados para escribirle a los pacientes. Si le pide 'el de recordar limpieza', búscalo aquí en vez de inventarlo.",
    input_schema: {
      type: "object",
      properties: { busca: { type: "string", description: "Palabra para filtrar" } },
    },
  },
  {
    name: "familia_de",
    description:
      "Quiénes más de la misma familia son pacientes. Sirve para escribirle a la mamá por los niños, o para saber a quién más le toca limpieza.",
    input_schema: {
      type: "object",
      properties: { paciente: { type: "string" } },
      required: ["paciente"],
    },
  },

  /* ── catálogo ── */
  {
    name: "catalogo",
    description:
      "Busca tratamientos del catálogo con su precio, su código CDT y cuánto duran. Úsala antes de cotizar o de meter algo al plan, para no inventar precios.",
    input_schema: {
      type: "object",
      properties: { busca: { type: "string", description: "Nombre, código o categoría" } },
    },
  },
  {
    name: "guardar_tratamiento",
    description:
      "Agrega un tratamiento al catálogo o le corrige el precio. Si el tratamiento ya existe se actualiza; si no, se crea. Para cambiar un precio basta con el nombre y el precio nuevo.",
    input_schema: {
      type: "object",
      properties: {
        nombre: { type: "string" },
        precio: { type: "number", description: "En pesos" },
        precio_usd: { type: "number", description: "Solo si te lo dieron en dólares: se guarda convertido a pesos, porque el catálogo lleva pesos" },
        codigo_cdt: { type: "string" },
        categoria: { type: "string" },
        minutos: { type: "number", description: "Cuánto dura" },
        costo_lab: { type: "number", description: "Lo que cobra el laboratorio" },
      },
      required: ["nombre"],
    },
  },

  /* ── gastos ── */
  {
    name: "registrar_gasto",
    description:
      "Apunta un gasto del consultorio: lo que se pagó, a quién y de qué. Para insumos usa la herramienta de insumos; esta es para todo lo demás (renta, laboratorio, luz, publicidad, material).",
    input_schema: {
      type: "object",
      properties: {
        concepto: { type: "string" },
        monto: { type: "number" },
        categoria: { type: "string", description: "laboratorio, renta, publicidad, material, otro" },
        proveedor: { type: "string" },
        fecha: { type: "string", description: "Si no dice, hoy" },
        moneda: { type: "string", description: "MXN o USD. Por defecto MXN." },
        pagado: { type: "boolean", description: "Si ya se pagó. Por defecto sí." },
      },
      required: ["concepto", "monto"],
    },
  },
  {
    name: "gastos_del_mes",
    description: "Cuánto se ha gastado en un mes y en qué, de mayor a menor.",
    input_schema: {
      type: "object",
      properties: { mes: { type: "string", description: "AAAA-MM. Si no dice, este mes." } },
    },
  },

  /* ── ortodoncia ── */
  {
    name: "ortodoncia",
    description:
      "Los casos de ortodoncia: quién trae brackets, cuánto lleva pagado, a quién le toca ajuste y quién lleva mucho sin venir a su ajuste.",
    input_schema: {
      type: "object",
      properties: {
        paciente: { type: "string", description: "Para ver un caso en particular" },
        solo_pendientes: {
          type: "boolean",
          description: "Solo los que deben ajuste o llevan mucho sin venir",
        },
      },
    },
  },
  {
    name: "cobrar_ajuste",
    description:
      "Registra el cobro del ajuste mensual de ortodoncia de un paciente. El pago queda colgado de su caso de ortodoncia, no del plan general.",
    input_schema: {
      type: "object",
      properties: {
        paciente: { type: "string" },
        monto: { type: "number", description: "Si no dice, el que tiene puesto su caso" },
        metodo: { type: "string", description: "Efectivo, tarjeta, transferencia…" },
        fecha: { type: "string", description: "Si no dice, hoy" },
      },
      required: ["paciente"],
    },
  },

  /* ── lo que llevan en conjunto ── */
  {
    name: "en_conjunto",
    description:
      "Los pacientes que lleva junto con otra doctora (Karina, Valeria) y cómo va el reparto de ese trabajo.",
    input_schema: {
      type: "object",
      properties: {
        quien: { type: "string", description: "Karina, Valeria… Si no dice, todas." },
        mes: { type: "string", description: "AAAA-MM. Si no dice, este mes." },
      },
    },
  },
];

/* ═══════════════════════════════════════════════════════════════════
   LO QUE HACE CADA UNA
   Devuelve null si el nombre no es de aquí, para que doctora.mjs siga
   buscando en las suyas.
   ═══════════════════════════════════════════════════════════════════ */

export async function correExtra(nombre, a = {}, quien = null, ctx = {}) {
  const puede = (q) => !quien?.puede || quien.puede.includes(q);
  if (ctx.unPaciente) _unPaciente = ctx.unPaciente;

  /* ───────────────────────── CRM ───────────────────────── */

  if (nombre === "a_quien_le_escribo") {
    const tope = Math.min(Number(a.cuantos) || 15, 40);
    const avisoMeses = Number(await config("crm_meses_aviso", 6)) || 6;
    const descanso = Number(await config("crm_meses_descanso", 1)) || 1;
    const hoyI = hoyISO();

    const pacs = await sbGet("pacientes_v2", "select=*&limit=2000");
    /* quién ya tiene cita: a ese no se le molesta */
    const proximas = await sbGet(
      "citas_v2",
      `fecha=gte.${hoyI}&estado=neq.cancelada&select=paciente_id`
    );
    const yaViene = new Set(proximas.map((c) => String(c.paciente_id)));
    /* el saldo a favor vive en la póliza */
    const seg = await sbGet("seguros_v2", "select=paciente_id,credito_acum,credito_vence,moneda");
    const porPac = {};
    for (const s of seg) porPac[String(s.paciente_id)] = s;

    const hd = new Date();
    const mmH = hd.getMonth() + 1, ddH = hd.getDate();
    const lista = [];

    for (const p of pacs) {
      if (p.crm_estado === "archivado") continue;
      if (yaViene.has(String(p.id))) continue;
      if (p.crm_snooze_hasta && String(p.crm_snooze_hasta).slice(0, 10) > hoyI) continue;
      /* si ya se le escribió hace poco, descansa */
      if (p.crm_contacto_en) {
        const m = mesesDesde(p.crm_contacto_en);
        if (m != null && m < descanso) continue;
      }

      const motivos = [];
      let urge = false;

      /* cumpleaños */
      if (p.fecha_nacimiento) {
        const f = String(p.fecha_nacimiento).slice(0, 10).split("-");
        const m = +f[1], d = +f[2];
        if (m === mmH && d === ddH) { motivos.push("cumple años hoy"); urge = true; }
        else {
          let s = new Date(hd.getFullYear(), m - 1, d);
          if (s < hd) s = new Date(hd.getFullYear() + 1, m - 1, d);
          const dif = (s - hd) / 86400000;
          if (dif > 0 && dif <= 7) motivos.push("cumple años esta semana");
        }
      }

      /* tiempo sin venir */
      const sin = mesesDesde(p.ultima_visita);
      if (sin != null && sin >= avisoMeses) {
        motivos.push(`${sin} mes${sin === 1 ? "" : "es"} sin venir`);
        if (sin >= 12) urge = true;
      }

      /* saldo a favor por vencerse: el mejor pretexto para que vuelva */
      const s = porPac[String(p.id)];
      const saldo = r2(s?.credito_acum);
      const dias = s?.credito_vence ? diasPara(s.credito_vence) : null;
      if (saldo > 0.5 && dias != null && dias >= 0 && dias <= 45) {
        motivos.push(
          `tiene ${saldo.toLocaleString("en-US")} ${s.moneda || "USD"} a favor y se le vence en ${dias} día${dias === 1 ? "" : "s"}`
        );
        if (dias <= 21) urge = true;
      }

      /* capturado y nunca contactado */
      if (p.origen === "crm" && !p.crm_contacto_en)
        motivos.push("recién capturado, nunca se le ha escrito");

      if (!motivos.length) continue;
      lista.push({
        nombre: nombreDe(p),
        telefono: p.telefono || null,
        idioma: p.idioma || null,
        por_que: motivos,
        urge,
        ultima_visita: p.ultima_visita || null,
        intentos: p.crm_intentos || 0,
      });
    }

    lista.sort((x, y) => (y.urge ? 1 : 0) - (x.urge ? 1 : 0));
    if (!lista.length) return "Nadie por atender ahorita: el CRM está al día.";
    return {
      total: lista.length,
      urgentes: lista.filter((x) => x.urge).length,
      lista: lista.slice(0, tope),
      nota:
        lista.length > tope
          ? `Hay ${lista.length} en total; te muestro ${tope}.`
          : undefined,
    };
  }

  if (nombre === "ya_le_escribi") {
    const b = await buscaUno(a.paciente);
    if (b.error) return b.error;
    if (b.varios) return { pregunta: "¿Cuál de estos?", opciones: b.varios };
    const p = b.uno;
    const d = {
      crm_contacto_en: new Date().toISOString(),
      crm_intentos: (p.crm_intentos || 0) + 1,
    };
    if (a.resultado) d.crm_resultado = String(a.resultado).slice(0, 40);
    if (a.nota) d.crm_nota = String(a.nota).slice(0, 500);
    /* un número equivocado se marca para corregirlo, no se persigue más */
    if (a.resultado === "dato_malo") d.crm_dato_malo = "telefono";
    await sbPatch("pacientes_v2", `id=eq.${p.id}`, d);
    return { hecho: true, paciente: nombreDe(p), queda_como: a.resultado || "contactado" };
  }

  if (nombre === "no_molestar") {
    const b = await buscaUno(a.paciente);
    if (b.error) return b.error;
    if (b.varios) return { pregunta: "¿Cuál de estos?", opciones: b.varios };
    const p = b.uno;

    if (a.baja) {
      await sbPatch("pacientes_v2", `id=eq.${p.id}`, {
        crm_estado: "archivado",
        crm_motivo_baja: String(a.baja).slice(0, 40),
      });
      return {
        hecho: true,
        paciente: nombreDe(p),
        que_paso: "sale del CRM; su expediente queda igual",
      };
    }

    const meses = Number(a.meses) > 0 ? Number(a.meses) : 3;
    const h = new Date();
    h.setMonth(h.getMonth() + meses);
    const hasta = h.toISOString().slice(0, 10);
    await sbPatch("pacientes_v2", `id=eq.${p.id}`, { crm_snooze_hasta: hasta });
    return { hecho: true, paciente: nombreDe(p), descansa_hasta: fechaEnPalabras(hasta) };
  }

  if (nombre === "plantillas") {
    let q = "activa=eq.true&select=nombre,canal,asunto,cuerpo&order=orden.asc&limit=40";
    const l = await sbGet("crm_plantillas_v2", q);
    const busca = String(a.busca || "").toLowerCase().trim();
    const f = busca
      ? l.filter(
          (x) =>
            (x.nombre || "").toLowerCase().includes(busca) ||
            (x.cuerpo || "").toLowerCase().includes(busca)
        )
      : l;
    if (!f.length)
      return busca
        ? `No hay ninguna plantilla que hable de "${a.busca}".`
        : "Todavía no hay plantillas guardadas.";
    return { plantillas: f };
  }

  if (nombre === "familia_de") {
    const b = await buscaUno(a.paciente);
    if (b.error) return b.error;
    if (b.varios) return { pregunta: "¿Cuál de estos?", opciones: b.varios };
    const p = b.uno;
    if (!p.familia) return `${nombreDe(p)} no está marcado como parte de ninguna familia.`;
    const l = await sbGet(
      "pacientes_v2",
      `familia=eq.${encodeURIComponent(p.familia)}&select=nombre,apellidos,telefono,fecha_nacimiento,ultima_visita&limit=30`
    );
    return {
      familia: p.familia,
      son: l.map((x) => ({
        nombre: nombreDe(x),
        telefono: x.telefono || null,
        ultima_visita: x.ultima_visita || null,
        meses_sin_venir: mesesDesde(x.ultima_visita),
      })),
    };
  }

  /* ──────────────────────── catálogo ──────────────────────── */

  if (nombre === "catalogo") {
    const busca = String(a.busca || "").trim();
    let q = "activo=eq.true&select=id,nombre,codigo_cdt,categoria,precio,minutos,costo_lab&order=nombre.asc&limit=40";
    if (busca) {
      const e = encodeURIComponent(`%${busca}%`);
      q = `activo=eq.true&or=(nombre.ilike.${e},codigo_cdt.ilike.${e},categoria.ilike.${e})&select=id,nombre,codigo_cdt,categoria,precio,minutos,costo_lab&order=nombre.asc&limit=40`;
    }
    const l = await sbGet("catalogo_tratamientos", q);
    if (!l.length) return busca ? `No hay nada en el catálogo que se llame "${busca}".` : "El catálogo está vacío.";
    /* El precio en dólares no se guarda: sale del de pesos al tipo de
       cambio, al dólar entero de arriba. Así Isabella nunca cotiza un
       dólar viejo, ni uno que en realidad son pesos. */
    const cambio = Number(await config("tipo_cambio", 18)) || 18;
    return {
      tipo_cambio: cambio,
      tratamientos: l.map((x) => ({
        ...x,
        precio_usd: x.precio > 0 ? Math.ceil(Number(x.precio) / cambio) : null,
      })),
    };
  }

  if (nombre === "guardar_tratamiento") {
    if (!puede("catalogo") && quien?.puede) return "No tienes permiso para el catálogo.";
    const nom = String(a.nombre || "").trim();
    if (!nom) return "Falta el nombre del tratamiento.";
    const e = encodeURIComponent(`%${nom}%`);
    const hay = await sbGet(
      "catalogo_tratamientos",
      `nombre.ilike.${e}&select=id,nombre,precio&limit=4`
    );

    const d = {};
    if (a.precio != null) d.precio = r2(a.precio);
    /* El catálogo lleva pesos y nada más. Si el precio viene en dólares
       se convierte aquí: guardarlo en una columna aparte fue justo lo
       que hizo que una limpieza de $800 se viera como US$800. */
    if (d.precio == null && a.precio_usd != null) {
      const cambio = Number(await config("tipo_cambio", 18)) || 18;
      d.precio = r2(Number(a.precio_usd) * cambio);
    }
    if (a.codigo_cdt) d.codigo_cdt = String(a.codigo_cdt).trim().toUpperCase();
    if (a.categoria) d.categoria = String(a.categoria).trim();
    if (a.minutos != null) d.minutos = Math.round(Number(a.minutos));
    if (a.costo_lab != null) d.costo_lab = r2(a.costo_lab);

    /* Más de uno con ese nombre: no adivinar cuál corregir. */
    if (hay.length > 1)
      return {
        pregunta: "Hay varios con ese nombre, ¿cuál corrijo?",
        opciones: hay.map((x) => ({ nombre: x.nombre, precio: x.precio })),
      };

    if (hay.length === 1) {
      if (!Object.keys(d).length) return "Ese tratamiento ya existe y no me dijiste qué cambiarle.";
      await sbPatch("catalogo_tratamientos", `id=eq.${hay[0].id}`, d);
      return {
        hecho: true,
        que_paso: "se corrigió el que ya existía",
        tratamiento: hay[0].nombre,
        antes: hay[0].precio,
        ahora: d.precio ?? hay[0].precio,
      };
    }

    if (d.precio == null)
      return "Para dar de alta uno nuevo necesito su precio.";
    const [hecho] = await sbPost("catalogo_tratamientos", {
      nombre: nom,
      activo: true,
      ...d,
    });
    return { hecho: true, que_paso: "se dio de alta", tratamiento: nom, precio: d.precio, id: hecho?.id };
  }

  /* ───────────────────────── gastos ───────────────────────── */

  if (nombre === "registrar_gasto") {
    if (!puede("dinero") && quien?.puede) return "No tienes permiso para el dinero.";
    const monto = r2(a.monto);
    if (!monto) return "Falta cuánto fue el gasto.";
    const d = {
      concepto: String(a.concepto || "").trim().slice(0, 200),
      monto,
      moneda: (a.moneda || "MXN").toUpperCase() === "USD" ? "USD" : "MXN",
      fecha: a.fecha || hoyISO(),
      categoria: a.categoria ? String(a.categoria).trim() : null,
      proveedor: a.proveedor ? String(a.proveedor).trim() : null,
      pagado: a.pagado === false ? false : true,
      bolsa: "consultorio",
    };
    if (d.moneda === "USD") d.tipo_cambio = Number(await config("tipo_cambio", 18)) || 18;
    const [hecho] = await sbPost("gastos_v2", d);
    return {
      hecho: true,
      gasto: d.concepto,
      monto: d.moneda === "USD" ? `US$${monto}` : pesos(monto),
      fecha: fechaEnPalabras(d.fecha),
      id: hecho?.id,
    };
  }

  if (nombre === "gastos_del_mes") {
    const mes = String(a.mes || hoyISO().slice(0, 7));
    const ini = mes + "-01";
    const [y, m] = mes.split("-").map(Number);
    const fin = new Date(y, m, 0).toISOString().slice(0, 10);
    const l = await sbGet(
      "gastos_v2",
      `fecha=gte.${ini}&fecha=lte.${fin}&select=concepto,categoria,monto,moneda,tipo_cambio,proveedor,fecha,pagado&limit=500`
    );
    if (!l.length) return `No hay gastos apuntados en ${mes}.`;
    const enPesos = (g) =>
      (g.moneda || "MXN").toUpperCase() === "USD"
        ? r2(g.monto) * (Number(g.tipo_cambio) || 18)
        : r2(g.monto);
    const porCat = {};
    let total = 0, sinPagar = 0;
    for (const g of l) {
      const v = enPesos(g);
      total += v;
      if (g.pagado === false) sinPagar += v;
      const c = g.categoria || "sin categoría";
      porCat[c] = (porCat[c] || 0) + v;
    }
    return {
      mes,
      total: pesos(total),
      sin_pagar: sinPagar ? pesos(sinPagar) : null,
      cuantos: l.length,
      por_categoria: Object.entries(porCat)
        .sort((x, y) => y[1] - x[1])
        .map(([c, v]) => ({ categoria: c, total: pesos(v) })),
    };
  }

  /* ─────────────────────── ortodoncia ─────────────────────── */

  if (nombre === "ortodoncia") {
    const casos = await sbGet("ortodoncia_v2", "select=*&limit=300");
    if (!casos.length) return "No hay casos de ortodoncia capturados.";
    const ids = [...new Set(casos.map((c) => c.paciente_id).filter(Boolean))];
    const pacs = ids.length
      ? await sbGet("pacientes_v2", `id=in.(${ids.join(",")})&select=id,nombre,apellidos,telefono`)
      : [];
    const quienEs = {};
    for (const p of pacs) quienEs[String(p.id)] = p;

    const ajustes = await sbGet(
      "ortodoncia_ajustes_v2",
      "select=caso_id,fecha&order=fecha.desc&limit=1000"
    ).catch(() => []);
    const ultimo = {};
    for (const x of ajustes) {
      const k = String(x.caso_id);
      if (!ultimo[k] || x.fecha > ultimo[k]) ultimo[k] = x.fecha;
    }

    const filtro = String(a.paciente || "").toLowerCase().trim();
    const salida = [];
    for (const c of casos) {
      const p = quienEs[String(c.paciente_id)];
      const nom = p ? nombreDe(p) : "(sin paciente)";
      if (filtro && !nom.toLowerCase().includes(filtro)) continue;
      const ult = ultimo[String(c.id)] || c.ultimo_ajuste || null;
      const sem = ult ? Math.floor((Date.now() - new Date(ult + "T12:00:00")) / (7 * 86400000)) : null;
      const cada = Number(c.frecuencia_semanas) || 4;
      const toca = sem != null && sem >= cada;
      const abandonado = sem != null && sem >= 8;
      if (a.solo_pendientes && !toca && !abandonado) continue;
      salida.push({
        paciente: nom,
        telefono: p?.telefono || null,
        lo_hace: c.lo_hace || null,
        aparato: c.aparato || null,
        estado: c.estado || "activo",
        ajuste: c.ajuste_valor ? pesos(c.ajuste_valor) : null,
        ultimo_ajuste: ult ? fechaEnPalabras(ult) : "nunca",
        semanas_sin_ajuste: sem,
        le_toca_ajuste: toca,
        ojo: abandonado ? `lleva ${sem} semanas sin venir a ajuste` : undefined,
      });
    }
    if (!salida.length)
      return a.solo_pendientes ? "Nadie debe ajuste ahorita." : "No encontré ese caso.";
    salida.sort((x, y) => (y.semanas_sin_ajuste || 0) - (x.semanas_sin_ajuste || 0));
    return { casos: salida };
  }

  if (nombre === "cobrar_ajuste") {
    if (!puede("dinero") && quien?.puede) return "No tienes permiso para el dinero.";
    const b = await buscaUno(a.paciente);
    if (b.error) return b.error;
    if (b.varios) return { pregunta: "¿Cuál de estos?", opciones: b.varios };
    const p = b.uno;

    const casos = await sbGet("ortodoncia_v2", `paciente_id=eq.${p.id}&select=*&limit=5`);
    if (!casos.length) return `${nombreDe(p)} no tiene caso de ortodoncia capturado.`;
    if (casos.length > 1)
      return `${nombreDe(p)} tiene más de un caso de ortodoncia; eso hay que verlo en el portal.`;
    const c = casos[0];

    const monto = a.monto != null ? r2(a.monto) : r2(c.ajuste_valor);
    if (!monto)
      return `No me dijiste de cuánto fue el ajuste y su caso no trae un valor puesto. ¿De cuánto fue?`;
    const fecha = a.fecha || hoyISO();

    /* El pago cuelga del CASO, no del plan general: si se le pone el
       plan_id, el plan queda con dinero cobrado que ninguno de sus
       tratamientos explica. */
    await sbPost("pagos_v2", {
      paciente_id: p.id,
      caso_id: c.id,
      monto,
      moneda: "MXN",
      metodo: a.metodo || "Efectivo",
      origen: "ortodoncia",
      concepto: "Ajuste de ortodoncia",
      fecha,
      registrado_por: "whatsapp-doctora",
    });
    /* El renglón del ajuste lleva las mismas columnas que escribe el
       portal: numero, cubierto_por, monto y pagado. El número de mes
       sale de cuántos ajustes lleva el caso. */
    let numero = null;
    try {
      const previos = await sbGet(
        "ortodoncia_ajustes_v2",
        `caso_id=eq.${c.id}&select=numero&order=numero.desc&limit=1`
      );
      numero = (Number(previos[0]?.numero) || 0) + 1;
    } catch {
      /* sin número se guarda igual */
    }
    await sbPost("ortodoncia_ajustes_v2", {
      caso_id: c.id,
      numero,
      fecha,
      cubierto_por: "paciente",
      monto,
      pagado: true,
    });
    await sbPatch("ortodoncia_v2", `id=eq.${c.id}`, { ultimo_ajuste: fecha });

    return {
      hecho: true,
      paciente: nombreDe(p),
      cobrado: pesos(monto),
      fecha: fechaEnPalabras(fecha),
    };
  }

  /* ───────────────────── lo que llevan juntas ───────────────────── */

  if (nombre === "en_conjunto") {
    const mes = String(a.mes || hoyISO().slice(0, 7));
    const ini = mes + "-01";
    const [y, m] = mes.split("-").map(Number);
    const fin = new Date(y, m, 0).toISOString().slice(0, 10);
    const quienF = String(a.quien || "").toLowerCase().trim();

    /* los casos de ortodoncia dicen quién los lleva */
    const casos = await sbGet("ortodoncia_v2", "select=paciente_id,lo_hace,estado&limit=300");
    const ids = [...new Set(casos.map((c) => c.paciente_id).filter(Boolean))];
    const pacs = ids.length
      ? await sbGet("pacientes_v2", `id=in.(${ids.join(",")})&select=id,nombre,apellidos`)
      : [];
    const quienEs = {};
    for (const p of pacs) quienEs[String(p.id)] = p;

    const porQuien = {};
    for (const c of casos) {
      const q = (c.lo_hace || "sin asignar").trim();
      if (quienF && !q.toLowerCase().includes(quienF)) continue;
      porQuien[q] = porQuien[q] || { doctora: q, pacientes: [], activos: 0 };
      const p = quienEs[String(c.paciente_id)];
      porQuien[q].pacientes.push(p ? nombreDe(p) : "(sin paciente)");
      if ((c.estado || "activo") === "activo") porQuien[q].activos++;
    }

    /* y el dinero de ortodoncia que entró en el mes */
    const pagos = await sbGet(
      "pagos_v2",
      `origen=eq.ortodoncia&fecha=gte.${ini}&fecha=lte.${fin}&select=monto,moneda,fecha&limit=500`
    ).catch(() => []);
    const entro = pagos.reduce((s, x) => s + r2(x.monto), 0);

    const l = Object.values(porQuien);
    if (!l.length)
      return quienF
        ? `No encontré pacientes que lleve ${a.quien}.`
        : "No hay pacientes marcados como de trabajo en conjunto.";
    return {
      mes,
      entro_de_ortodoncia: pesos(entro),
      por_doctora: l,
      nota: "El reparto exacto de cada cheque se ve en el portal, en Conjunto.",
    };
  }

  return null; // no es de aquí
}
