/* Un Supabase de mentiras, en memoria, que entiende los filtros que
   de verdad usa el bot: select, eq, is, ilike, not.is, gte, lte,
   order, limit. No es completo: es lo que el codigo pide, que se
   saco corriendo el webhook y apuntando a donde salia. */
export function creaBase(semilla = {}) {
  const tablas = new Map(Object.entries(JSON.parse(JSON.stringify(semilla))));
  const dame = (t) => { if (!tablas.has(t)) tablas.set(t, []); return tablas.get(t); };
  let siguienteId = 1000;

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
    tablas,
    async responde(url, opciones = {}) {
      const u = new URL(url);
      const tabla = u.pathname.split("/rest/v1/")[1]?.split("?")[0];
      if (!tabla) return new Response("[]", { status: 200 });
      const metodo = (opciones.method || "GET").toUpperCase();
      const filas = dame(tabla);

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
