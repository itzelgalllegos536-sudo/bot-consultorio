/* Un Supabase de mentiras, en memoria, que entiende los filtros que
   de verdad usa el bot: select, eq, is, ilike, not.is, gte, lte,
   order, limit. No es completo: es lo que el codigo pide, que se
   saco corriendo el webhook y apuntando a donde salia. */
import { readFileSync } from "node:fs";
const ESQ = JSON.parse(readFileSync(new URL("./esquema/columnas.json", import.meta.url), "utf8"));
/* las tablas con esquema comprobado rechazan lo que no existe, como
   Supabase de verdad */
const REALES = ["citas_v2", "mensajes_v2"];

export function creaBase(semilla = {}) {
  const tablas = new Map(Object.entries(JSON.parse(JSON.stringify(semilla))));
  const dame = (t) => { if (!tablas.has(t)) tablas.set(t, []); return tablas.get(t); };
  let siguienteId = 1000;
  const rechazos = [];

  const cumple = (fila, campo, cond) => {
    const [op, ...resto] = String(cond).split(".");
    const val = resto.join(".");
    const v = fila[campo];
    switch (op) {
      case "eq":   return String(v) === val;
      case "neq":  return String(v) !== val;
      case "gte":  return String(v) >= val;
      case "lte":  return String(v) <= val;
      case "gt":   return String(v) >  val;
      case "lt":   return String(v) <  val;
      case "is":   return val === "true" ? v === true : val === "false" ? v === false : v == null;
      case "not":  return !cumple(fila, campo, resto.join("."));
      case "ilike": {
        const re = new RegExp("^" + val.replace(/[.*+?^${}()|[\]\\]/g, (m) => m === "*" ? ".*" : "\\" + m).replace(/\*/g, ".*") + "$", "i");
        return re.test(String(v ?? ""));
      }
      case "in":   return val.replace(/[()]/g, "").split(",").includes(String(v));
      default:     return true;
    }
  };

  return {
    tablas, rechazos,
    async responde(url, opciones = {}) {
      const u = new URL(url);
      const tabla = u.pathname.split("/rest/v1/")[1]?.split("?")[0];
      if (!tabla) return new Response("[]", { status: 200 });
      const metodo = (opciones.method || "GET").toUpperCase();
      const filas = dame(tabla);
      if (REALES.includes(tabla)) {
        const hay = ESQ[tabla].columnas;
        const cuerpo = ["POST", "PATCH"].includes(metodo) ? JSON.parse(opciones.body || "{}") : {};
        const mala = Object.keys(Array.isArray(cuerpo) ? cuerpo[0] || {} : cuerpo).find((k) => !hay.includes(k));
        if (mala) { rechazos.push(`${tabla}.${mala}`); return new Response(JSON.stringify({ code: "PGRST204", message: `Could not find the '${mala}' column of '${tabla}' in the schema cache` }), { status: 400 }); }
        const sel = (u.searchParams.get("select") || "*").split(",").filter((c) => c !== "*");
        const malaS = [...sel, ...[...u.searchParams.keys()].filter((k) => !["select","order","limit","offset"].includes(k))].find((k) => !hay.includes(k));
        if (malaS) { rechazos.push(`${tabla}.${malaS}`); return new Response(JSON.stringify({ code: "42703", message: `column ${tabla}.${malaS} does not exist` }), { status: 400 }); }
      }

      if (metodo === "POST") {
        const cuerpo = JSON.parse(opciones.body || "{}");
        const nuevas = (Array.isArray(cuerpo) ? cuerpo : [cuerpo]).map((f) => ({ id: `id-${siguienteId++}`, ...f }));
        filas.push(...nuevas);
        return new Response(JSON.stringify(nuevas), { status: 201, headers: { "content-type": "application/json" } });
      }

      let out = filas.filter((f) =>
        [...u.searchParams.entries()].every(([k, v]) =>
          ["select", "order", "limit", "offset"].includes(k) ? true : cumple(f, k, v)));

      if (metodo === "PATCH") {
        const cambios = JSON.parse(opciones.body || "{}");
        out.forEach((f) => Object.assign(f, cambios));
        return new Response(JSON.stringify(out), { status: 200, headers: { "content-type": "application/json" } });
      }
      if (metodo === "DELETE") {
        for (const f of out) filas.splice(filas.indexOf(f), 1);
        return new Response(JSON.stringify(out), { status: 200, headers: { "content-type": "application/json" } });
      }

      const orden = u.searchParams.get("order");
      if (orden) {
        const [campo, dir] = orden.split(".");
        out = [...out].sort((a, b) => String(a[campo] ?? "").localeCompare(String(b[campo] ?? "")) * (dir === "desc" ? -1 : 1));
      }
      const tope = Number(u.searchParams.get("limit"));
      if (tope) out = out.slice(0, tope);
      return new Response(JSON.stringify(out), { status: 200, headers: { "content-type": "application/json" } });
    },
  };
}
