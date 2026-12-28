/* LAS TRES CITAS, SIEMPRE CON SU LIGA Y SU COSTO.
   Primera vez $300 · seguimiento $200 · limpieza $599. */
import { montaMundo, entorno, entra, mensajeDe, yaLeDijoDelPago } from "./mundo.mjs";
import { getStore } from "./blobs-falsos.mjs";
entorno();
const bien=[], mal=[]; const juzga=(c,q)=>(c?bien:mal).push(q);
const d=new Date(); d.setDate(d.getDate()+((8-d.getDay())%7||7)+1); const DIA=d.toISOString().slice(0,10);
const viejo=new Date(Date.now()-40*864e5).toISOString(), ahorita=new Date().toISOString();
const T=(id,nombre,duracion_min,precio_promo,x={})=>({id,nombre,nombre_en:nombre,duracion_min,precio_promo,activo:true,anticipo_pct:100,orden:1,catalogo_id:null,...x});
/* como estan hoy en su pagina */
const tipos=[T("t1","Valoración (primera vez)",45,300,{limpiar_min:15}),T("t2","Consulta de revisión",45,200),T("t3","Limpieza",60,599),T("t4","Consulta con especialista",60,1500,{anticipo_fijo:500}),T("t5","Consulta de prueba",15,1)];
const cita=(id,tratamiento,telefono,x={})=>({id,nombre:id,telefono,fecha:DIA,hora:"10:00",tratamiento,estado:"pendiente",doctora:"itzel",created_at:ahorita,pago_estado:"no_aplica",pago_requerido:false,...x});
const ap=(hora,con)=>({herramientas:[{nombre:"apartar_cita",con:{fecha:DIA,hora,...con}}]});
const m=montaMundo({semilla:{
  agenda_reglas_v2:[{id:1,hora_ini:"09:00",hora_fin:"18:30",duracion_default_min:120,tope_citas_dia:20,limite_horas_antes:12,sabado_hora_ini:"08:00",sabado_hora_fin:"16:00",sabado_ultima_cita:"14:00",pago_conocidos:false}],
  agenda_tipos_v2:tipos, config_v2:[], mensajes_v2:[], staff_v2:[], pagos_v2:[],
  pacientes_v2:[{id:"p-alta",nombre:"Paula",apellidos:"De Alta",telefono:"6647770002",origen:"portal",created_at:viejo},
                {id:"p-bot",nombre:"Nuevo",apellidos:"Del Bot",telefono:"6647770004",origen:"whatsapp",created_at:viejo}],
  citas_v2:[cita("portal-consulta","Consulta de diagnóstico","6647770005"),cita("portal-resina","Resina compuesta sencilla","6647770006",{hora:"17:00"}),
            cita("karina","Consulta","6647770007",{doctora:"karina",hora:"17:30"})]},
  guion:[ap("12:00",{nombre:"Nora Nueva",tipo:"Consulta de revisión",motivo:"me duele una muela"}),{texto:"listo"},
         ap("13:00",{nombre:"Paula De Alta",tipo:"Valoración (primera vez)"}),{texto:"listo"},
         ap("14:00",{nombre:"Lola Limpieza",tipo:"Limpieza"}),{texto:"listo"},
         ap("15:00",{nombre:"Nuevo Del Bot",motivo:"consulta"}),{texto:"listo"},
         ap("16:00",{nombre:"Paula De Alta",motivo:"una resina"}),{texto:"te confirmo en un momento"},
         {texto:"va"}]});
const base=m.base.tablas; const citas=()=>base.get("citas_v2");
const { default: webhook }=await import("../netlify/functions/webhook.mjs");
await yaLeDijoDelPago("5216647770001","5216647770002","5216647770003","5216647770004");
const dice=(wa,t,n)=>entra(webhook,mensajeDe(wa,t,n));
await dice("5216647770001","quiero cita","Nora"); await dice("5216647770002","quiero cita","Paula");
await dice("5216647770003","limpieza","Lola"); await dice("5216647770004","consulta","Nuevo");
const de=(h)=>citas().find(c=>c.hora===h);
const ok=(c,n,$,min)=>c&&c.tratamiento===n&&Number(c.pago_monto)===$&&/clip/.test(c.pago_liga||"")&&c.duracion_min===min&&c.pago_requerido===true;
juzga(ok(de("12:00"),"Valoración (primera vez)",300,60),"nuevo por WhatsApp: $300 con liga y 60 minutos apartados (45 y 15 para limpiar), aunque el modelo diga revisión");
juzga(ok(de("13:00"),"Consulta de revisión",200,45),"dado de alta: seguimiento $200 con liga, aunque el modelo diga primera vez");
juzga(ok(de("14:00"),"Limpieza",599,60),"limpieza: $599 con liga y 60 minutos");
juzga(ok(de("15:00"),"Valoración (primera vez)",300,60),"expediente que abrió el bot y nunca ha venido: sigue siendo primera vez");
const pub=await (await import("../netlify/functions/lib/tipos.mjs")).tiposDeCita(false); juzga(pub.find(t=>t.clase==="primera").duracion_min===45&&/Valoración \(primera vez\): .*Dura 45 minutos/.test(m.alModelo[0].system),"al paciente se le dicen 45, no los 60");
juzga(/muela/.test(de("12:00")?.notas||""),"el motivo queda en las notas");
await dice("5216647770002","quiero una resina","Paula");
juzga(!de("16:00"),"otro tratamiento NO se aparta solo");
const sis=JSON.stringify(m.alModelo.at(-1).system); juzga(/alta/.test(sis),"el modelo sabe si ya es paciente");
juzga(!/especialista: |prueba: /i.test(m.alModelo[0].system.split("# Para qué se puede agendar")[1]||""),"sólo se ofrecen las tres");

