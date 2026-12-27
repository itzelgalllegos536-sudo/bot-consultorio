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

export async function respaldaPlaticas({ limite = 4000, otraVez = false } = {}) {
  /* otraVez salta la marca para volver a barrer: sirve cuando una
     corrida anterior dejo mensajes fuera. No duplica, porque la
     huella de arriba compara contra lo que ya esta en la tabla. */
  if (!otraVez && await yaSeRespaldo()) return { saltado: true };

  let chats = [];
  try { chats = await listarChats(); } catch (e) { return { error: e.message }; }

  let metidos = 0, repetidos = 0, fallados = 0, platicas = 0, sinFecha = 0;

  for (const chat of chats) {
    const waId = chat?.wa_id;
    if (!waId || !Array.isArray(chat.mensajes) || !chat.mensajes.length) continue;
    platicas++;

    /* lo que ya esta en la tabla para ese numero, para no duplicar */
    /* El que se copio en vivo trae la hora de la base y el del almacen
       la suya: pueden caer en minutos distintos. Se empatan si dicen lo
       mismo con menos de diez minutos de diferencia, y cada fila de la
       tabla empata con UN solo mensaje: asi un "Hola" repetido no se
       pierde y uno ya copiado no se duplica. */
    const vistos = new Set();
    let filas = [];
    try {
      filas = (await sbGet("mensajes_v2", `telefono=eq.${encodeURIComponent(waId)}&select=direccion,cuerpo,created_at&limit=5000`)) || [];
    } catch (e) {
      return { error: "no pude leer lo que ya está, y sin eso duplicaría", metidos, repetidos, fallados };
    }
    const yaEsta = (direccion, cuerpo, ts) => {
      const i = filas.findIndex((f) =>
        f.direccion === direccion && String(f.cuerpo || "").trim() === cuerpo &&
        (!ts || Math.abs(Date.parse(f.created_at) - Number(ts)) < 10 * 60000));
      if (i < 0) return false;
      filas.splice(i, 1);
      return true;
    };

    for (const m of chat.mensajes) {
      if (metidos >= limite) return { parcial: true, metidos, repetidos, fallados, sinFecha, platicas };
      const cuerpo = String(m?.texto || "").trim();
      if (!cuerpo) continue;
      /* 'entrante'/'saliente' son los unicos dos valores que la
         tabla acepta; 'entrada'/'salida' los rechazaba. */
      const direccion = m.de === "paciente" ? "entrante" : "saliente";
      /* lo mismo en el mismo minuto es un reintento, no otro mensaje */
      const llave = `${direccion}|${cuerpo}|${Math.floor(Number(m.ts || 0) / 60000)}`;
      if (vistos.has(llave)) { repetidos++; continue; }
      vistos.add(llave);
      if (yaEsta(direccion, cuerpo, m.ts)) { repetidos++; continue; }
      /* SOLO las columnas que mensajes_v2 tiene de verdad. Iba
         'origen', que no existe: PostgREST rechazaba cada insert
         ("Could not find the 'origen' column") y no se copiaba nada.
         Los nombres y los valores salen de pruebas/esquema/
         columnas.json, que es el esquema de verdad. 'autor' si
         existe y marca quien escribio: la doctora entra como
         'manual', que es lo que la tabla permite. */
      const base = {
        paciente_id: chat.paciente?.id || null,
        telefono: waId,
        nombre: chat.nombre || null,
        direccion,
        cuerpo,
        autor: m.de === "paciente" ? "paciente"
             : m.de === "doctora"  ? "manual" : "isabella",
      };
      try {
        /* la fecha de verdad del mensaje, no la de hoy: sin esto la
           bandeja saldria con todo el historial fechado el dia del
           respaldo. La columna se llama created_at, que es por la que
           ordena el portal. */
        await sbPost("mensajes_v2", {
          ...base,
          ...(m.ts ? { created_at: new Date(Number(m.ts)).toISOString() } : {}),
        });
        metidos++;
      } catch (e) {
        /* si la fecha no se deja escribir, vale mas el mensaje sin su
           fecha que perderlo */
        try {
          await sbPost("mensajes_v2", base);
          metidos++;
          sinFecha++;
        } catch (eB) {
        /* ultimo recurso: lo minimo indispensable. Vale mas el
           mensaje pelon que no tener el mensaje. */
        try {
          const { nombre, paciente_id, autor, ...pelon } = base;
          await sbPost("mensajes_v2", pelon);
          metidos++;
          sinFecha++;
        } catch (e2) {
          fallados++;
          if (fallados > 25) return { error: "demasiados fallos", metidos, repetidos, fallados };
        } }
      }
    }
  }

  try { await store().set(MARCA, new Date().toISOString()); } catch { /* se repetira, no se pierde */ }
  return { listo: true, platicas, metidos, repetidos, fallados, sinFecha };
}
