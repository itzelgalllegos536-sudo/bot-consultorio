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
juzga(tabla().filter(x=>x.direccion==="entrada").length === 2, "distinguió lo que entró");
juzga(tabla().filter(x=>x.direccion==="salida").length === 3, "de lo que salió");
juzga(tabla().some(x=>x.origen==="whatsapp-doctora"), "y lo que escribió la doctora");
juzga(tabla().every(x=>x.creado_en), "cada uno con SU fecha, no la de hoy");
const rubi = tabla().find(x=>x.cuerpo.includes("agendar"));
juzga(new Date(rubi.creado_en) < new Date(Date.now()-60*3600e3), "la fecha vieja se respetó");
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
  console.log(`   ${x.direccion.padEnd(7)} ${String(x.nombre||"—").padEnd(12)} ${new Date(x.creado_en).toLocaleString("es-MX",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"})}  "${x.cuerpo.slice(0,42)}"`);
console.log("\n── veredicto ──");
for (const q of bien) console.log("   ok   "+q);
for (const q of mal)  console.log("   MAL  "+q);
console.log(`\n   ${bien.length}/${bien.length+mal.length}`);
process.exit(mal.length?1:0);