const { cobroPendiente }=await import("../netlify/functions/lib/cobro.mjs");
const cobra=async(id)=>cobroPendiente(citas().find(c=>c.id===id));
juzga((await cobra("portal-consulta"))?.monto===300,"consulta puesta desde el portal: también lleva liga");
juzga((await cobra("portal-resina"))===null,"una resina del portal no se cobra sola");
juzga((await cobra("karina"))===null,"a las citas de Karina no se les manda liga: la cuenta de Clip no es suya");
const ck=citas().find(c=>c.id==="karina"); Object.assign(ck,{pago_requerido:true,pago_monto:300}); juzga((await cobroPendiente(ck))===null,"ni aunque la cita diga que se cobra");
await getStore({name:"chats"}).setJSON("chat/5216647770007",{wa_id:"5216647770007",nombre:"",mensajes:[],avisos:[],ultimoMensajePaciente:Date.now()});
const { confirmaAlPaciente }=await import("../netlify/functions/lib/avisos-cita.mjs"); await confirmaAlPaciente(ck);
const dk=m.aPacientes.filter(x=>x.a==="5216647770007").at(-1)?.texto||""; console.log("── confirmación de Karina ──\n"+dk+"\n");
juzga(/Dra\. Karina Castro/.test(dk)&&!/Itzel|clip|pago/i.test(dk),"su confirmación va a nombre de ella y sin cobro");
citas().push(cita("k-control","Control de ortodoncia","6647770010",{hora:"08:00"}));
juzga((await cobra("k-control"))===null,"el control mensual de ortodoncia no se cobra como seguimiento");
const { candidatos }=await import("../netlify/functions/lib/agenda.mjs"); const { olvidaReglas }=await import("../netlify/functions/lib/agenda.mjs");
const antesB=(await candidatos({duracion:60,doctora:"karina"})).opciones.filter(o=>o.fecha===DIA).length;
base.set("agenda_bloqueos_v2",[{id:"b1",fecha:DIA,todo_el_dia:true,doctora:null,duro:true}]); olvidaReglas();
const k=(await candidatos({duracion:60,doctora:"karina"})).opciones.filter(o=>o.fecha===DIA).length, i=(await candidatos({duracion:60})).opciones.filter(o=>o.fecha===DIA).length;
base.set("agenda_bloqueos_v2",[]); olvidaReglas();
juzga(antesB>0&&k===0&&i===0,"un día bloqueado sin nombre cierra la agenda de las dos");

/* salio la plantilla y contesta con sus palabras, sin boton */
citas().push(cita("aviso","Limpieza","6647770008",{hora:"18:00"}));
await getStore({name:"chats"}).setJSON("chat/526647770008",{wa_id:"526647770008",nombre:"",mensajes:[],avisos:[],citaDelAviso:{id:"aviso",ts:Date.now()}});
await dice("5216647770008","gracias!","Tere");
juzga(/Falta mandarle su liga/.test(m.alModelo.at(-1).system)&&/\$599 MXN https:\/\/pay/.test(m.alModelo.at(-1).system),"contesta la plantilla sin botón: Isabella ya tiene su liga de $599 para dársela");

/* la pagina */
const { default: agendar }=await import("../netlify/functions/agendar.mjs");
const pag=async(b)=>(await agendar(new Request("https://x/api/agendar",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(b)}))).json();
const lista=(await pag({accion:"tipos"})).tipos; juzga(lista.length===3&&lista.map(t=>t.precio).join()==="300,200,599","la página enseña las tres: 300, 200, 599");
const r=await pag({accion:"apartar",nombre:"Pepe Pagina",telefono:"6647770009",email:"p@x.com",tipo:"t1",fecha:DIA,hora:"09:00",motivo:"revision"});
const pc=de("09:00"); juzga(r.anticipo===300&&/clip/.test(r.liga_pago||"")&&pc?.duracion_min===60&&pc?.apartada_hasta&&pc?.doctora==="itzel","por la página: $300, liga, duración, doctora y apartado completos");
juzga(citas().filter(c=>c.hora==="09:00").length===1,"y una sola cita");

const { buscaTipo }=await import('../netlify/functions/lib/cobro.mjs');
const pr=await buscaTipo({nombre:'Cita de prueba',deAlta:true}); juzga(pr?.precio===1&&pr.anticipo===1&&!lista.some(t=>/prueba/i.test(t.nombre)),'la cita de prueba cuesta $1 y no aparece en la página');
juzga((await buscaTipo({nombre:'una prueba',deAlta:false}))?.clase==='prueba'&&(await buscaTipo({nombre:'limpieza'}))?.clase==='limpieza','y no se confunde con las otras');
/* mover una cita: antes tronaba por movida_en */
const { ejecutaDoctora }=await import("../netlify/functions/lib/doctora.mjs");
const src=(await import("node:fs")).readFileSync("netlify/functions/lib/doctora.mjs","utf8"); juzga(!/movida_en|falto_en/.test(src),"mover una cita ya no usa columnas que no existen");
const { default: sigue }=await import("../netlify/functions/seguimiento.mjs"); await sigue();
juzga(m.base.rechazos.length===0,"tu base no rechaza nada"+(m.base.rechazos.length?": "+[...new Set(m.base.rechazos)]:""));

for(const q of bien)console.log("   ok   "+q); for(const q of mal)console.log("   MAL  "+q);
console.log(`\n   ${bien.length}/${bien.length+mal.length}`); process.exit(mal.length?1:0);
