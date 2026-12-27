/* LA HISTORIA VIEJA NO SE PIERDE.
   Las platicas de antes del deploy solo viven en el almacen. Esto
   las pasa a mensajes_v2 una vez, sin duplicar y con su fecha real. */
import { montaMundo, entorno } from "./mundo.mjs";
import { getStore } from "./blobs-falsos.mjs";
entorno();

const HACE = (h) => Date.now() - h * 3600e3;
const alm = getStore({ name: "chats" });
await alm.setJSON("chat/5216645602556", { wa_id:"5216645602556", nombre:"Rubi J.",
  mensajes:[
    {de:"paciente", texto:"Hola! Si, quiero agendar una cita", ts:HACE(72)},
    {de:"isabella", texto:"Gracias por escribir 🙂", ts:HACE(72)},
    {de:"doctora",  texto:"Rubi, te puedo dar el lunes", ts:HACE(70)},
  ]});
await alm.setJSON("chat/5216641234567", { wa_id:"5216641234567", nombre:"Cristian V.",
  paciente:{id:"exp-9"},
  mensajes:[
    {de:"paciente", texto:"si, el lunes a las 4 porfa", ts:HACE(30)},
    {de:"isabella", texto:"Listo, te aparté el lunes a las 4", ts:HACE(30)},
    {de:"paciente", texto:"   ", ts:HACE(29)},          // vacío: se salta
  ]});
await alm.setJSON("chat/5216649990000", { wa_id:"5216649990000", mensajes:[] });  // sin nada

const m = montaMundo({ semilla: { mensajes_v2: [] } });
const { respaldaPlaticas, yaSeRespaldo } = await import("../netlify/functions/lib/respaldo-platicas.mjs");

const bien=[], mal=[];
const juzga=(c,q)=>(c?bien:mal).push(q);

const r1 = await respaldaPlaticas();
const tabla = () => m.base.tablas.get("mensajes_v2") || [];

juzga(r1.listo === true, "corrió completo");
juzga(r1.platicas === 2, "tomó las 2 pláticas con mensajes, saltó la vacía");
juzga(tabla().length === 5, `metió los 5 mensajes con texto (metió ${tabla().length})`);
juzga(!tabla().some(x => !String(x.cuerpo).trim()), "no metió el mensaje en blanco");
juzga(tabla().filter(x=>x.direccion==="entrante").length === 2, "distinguió lo que entró");
juzga(tabla().filter(x=>x.direccion==="saliente").length === 3, "de lo que salió");
/* lo que escribio la doctora se copia como salida: mensajes_v2 no
   tiene columna para distinguir quien de los dos lo escribio, y no
   se inventa una */
juzga(tabla().filter(x=>x.cuerpo.includes("te puedo dar el lunes"))
        .every(x=>x.direccion==="saliente"), "lo que escribió la doctora entra como saliente");
juzga(tabla().every(x=>x.created_at), "cada uno con SU fecha, no la de hoy");
const rubi = tabla().find(x=>x.cuerpo.includes("agendar"));
juzga(new Date(rubi.created_at) < new Date(Date.now()-60*3600e3), "la fecha vieja se respetó");
juzga(tabla().find(x=>x.telefono==="5216641234567")?.paciente_id === "exp-9", "y se colgó del expediente cuando lo había");

/* la segunda vuelta no debe hacer nada */
const r2 = await respaldaPlaticas();
juzga(r2.saltado === true, "la segunda vuelta se salta sola");
juzga(tabla().length === 5, "y no duplicó nada");

/* y si la marca se perdiera, tampoco duplica */
await alm.delete("respaldo/mensajes_v2");
await respaldaPlaticas();
juzga(tabla().length === 5, "sin la marca, tampoco duplica: compara lo que ya está");

console.log("── lo que quedó en mensajes_v2 ──");
for (const x of tabla())
  console.log(`   ${x.direccion.padEnd(7)} ${String(x.nombre||"—").padEnd(12)} ${new Date(x.created_at).toLocaleString("es-MX",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"})}  "${x.cuerpo.slice(0,42)}"`);
/* ── y si la columna de fecha no existiera, el mensaje no se pierde ── */
const { montaMundo: monta2 } = await import("./mundo.mjs");
const m2 = monta2({ semilla: { mensajes_v2: [] } });
const antes = globalThis.fetch;
globalThis.fetch = async (url, op = {}) => {
  if (String(url).includes("mensajes_v2") && (op.method||"GET").toUpperCase() === "POST"
      && String(op.body||"").includes("created_at"))
    return new Response(JSON.stringify({message:'column "created_at" of relation "mensajes_v2" does not exist'}), {status:400});
  return antes(url, op);
};
await alm.delete("respaldo/mensajes_v2");
const r3 = await respaldaPlaticas();
const t2 = m2.base.tablas.get("mensajes_v2") || [];
juzga(t2.length === 5, `sin esa columna, igual metió los 5 (metió ${t2.length})`);
juzga(r3.sinFecha === 5, "y marcó cuántos quedaron sin fecha");
juzga(r3.fallados === 0, "sin dar nada por perdido");

/* ── y si una columna no existe, tampoco se pierde el mensaje ── */
const m3 = monta2({ semilla: { mensajes_v2: [] } });
const antes3 = globalThis.fetch;
globalThis.fetch = async (url, op = {}) => {
  const b = String(op.body||"");
  if (String(url).includes("mensajes_v2") && (op.method||"GET").toUpperCase()==="POST"
      && (b.includes("created_at") || b.includes("autor")))
    return new Response(JSON.stringify({message:"Could not find the 'autor' column"}), {status:400});
  return antes3(url, op);
};
await alm.delete("respaldo/mensajes_v2");
await respaldaPlaticas();
const t3 = m3.base.tablas.get("mensajes_v2") || [];
juzga(t3.length === 5, `sin esa columna tampoco se pierde nada (metió ${t3.length})`);

/* ── el mismo texto en otro momento NO es repetido ── */
/* montaMundo reemplaza el fetch: m4 queda mandando, sin el
   saboteador de columnas de la prueba anterior */
const m4 = monta2({ semilla: { mensajes_v2: [] } });
await alm.setJSON("chat/5216645550000", { wa_id:"5216645550000", nombre:"Repetidora",
  mensajes:[
    {de:"paciente", texto:"Hola", ts:HACE(50)},
    {de:"isabella", texto:"¡Hola! ¿En qué te ayudo?", ts:HACE(50)},
    {de:"paciente", texto:"Hola", ts:HACE(20)},        // el mismo texto, otro día
    {de:"paciente", texto:"Hola", ts:HACE(20)},        // mismo minuto: ése sí es uno
  ]});
await alm.delete("respaldo/mensajes_v2");
await respaldaPlaticas({ otraVez: true });
const rep = (m4.base.tablas.get("mensajes_v2")||[]).filter(x=>x.telefono==="5216645550000");
juzga(rep.filter(x=>x.cuerpo==="Hola").length === 2,
  `los "Hola" de días distintos se guardan los dos (guardó ${rep.filter(x=>x.cuerpo==="Hola").length})`);
juzga(rep.length === 3, `y el repetido del mismo minuto cuenta como uno (${rep.length} en total)`);

console.log("\n── veredicto ──");
for (const q of bien) console.log("   ok   "+q);
for (const q of mal)  console.log("   MAL  "+q);
console.log(`\n   ${bien.length}/${bien.length+mal.length}`);
process.exit(mal.length?1:0);

