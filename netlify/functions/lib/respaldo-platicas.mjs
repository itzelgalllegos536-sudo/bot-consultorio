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

/* ── COMO SE SABE QUE UN MENSAJE YA ESTA ──────────────────────
   Antes la huella era direccion + texto, sin la hora. Si alguien
   escribia "Hola" dos veces, o Isabella mandaba dos veces la misma
   linea, la segunda se tiraba por "repetida" y se perdia. La
   primera corrida reporto 4 repetidos que casi seguro eran
   mensajes de verdad.

   Ahora entra el minuto: dos mensajes identicos en el mismo minuto
   siguen contando como uno -eso si es un reintento-, pero el mismo
   texto en otro momento se guarda. */
const huella = (m) =>
  `${m.direccion}|${String(m.cuerpo || "").trim()}|${String(m.created_at || "").slice(0, 16)}`;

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
    let previos = new Set();
    try {
      const filas = await sbGet("mensajes_v2", `telefono=eq.${encodeURIComponent(waId)}&select=direccion,cuerpo,created_at`);
      previos = new Set((filas || []).map(huella));
    } catch { /* sin lista previa se arriesga a duplicar, no a perder */ }

    for (const m of chat.mensajes) {
      if (metidos >= limite) return { parcial: true, metidos, repetidos, fallados, sinFecha, platicas };
      const cuerpo = String(m?.texto || "").trim();
      if (!cuerpo) continue;
      /* 'entrante'/'saliente' son los unicos dos valores que la
         tabla acepta; 'entrada'/'salida' los rechazaba. */
      const direccion = m.de === "paciente" ? "entrante" : "saliente";
      const llave = huella({ direccion, cuerpo, created_at: m.ts ? new Date(Number(m.ts)).toISOString() : null });
      if (previos.has(llave)) { repetidos++; continue; }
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
        previos.add(llave);
        metidos++;
      } catch (e) {
        /* si la fecha no se deja escribir, vale mas el mensaje sin su
           fecha que perderlo */
        try {
          await sbPost("mensajes_v2", base);
          previos.add(llave);
          metidos++;
          sinFecha++;
        } catch (eB) {
        /* ultimo recurso: lo minimo indispensable. Vale mas el
           mensaje pelon que no tener el mensaje. */
        try {
          const { nombre, paciente_id, autor, ...pelon } = base;
          await sbPost("mensajes_v2", pelon);
          previos.add(llave);
          metidos++;
          sinFecha++;
        } catch (e2) {
          fallados++;
          if (fallados > 25) return { error: "demasiados fallos: " + e2.message, metidos, repetidos, fallados };
        } }
      }
    }
  }

  try { await store().set(MARCA, new Date().toISOString()); } catch { /* se repetira, no se pierde */ }
  return { listo: true, platicas, metidos, repetidos, fallados, sinFecha };
}
