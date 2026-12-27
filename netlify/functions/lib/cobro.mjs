/* La liga del anticipo de una cita que ya existe.

   La plantilla de Meta no lleva la liga de Clip. El camino es: sale la
   plantilla, el paciente contesta, se abre la ventana de 24 horas, y
   ahi se le manda la liga. Esto la busca, y si no hay, la hace. */
import * as agenda from "./agenda.mjs";
import { tiposDeCita } from "./tipos.mjs";
import { ligaDeClip, estadoDeClip } from "./clip.mjs";

/** El tipo de cita por id o por nombre. Null si no hay o si hay duda. */
export async function buscaTipo({ id = null, nombre = "" } = {}) {
  const lista = await tiposDeCita(false);
  if (id) {
    const t = lista.find((x) => String(x.clave) === String(id));
    if (t) return t;
  }
  const q = String(nombre || "").trim().toLowerCase();
  if (!q) return null;
  const nombres = (x) => [x.nombre, x.nombre_en].map((n) => String(n || "").toLowerCase()).filter(Boolean);
  const exacto = lista.find((x) => nombres(x).includes(q));
  if (exacto) return exacto;
  const parecidos = lista.filter((x) => nombres(x).some((n) => n.includes(q) || q.includes(n)));
  return parecidos.length === 1 ? parecidos[0] : null;   // con dos no se adivina un cobro
}

/** null = no debe nada · {falta} = debe pero no hay con que cobrarle ·
 *  {liga, monto, moneda} = lista para mandarse */
export async function cobroPendiente(cita) {
  if (!cita?.id || !cita.pago_requerido) return null;
  if (String(cita.pago_estado || "") === "pagado" || cita.estado === "cancelada") return null;

  let monto = Number(cita.pago_monto) || 0;
  let moneda = cita.pago_moneda || "MXN";
  let tipo = null;
  if (!monto || !cita.pago_liga) {
    tipo = await buscaTipo({ id: cita.tipo_id, nombre: cita.tratamiento }).catch(() => null);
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
    liga = tipo?.liga || null;
    if (!liga) {
      const hecha = await ligaDeClip({
        monto, moneda, citaId: cita.id,
        concepto: `${cita.tratamiento || tipo?.nombre || "Cita"} · ${cita.nombre || ""}`.slice(0, 250),
      });
      liga = hecha?.url || null; ref = hecha?.id || null;
    }
    if (!liga) return { falta: "liga", monto, moneda };
    await agenda.sbPatch("citas_v2", `id=eq.${cita.id}`, {
      pago_monto: monto, pago_liga: liga, pago_estado: "pendiente",
      ...(ref ? { pago_ref: ref } : {}),
    }).catch((e) => console.error("No pude guardar la liga:", e.message));
  }
  return { liga, monto, moneda };
}

export const enDinero = (n, m) =>
  `$${Number(n).toLocaleString("es-MX")} ${String(m || "MXN").toUpperCase()}`;
