/* PLANTILLA -> CONFIRMO -> LIGA DE CLIP.
   Se dispara recordatorios.mjs, el que corre cada hora, no la copia. */
import { montaMundo, entorno, entra } from "./mundo.mjs";
import { getStore } from "./blobs-falsos.mjs";
entorno();
process.env.WA_TEMPLATE_CONFIRMA = "cita_agendada";
const bien=[], mal=[]; const juzga=(c,q)=>(c?bien:mal).push(q);
const enHoras=(h)=>{const [fecha,hora]=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Tijuana",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false}).format(new Date(Date.now()+h*36e5)).split(" ");return{fecha,hora};};
const cita=(id,nombre,telefono,h,x={})=>({id,nombre,telefono,...enHoras(h),estado:"pendiente",tratamiento:"Limpieza",created_at:new Date(Date.now()-9e8).toISOString(),recordatorio_48_en:null,recordatorio_24_en:null,...x});
const reglas=[{id:1,hora_ini:"09:00",hora_fin:"18:30",duracion_default_min:120,recordatorio_1_horas:48,recordatorio_2_horas:24,limite_horas_antes:12,cancela_sola:false,sabado_hora_ini:"08:00",sabado_hora_fin:"16:00",sabado_ultima_cita:"14:00"}];
const m=montaMundo({semilla:{agenda_reglas_v2:reglas,agenda_tipos_v2:[],config_v2:[],pacientes_v2:[],mensajes_v2:[],staff_v2:[],citas_v2:[
  cita("mx","Ana Mex","6645550001",47.9,{pago_requerido:true,pago_monto:299,pago_estado:"por_enviar"}),
  cita("us","Bree Usa","6195550002",47.9),
  cita("no","Rechazada","6645550003",47.9),
  cita("libre","Ya Pagó","6645550004",47.9,{pago_requerido:true,pago_monto:599,pago_estado:"pagado"}),
  cita("rara","Sin Monto","664 555-0005",47.9,{pago_requerido:true,tratamiento:"Algo raro"}),
]}});
/* Meta rechaza a uno; se guarda a donde y con que se mando */
const antes=globalThis.fetch, plantillas=[]; let clips=0;
globalThis.fetch=async(u,o={})=>{
  if(String(u).includes("payclip.com")) clips++;
  if(String(u).includes("graph.facebook.com")){const c=JSON.parse(o.body||"{}");
    if(c.type==="template"){ if(String(c.to).endsWith("6645550003")) return new Response(JSON.stringify({error:{message:"(#132015) Template is paused"}}),{status:400}); plantillas.push(c);} }
  return antes(u,o);};
/* Ana ya habia escrito hace dias, y Meta la manda como 521 */
await getStore({name:"chats"}).setJSON("chat/5216645550001",{wa_id:"5216645550001",nombre:"Ana",mensajes:[],avisos:[],ultimoMensajePaciente:Date.now()-5*864e5});

const { default: cadaHora, config } = await import("../netlify/functions/recordatorios.mjs");
process.env.AVISOS_HASTA="0"; await cadaHora(); process.env.AVISOS_HASTA="24";
juzga(plantillas.length===0,"de noche no le escribe a nadie");
juzga(config.schedule==="0 * * * *","la función programada conserva su horario");
const r1=await (await cadaHora()).json();
const a=(t)=>plantillas.filter(p=>String(p.to)===t).length;
juzga(a("5216645550001")===1,"a Ana le llega la plantilla a su número de verdad (521…)");
juzga(a("16195550002")===1,"a la de San Diego le llega al +1, no al +52");
juzga(r1.sinPlantilla===1,"la que Meta rechazó se cuenta como no enviada");
const alertas=()=>m.aDoctora.filter(x=>/paused/.test(x.texto)).length;
juzga(alertas()===1,"y se le avisa a la doctora con el motivo de Meta");
await cadaHora(); juzga(alertas()===1,"a la hora siguiente NO le repite la misma alerta");
juzga(a("5216645550001")===1,"ni le manda dos veces el recordatorio a Ana");
juzga(!plantillas.some(p=>JSON.stringify(p).includes("clip")),"la plantilla va sin liga");

const { default: webhook } = await import("../netlify/functions/webhook.mjs");
const boton=(wa,t)=>({entry:[{changes:[{value:{metadata:{phone_number_id:"000"},contacts:[{profile:{name:"X"},wa_id:wa}],messages:[{from:wa,id:"wamid."+Math.random(),timestamp:String(Math.floor(Date.now()/1000)),type:"button",button:{text:t}}]}}]}]});
const dichoA=(w)=>m.aPacientes.filter(x=>String(x.a)===w&&!/^(recordatorio_cita|segundo_aviso)$/.test(x.texto)).map(x=>x.texto).join("\n");
await entra(webhook,boton("5216645550001","Confirmo"));
const ana=dichoA("5216645550001"); console.log("── a Ana ──\n"+ana);
juzga(/Gracias por confirmar/.test(ana)&&/por adelantado/.test(ana)&&/pay\.clip\.mx/.test(ana)&&/\$299 MXN/.test(ana),"Ana confirma y en ese momento recibe la liga con el monto");
await entra(webhook,boton("5216645550004","Confirmo"));
const libre=dichoA("5216645550004"); console.log("── a la que no debe ──\n"+libre);
juzga(/Gracias por confirmar/.test(libre)&&!/clip|anticipo/i.test(libre),"a la que ya pagó no se le vuelve a cobrar");
await entra(webhook,boton("5216645550005","Confirmo"));
juzga(/En un momento te mandamos/.test(dichoA("5216645550005")),"sin monto: no se inventa, se le dice que ahorita se la mandan");
juzga(m.aDoctora.some(x=>/Sin Monto/.test(x.texto)&&/no dice de cuánto/.test(x.texto)),"y a la doctora se le avisa que falta");

/* la pagina hace su liga: apartar() no debe hacer otra */
const agenda=await import("../netlify/functions/lib/agenda.mjs");
const src=(await import("node:fs")).readFileSync("netlify/functions/lib/agenda.mjs","utf8");
juzga(/origen === "whatsapp" && pagaAnticipo/.test(src),"las citas de la página no generan una segunda liga (revisado en el código)");
const { destinoWa }=await import("../netlify/functions/lib/telefono.mjs");
juzga(await destinoWa("+1 (619) 616-0792")==="16196160792","+1 619… se queda en +1");
juzga(await destinoWa("663 201 4141")==="526632014141","663… va a México");

console.log("── veredicto ──"); for(const q of bien)console.log("   ok   "+q); for(const q of mal)console.log("   MAL  "+q);
console.log(`\n   ${bien.length}/${bien.length+mal.length}`); process.exit(mal.length?1:0);
