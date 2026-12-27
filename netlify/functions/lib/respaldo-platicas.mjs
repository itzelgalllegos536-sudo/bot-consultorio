/* ── LA HISTORIA QUE YA EXISTIA ───────────────────────────────
   El espejo a mensajes_v2 copia de aqui en adelante. Todo lo
   anterior solo vive en el almacen de blobs, asi que sin esto la
   bandeja del portal abriria vacia: meses de platicas que la doctora
   si tiene, pero que no podria ver desde su base.

   Esto las pasa UNA vez. Camina cada chat del almacen, mete sus
   mensajes en mensajes_v2 y deja una marca para no repetirse. Si se
   corta a la mitad, la marca no se pone y la siguiente vuelta lo
   retoma: por eso se salta lo que ya esta, comparando telefono,
   direccion y texto.

   No borra ni cambia nada del almacen. Es una copia. */
import { listarChats, store } from "./comun.mjs";
import { sbGet, sbPost } from "./agenda.mjs";

const MARCA = "respaldo/mensajes_v2";

export async function yaSeRespaldo() {
  try { return Boolean(await store().get(MARCA)); } catch { return true; }
}

export async function respaldaPlaticas({ limite = 4000 } = {}) {
  if (await yaSeRespaldo()) return { saltado: true };

  let chats = [];
  try { chats = await listarChats(); } catch (e) { return { error: e.message }; }

  let metidos = 0, repetidos = 0, fallados = 0, platicas = 0;

  for (const chat of chats) {
    const waId = chat?.wa_id;
    if (!waId || !Array.isArray(chat.mensajes) || !chat.mensajes.length) continue;
    platicas++;

    /* lo que ya esta en la tabla para ese numero, para no duplicar */
    let previos = new Set();
    try {
      const filas = await sbGet("mensajes_v2", `telefono=eq.${encodeURIComponent(waId)}&select=direccion,cuerpo`);
      previos = new Set((filas || []).map((f) => `${f.direccion}|${String(f.cuerpo || "").trim()}`));
    } catch { /* sin lista previa se arriesga a duplicar, no a perder */ }

    for (const m of chat.mensajes) {
      if (metidos >= limite) return { parcial: true, metidos, repetidos, fallados, platicas };
      const cuerpo = String(m?.texto || "").trim();
      if (!cuerpo) continue;
      const direccion = m.de === "paciente" ? "entrada" : "salida";
      const llave = `${direccion}|${cuerpo}`;
      if (previos.has(llave)) { repetidos++; continue; }
      try {
        await sbPost("mensajes_v2", {
          paciente_id: chat.paciente?.id || null,
          telefono: waId,
          nombre: chat.nombre || null,
          direccion,
          cuerpo,
          origen: m.de === "doctora" ? "whatsapp-doctora" : "whatsapp-isabella",
          /* la fecha de verdad del mensaje, no la de hoy: sin esto la
             bandeja saldria con todo el historial fechado el dia que
             se hizo el respaldo */
          ...(m.ts ? { creado_en: new Date(Number(m.ts)).toISOString() } : {}),
        });
        previos.add(llave);
        metidos++;
      } catch (e) {
        fallados++;
        if (fallados > 25) return { error: "demasiados fallos: " + e.message, metidos, repetidos, fallados };
      }
    }
  }

  try { await store().set(MARCA, new Date().toISOString()); } catch { /* se repetira, no se pierde */ }
  return { listo: true, platicas, metidos, repetidos, fallados };
}
