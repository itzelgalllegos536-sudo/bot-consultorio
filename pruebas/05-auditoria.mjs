/* AUDITORÍA DE COLUMNAS.
   El Supabase de mentiras acepta cualquier columna, así que el banco
   no cacha un nombre inventado. Esto sí: corre el bot de verdad y
   compara, campo por campo, contra las columnas de las que hay
   evidencia en el portal —las que el portal lee o escribe—.

   De aquí salió el error que tiró el respaldo entero: 'origen' no
   existe en mensajes_v2. */
import { montaMundo, mensajeDe, entra, entorno } from "./mundo.mjs";
entorno();

/* Columnas con evidencia, sacadas de nuevo.html del portal */
const REALES = {
  mensajes_v2:  ["id","paciente_id","telefono","nombre","direccion","cuerpo","created_at"],
  pacientes_v2: ["id","nombre","apellidos","telefono","idioma","origen","notas","created_at",
                 "compartido_con","clic_en","seguro"],
  citas_v2:     ["id","nombre","telefono","paciente_id","fecha","hora","tratamiento","tipo_id",
                 "estado","duracion_min","doctora","creada_por","requiere_aprobacion",
                 "pago_requerido","notas","confirmada_en","limite_confirma","recordatorio_48_en",
                 "recordatorio_24_en","aviso_sin_confirmar_en","esp_avisado_en","pago_monto","pago_estado"],
};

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
      for (const k of Object.keys(f)) (vistas[tabla] = vistas[tabla] || new Set()).add(k);
  }
  return antes(url, op);
};

const { default: webhook } = await import("../netlify/functions/webhook.mjs");
await entra(webhook, mensajeDe("5216649876543", "si, el lunes a las 4", "Prueba Auditoria"));

/* y el respaldo, que es el que tronó */
const { getStore } = await import("./blobs-falsos.mjs");
await getStore({name:"chats"}).setJSON("chat/5216641112222", { wa_id:"5216641112222",
  nombre:"Vieja Platica", mensajes:[{de:"paciente",texto:"hola",ts:Date.now()-9e6}] });
const { respaldaPlaticas } = await import("../netlify/functions/lib/respaldo-platicas.mjs");
await respaldaPlaticas();

let mal = 0;
console.log("── columnas que el bot le manda a cada tabla ──\n");
for (const [tabla, cols] of Object.entries(vistas)) {
  const conocidas = REALES[tabla];
  if (!conocidas) { console.log(`   ${tabla}: sin lista de referencia, no se audita`); continue; }
  const inventadas = [...cols].filter(c => !conocidas.includes(c));
  console.log(`   ${tabla}`);
  console.log(`      manda: ${[...cols].sort().join(", ")}`);
  if (inventadas.length) { console.log(`      ⚠️  NO EXISTEN: ${inventadas.join(", ")}`); mal += inventadas.length; }
  else console.log(`      ok · todas existen`);
  console.log();
}
console.log(mal ? `   ✗ ${mal} columna(s) inventada(s) — NO SUBIR` : "   ✓ ninguna columna inventada");
process.exit(mal ? 1 : 0);
