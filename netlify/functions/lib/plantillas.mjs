/* Las dos plantillas nuevas de Meta. Se dan de alta con estos nombres y
   empiezan a salir solas en cuanto Meta las apruebe; mientras, el portal
   ofrece abrir WhatsApp con el mensaje ya escrito.

   seguimiento_consultorio (es_MX / en_US) · cuidado_despues (es_MX / en_US) */
import { enviarPlantilla } from "./comun.mjs";

export const PLANTILLA_SEGUIMIENTO = process.env.WA_TEMPLATE_SEGUIMIENTO || "seguimiento_consultorio";
export const PLANTILLA_CUIDADO = process.env.WA_TEMPLATE_CUIDADO || "cuidado_despues";

export function textoPlantilla(cual, n, tema, en) {
  if (cual === "cuidado") return en
    ? `Hi ${n}, this is Dr. Itzel Gallegos' dental office. How have you been feeling after ${tema}? If you have pain, bleeding, swelling or any questions, please let us know here.`
    : `Hola, ${n}. Le escribimos del consultorio de la Dra. Itzel Gallegos. ¿Cómo se ha sentido después de ${tema}? Si tiene dolor, sangrado, inflamación o alguna duda, escríbanos por aquí.`;
  return en
    ? `Hi ${n}, this is Dr. Itzel Gallegos' dental office. We are writing to follow up on ${tema}. Would you like us to send you the available times?`
    : `Hola, ${n}. Le escribimos del consultorio de la Dra. Itzel Gallegos para dar seguimiento a ${tema}. ¿Le gustaría que le compartamos los horarios disponibles?`;
}
export async function mandaEsta(wa, nombre, params, en) {
  let ultimo = null;
  for (const idioma of en ? ["en_US", "en"] : ["es_MX", "es", "es_ES"]) {
    try { await enviarPlantilla(wa, nombre, params, idioma); return nombre; }
    catch (e) { ultimo = e; if (!/132001|does not exist|no existe/i.test(String(e.message || ""))) throw e; }
  }
  throw ultimo;
}
