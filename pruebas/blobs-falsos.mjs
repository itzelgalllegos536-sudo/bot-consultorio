/* El almacen de Netlify, en memoria. Misma forma que usa comun.mjs:
   getStore().get/setJSON/list. Vive mientras dura la prueba. */
const almacenes = new Map();

export function getStore(opciones) {
  const nombre = typeof opciones === "string" ? opciones : opciones?.name || "default";
  if (!almacenes.has(nombre)) almacenes.set(nombre, new Map());
  const datos = almacenes.get(nombre);
  return {
    async get(clave, opts) {
      const v = datos.get(clave);
      if (v === undefined) return null;
      return opts?.type === "json" ? JSON.parse(v) : v;
    },
    async set(clave, valor) { datos.set(clave, String(valor)); },
    async setJSON(clave, valor) { datos.set(clave, JSON.stringify(valor)); },
    async delete(clave) { datos.delete(clave); },
    async list({ prefix = "" } = {}) {
      return { blobs: [...datos.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) };
    },
  };
}
export const todos = almacenes;
