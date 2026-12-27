/* Copia cada mensaje a mensajes_v2, que es lo que lee la bandeja del
   portal. Vive aparte para que la usen todos: el webhook, los
   recordatorios, las confirmaciones y lo que manda la doctora.

   direccion solo acepta 'entrante' o 'saliente', y autor solo
   'paciente', 'isabella', 'manual' o 'sistema'. Si la copia falla no
   tumba nada: el chat ya quedo guardado en el almacen. */
import * as agenda from "./agenda.mjs";

export async function copiaEnSuBase(waId, nombre, direccion, cuerpo, pacienteId, autor) {
  const texto = String(cuerpo || "").trim();
  if (!texto || !waId) return;
  const entra = /^entra/.test(String(direccion || ""));
  const minimo = {
    telefono: String(waId),
    direccion: entra ? "entrante" : "saliente",
    cuerpo: texto,
    autor: autor || (entra ? "paciente" : "isabella"),
  };
  try {
    await agenda.sbPost("mensajes_v2", {
      ...minimo, nombre: nombre || null, paciente_id: pacienteId || null,
    });
  } catch (e) {
    console.error("Copia completa falló, voy con lo mínimo:", e.message);
    try { await agenda.sbPost("mensajes_v2", minimo); }
    catch (e2) { console.error("No pude copiar el mensaje a mensajes_v2:", e2.message); }
  }
}
