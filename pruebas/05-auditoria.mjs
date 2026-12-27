/* AUDITORÍA DE COLUMNAS.
   El Supabase de mentiras acepta cualquier columna, así que el banco
   no cacha un nombre inventado. Esto sí: corre el bot de verdad y
   compara, campo por campo, contra las columnas de las que hay
   evidencia en el portal —las que el portal lee o escribe—.

   De aquí salió el error que tiró el respaldo entero: 'origen' no
   existe en mensajes_v2. */
import { montaMundo, mensajeDe, entra, entorno, yaLeDijoDelPago } from "./mundo.mjs";
entorno();

/* El esquema de verdad, sacado del SQL Editor de la doctora.
   Ver pruebas/esquema/LEEME.md para volver a sacarlo. */
const { default: ESQUEMA } = await import("./esquema/columnas.json", { with: { type: "json" } });

const vistas = {};   // tabla → Set de columnas que el bot mandó
const base = { agenda_reglas_v2:[{id:1,hora_ini:"09:00",hora_fin:"18:30",sabado_hora_ini:"08:00",
  sabado_hora_fin:"16:00",sabado_ultima_cita:"14:00",duracion_default_min:120,aprobar_antes:true}],
  agenda_tipos_v2:[{clave:"limpieza",nombre:"Limpieza",activo:true,orden:1,precio:900,
    moneda:"MXN",anticipo:0,duracion_min:60}],
  config_v2:[], pacientes_v2:[], citas_v2:[], mensajes_v2:[], staff_v2:[] };

const d = new Date(); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7));
const LUNES = d.toISOString().slice(0,10);

const m = montaMundo({ semilla: base, guion: [
  { herramientas:[{ nombre:"apartar_cita", con:{ nombre:"Prueba Auditoria Columnas",
      fecha:LUNES, hora:"16:00", motivo:"Limpieza", duracion_min:120 }}] },
  { texto:"Listo 🙂" },
]});

/* se espía lo que sale hacia Supabase */
const antes = globalThis.fetch;
globalThis.fetch = async (url, op = {}) => {
  const u = String(url);
  if (u.includes("supabase.co") && (op.method||"GET").toUpperCase() === "POST") {
    const tabla = u.split("/rest/v1/")[1]?.split("?")[0];
    const cuerpo = JSON.parse(op.body || "{}");
    for (const f of (Array.isArray(cuerpo) ? cuerpo : [cuerpo]))
      (vistas[tabla] = vistas[tabla] || []).push(f);
  }
  return antes(url, op);
};

const { default: webhook } = await import("../netlify/functions/webhook.mjs");
await yaLeDijoDelPago("5216649876543");
await entra(webhook, mensajeDe("5216649876543", "si, el lunes a las 4", "Prueba Auditoria"));

/* y el respaldo, que es el que tronó */
const { getStore } = await import("./blobs-falsos.mjs");
await getStore({name:"chats"}).setJSON("chat/5216641112222", { wa_id:"5216641112222",
  nombre:"Vieja Platica", mensajes:[{de:"paciente",texto:"hola",ts:Date.now()-9e6}] });
const { respaldaPlaticas } = await import("../netlify/functions/lib/respaldo-platicas.mjs");
await respaldaPlaticas();

let mal = 0;
console.log("── lo que el bot le manda a cada tabla ──\n");
for (const [tabla, filas] of Object.entries(vistas)) {
  const def = ESQUEMA[tabla];
  console.log(`   ${tabla}`);
  if (!def) { console.log(`      sin esquema guardado, no se audita\n`); continue; }

  const cols = new Set();
  for (const f of filas) for (const k of Object.keys(f)) cols.add(k);
  console.log(`      manda: ${[...cols].sort().join(", ")}`);

  /* 1 · columnas que no existen */
  const inventadas = [...cols].filter(c => !def.columnas.includes(c));
  if (inventadas.length) { console.log(`      ⚠️  COLUMNAS QUE NO EXISTEN: ${inventadas.join(", ")}`); mal += inventadas.length; }

  /* 2 · valores fuera de lo que la columna acepta */
  for (const [col, permitidos] of Object.entries(def.valores || {}))
    for (const f of filas) {
      if (!(col in f) || f[col] == null) continue;
      if (!permitidos.includes(f[col])) {
        console.log(`      ⚠️  ${col} = "${f[col]}" — sólo acepta: ${permitidos.join(", ")}`);
        mal++;
      }
    }

  /* 3 · obligatorias que van vacías */
  for (const f of filas)
    for (const req of def.obligatorias || [])
      if (f[req] === null || f[req] === undefined || f[req] === "") {
        console.log(`      ⚠️  ${req} va vacía y la tabla no lo permite`);
        mal++;
      }

  if (!inventadas.length) console.log(`      ok`);
  console.log();
}
console.log(mal ? `   ✗ ${mal} problema(s) contra el esquema real — NO SUBIR`
                : "   ✓ todo cuadra con el esquema real");
process.exit(mal ? 1 : 0);
