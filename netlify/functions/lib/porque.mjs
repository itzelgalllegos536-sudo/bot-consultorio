/* Por que Isabella contesto lo que contesto, en una linea por cosa.
   Sale de la traza -las herramientas que de verdad uso y lo que le
   devolvieron-, no de preguntarle al modelo: a eso contestaria algo
   que suena bien, no necesariamente lo que paso. */
const PAUSA = {
  hablar_con_doctora: "Pidió hablar contigo", urgente: "Lo marcó urgente",
  no_se: "No tenía el dato", hoy_mismo: "Quiere cita hoy", "en pausa": "La plática estaba en pausa",
};
const cuandos = (r) => [...String(r).matchAll(/"cuando":"([^"]+)"/g)].map((x) => x[1]);

function linea({ paso, con = {}, resultado = "", razon = "" }) {
  const r = String(resultado);
  if (/^No pude hacerlo en este momento|^La agenda no está disponible/.test(r)) return "La agenda no le contestó";
  switch (paso) {
    case "horarios_disponibles": {
      const c = cuandos(r), de = con.tipo ? ` para ${con.tipo}` : "";
      if (/"disponible":true/.test(r)) return `Revisó tu agenda: ${c[0] || "ese horario"} está libre`;
      if (!c.length) return `Buscó en tu agenda${de}: no hay horarios libres`;
      return `Buscó en tu agenda${de}: ${c.join(" · ")}` + (/no está libre/.test(r) ? " (la hora que pidió no estaba libre)" : "");
    }
    case "ver_mis_citas": {
      const c = cuandos(r);
      return c.length ? `Vio sus citas: ${c.join(" · ")}` : "Vio que no tiene citas con este número";
    }
    case "confirmar_cita": return /^Confirmada/.test(r) ? "Confirmó su cita" : "Intentó confirmar su cita y no se pudo";
    case "cancelar_cita": return /^Cancelada/.test(r) ? `Canceló su cita${con.motivo ? `: ${con.motivo}` : ""}` : "Intentó cancelar su cita y no se pudo";
    case "liga_de_pago":
      if (/no debe nada/.test(r)) return "Revisó su pago: no debe nada";
      return /TAL CUAL/.test(r) ? "Sacó su liga de pago" : "La liga de pago no salió";
    case "apartar_cita":
      if (/"agendada":true/.test(r)) return `Apartó su cita: ${cuandos(r)[0] || `${con.fecha} ${con.hora}`}`;
      if (/^TODAVÍA NO/.test(r)) return "No la apartó: faltaba decirle que se paga por adelantado";
      if (/ya se ocupó/.test(r)) return "No la apartó: ese horario ya se había ocupado";
      if (/ya es paciente/.test(r)) return "No la apartó: ya es paciente y no pide seguimiento ni limpieza";
      return "No pudo apartar la cita";
    case "registrar_aviso":
      return /^NO lo registré/.test(r) ? "Pidió una hora en la que no atiendes" : `Te avisó: ${con.detalle || con.tipo || ""}`;
    case "sin texto": return "No supo qué contestar";
    case "sin lista de citas": return "No pudo leer tu lista de citas y precios";
    default: return razon || String(paso || "");
  }
}

/** null si de ese mensaje no quedo registro */
export function porQue(m) {
  if (!m || m.de !== "isabella") return null;
  const l = (m.traza || []).map(linea).filter(Boolean);
  if (m.pauso) for (const p of m.pauso) if (PAUSA[p]) l.push(PAUSA[p]);
  if (m.inventado && !l.length) l.push("Mensaje automático");
  return l.length ? [...new Set(l)] : null;
}
