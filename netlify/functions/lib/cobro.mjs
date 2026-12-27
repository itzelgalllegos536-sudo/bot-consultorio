/* La liga del anticipo de una cita que ya existe.

   La plantilla de Meta no lleva la liga de Clip. El camino es: sale la
   plantilla, el paciente contesta, se abre la ventana de 24 horas, y
   ahi se le manda la liga. Esto la busca, y si no hay, la hace. */
import * as agenda from "./agenda.mjs";
import { tiposDeCita, claseDe, citaDePrueba } from "./tipos.mjs";
import { ligaDeClip, estadoDeClip } from "./clip.mjs";

/** ¿Ya es paciente dado de alta? De eso depende si su consulta es de
 *  primera vez o de seguimiento. El expediente que se abre solo al
 *  agendar no cuenta: esa persona todavia no ha venido. */
export async function esDeAlta(pacienteId, { antesDe = null, menos = null } = {}) {
  if (!pacienteId) return false;
  try {
    const [p] = await agenda.sbGet("pacientes_v2", `id=eq.${pacienteId}&limit=1`);
    if (!p) return false;
    if (p.ultima_visita) return true;
    const citas = await agenda.sbGet("citas_v2",
      `paciente_id=eq.${pacienteId}&fecha=lt.${agenda.hoyISO()}&estado=in.(confirmada,completada)&limit=5`);
    if (citas.some((c) => c.id !== menos)) return true;
    if (/^(whatsapp|pagina)$/i.test(String(p.origen || ""))) return false;
    /* lo abrio ella: cuenta, salvo que lo haya abierto para esta cita */
    const nacio = Date.parse(p.created_at || "") || 0;
    const tope = Date.parse(antesDe || "") || Date.now();
    return !nacio || tope - nacio > 24 * 36e5;
  } catch (e) {
    console.error("No pude ver si ya es paciente:", e.message);
    return true;   // tiene expediente: ante la duda no se le cobra de mas
  }
}

/** Cual de las tres es. deAlta decide entre primera vez y seguimiento,
 *  aunque la persona -o el modelo- haya dicho la otra. */
export async function buscaTipo({ id = null, nombre = "", deAlta = null, en = false } = {}) {
  if (id === "prueba" || claseDe(nombre) === "prueba") return citaDePrueba();
  const lista = await tiposDeCita(en);
  let t = (id && lista.find((x) => String(x.clave) === String(id))) || null;
  if (!t) {
    const clase = claseDe(nombre);
    t = clase ? lista.find((x) => x.clase === clase) : null;
  }
  if (!t) return null;
  if (deAlta !== null && t.clase !== "limpieza")
    t = lista.find((x) => x.clase === (deAlta ? "seguimiento" : "primera"));
  return t;
}

/** null = no debe nada · {falta} = debe pero no hay con que cobrarle ·
 *  {liga, monto, moneda} = lista para mandarse.
 *  Las tres citas SIEMPRE llevan liga, las haya puesto quien las haya
 *  puesto. Lo demas solo si la cita dice que hay que cobrar. */
export async function cobroPendiente(cita) {
  if (!cita?.id) return null;
  if (String(cita.pago_estado || "") === "pagado") return null;
  if (/cancelada|no_asistio|completada/.test(String(cita.estado || ""))) return null;
  /* La cuenta de Clip es de la Dra. Itzel: a las citas de la Dra. Karina
     no se les manda liga nunca. Con ella solo van las confirmaciones, a
     su nombre. */
  if (String(cita.doctora || "").toLowerCase() === "karina") return null;
  const esDeLasTres = Boolean(claseDe(cita.tratamiento));
  if (!cita.pago_requerido && !esDeLasTres) return null;

  let monto = Number(cita.pago_monto) || 0;
  let moneda = cita.pago_moneda || "MXN";
  let tipo = null;
  if (!monto || !cita.pago_liga) {
    const en = !monto &&
      (await agenda.idiomasPorTelefono()).get(agenda.diezDigitos(cita.telefono)) === "en";
    /* lo que dice "seguimiento" se queda en seguimiento */
    const deAlta = claseDe(cita.tratamiento) === "seguimiento" ? true
      : await esDeAlta(cita.paciente_id, { antesDe: cita.created_at, menos: cita.id });
    tipo = await buscaTipo({ nombre: cita.tratamiento, deAlta, en }).catch(() => null);
  }
  if (!monto && tipo) { monto = Number(tipo.anticipo) || 0; moneda = tipo.moneda || moneda; }
  if (!(monto > 0)) return { falta: "monto" };

  let liga = cita.pago_liga || null, ref = cita.pago_ref || null;
  if (ref) {
    const real = await estadoDeClip(ref);
    if (real?.pagado) {
      const { marcaPagada } = await import("./pagos.mjs");
      await marcaPagada(cita, { monto: real.monto, moneda: real.moneda, ref, de: "confirmo" });
      return null;
    }
    if (/CANCEL|EXPIR/i.test(real?.estado || "")) { liga = null; ref = null; }
  }
  if (!liga) {
    /* la liga hecha a mano solo si cobra exactamente lo mismo */
    liga = tipo?.liga && Number(tipo.anticipo) === monto ? tipo.liga : null;
    if (!liga) {
      const hecha = await ligaDeClip({
        monto, moneda, citaId: cita.id,
        concepto: `${tipo?.nombre || cita.tratamiento || "Cita"} · ${cita.nombre || ""}`.slice(0, 250),
      });
      liga = hecha?.url || null; ref = hecha?.id || null;
    }
    if (!liga) return { falta: "liga", monto, moneda };
    await agenda.sbPatch("citas_v2", `id=eq.${cita.id}`, {
      pago_requerido: true, pago_monto: monto, pago_moneda: moneda,
      pago_liga: liga, pago_estado: "pendiente", ...(ref ? { pago_ref: ref } : {}),
    }).catch((e) => console.error("No pude guardar la liga:", e.message));
  }
  return { liga, monto, moneda };
}

export const enDinero = (n, m) =>
  `$${Number(n).toLocaleString("es-MX")} ${String(m || "MXN").toUpperCase()}`;
