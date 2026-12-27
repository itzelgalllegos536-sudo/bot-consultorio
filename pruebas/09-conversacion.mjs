/* LA PLATICA DEL 26 DE DICIEMBRE, COMO DEBIO SER.
   Horarios primero -tocables-, luego se le repite el suyo con costo y
   pago por adelantado, y hasta el final la liga. */
import { montaMundo, entorno, entra, mensajeDe } from "./mundo.mjs";
import { getStore } from "./blobs-falsos.mjs";
entorno();
const bien=[], mal=[]; const juzga=(c,q)=>(c?bien:mal).push(q);
const T=(id,nombre,min,$)=>({id,nombre,nombre_en:nombre,duracion_min:min,precio_promo:$,activo:true,anticipo_pct:100,orden:1});
const P="5216648880001", DRA="5216647639146";
const h=(nombre,con)=>({herramientas:[{nombre,con}]}), t=(texto)=>({texto});
const m=montaMundo({semilla:{agenda_reglas_v2:[{id:1,hora_ini:"10:00",hora_fin:"18:00",duracion_default_min:120,limite_horas_antes:12,tope_citas_dia:5,sabado_hora_ini:"08:00",sabado_hora_fin:"16:00",sabado_ultima_cita:"14:00"}],
  agenda_tipos_v2:[T("t1","Valoración (primera vez)",45,300),T("t2","Consulta de revisión",45,200),T("t3","Limpieza",60,599)],
  config_v2:[],mensajes_v2:[],pagos_v2:[],pacientes_v2:[],citas_v2:[],agenda_bloqueos_v2:[],
  staff_v2:[]},
 guion:[
  t("¡Hola, buenas! ¿En qué te podemos ayudar?"), t("¡Hola, buenas noches! ¿En qué te podemos ayudar?"),       // 1 + corrección
  h("registrar_aviso",{tipo:"hoy_mismo",hora:"00:00",detalle:"quiere a medianoche"}), t("A esa hora no tenemos servicio. Nuestro horario es entre semana de 10:00 am a 6:00 pm."), // 2
  h("horarios_disponibles",{tipo:"Limpieza"}), t("¡Con gusto! Tengo el lunes a las 3:33 pm o el martes a las 4:44 pm. ¿Cuál prefieres?"), // 3: escribe horas inventadas
  h("horarios_disponibles",{tipo:"Limpieza"}), t("¡Con gusto! Estos son los horarios disponibles. ¿Cuál prefieres?"), // 4: vuelve a pedir
  h("apartar_cita",{fecha:"X",hora:"X",nombre:"Ulises Nájera",tipo:"Limpieza"}), t("Perfecto. La limpieza tiene un costo de $599 MXN y se paga por adelantado para confirmar tu cita. ¿Me compartes tu nombre completo para agendarla?"), // 5: intenta saltarse el aviso
  "APARTA", t("Gracias, Ulises. Aquí puedes realizar tu pago de $599 MXN: https://pay.clip.mx/abc123\nTu horario queda reservado 30 minutos mientras realizas tu pago."), // 6
 ]});
/* el guion necesita la hora que de verdad se ofrecio */
const orig=globalThis.fetch; let clipPagado=false;
globalThis.fetch=async(u,o={})=>{
  if(String(u).includes("payclip.com/v2/checkout/")) return new Response(JSON.stringify({status:clipPagado?"CHECKOUT_COMPLETED":"CHECKOUT_PENDING",amount:599,currency:"MXN"}),{status:200});
  return orig(u,o); };
const { default: webhook }=await import("../netlify/functions/webhook.mjs");
const chat=()=>getStore({name:"chats"}).get(`chat/${P}`,{type:"json"});
const dice=(x)=>entra(webhook,mensajeDe(P,x,"Ulises"));
const ult=()=>m.aPacientes.at(-1);
const toca=(b)=>entra(webhook,{entry:[{changes:[{value:{metadata:{phone_number_id:"000"},contacts:[{profile:{name:"Ulises"},wa_id:P}],messages:[{from:P,id:"w"+Math.random(),timestamp:String(Date.now()/1000|0),type:"interactive",interactive:{type:"button_reply",button_reply:{id:b.id,title:b.title}}}]}}]}]});

await dice("Hola"); juzga(ult().texto.includes("buenas noches"),'"¡Hola, buenas!" se corrige solo antes de salir');
await dice("para las 12 de la media noche de hoy");
juzga(!m.aDoctora.some(x=>/Quiere cita HOY/.test(x.texto))&&!(await chat()).pausado,"medianoche: ni te molesta ni pausa la plática");
juzga(/NO lo registr/.test(JSON.stringify(m.alModelo.at(-1).messages)),"y al modelo se le dice que conteste directo");
await dice("una limpieza de dientes");
const uno=ult(); juzga(uno.botones.length===3&&uno.botones.every(b=>/^\D{3} \d+ · \d+:\d\d [ap]m$/.test(b.title)&&b.title.length<=20),"los horarios salen como 3 botones: "+uno.botones.map(b=>b.title).join(" | "));
juzga(!/3:33|4:44/.test(uno.texto)&&/Cuál prefieres/.test(uno.texto),"si el modelo escribe horas por su cuenta, se quitan");
juzga(!/599|adelantado/.test(uno.texto),"en ese mensaje no va costo ni pago");
await dice("que mas"); juzga(JSON.stringify(ult().botones.map(b=>b.id))===JSON.stringify(uno.botones.map(b=>b.id)),"si vuelve a preguntar, son LOS MISMOS horarios");
const b=uno.botones[1]; const [,fecha,hora]=b.id.split("|");
await toca(b);
juzga((await chat()).elegido?.hora===hora&&/ACABA DE ESCOGER/.test(m.alModelo.at(-1).system),"al tocar, el bot sabe el día y la hora exactos");
juzga(!m.base.tablas.get("citas_v2").length&&!/clip/.test(ult().texto),"sin haberle avisado del pago, NO agenda ni manda liga");
juzga(/adelantado/.test(ult().texto),"primero le dice que se paga por adelantado");
/* ahora si: el guion pide la hora escogida */
const g=globalThis.fetch; let puesto=false;
globalThis.fetch=async(u,o={})=>{ if(String(u).includes("anthropic")&&!puesto){puesto=true; await g(u,o); return new Response(JSON.stringify({content:[{type:"tool_use",id:"tu1",name:"apartar_cita",input:{fecha,hora,nombre:"Ulises Nájera",tipo:"Limpieza"}}],stop_reason:"tool_use"}),{status:200});} return g(u,o); };
await dice("Ulises Nájera");
const c=m.base.tablas.get("citas_v2")[0];
juzga(c?.fecha===fecha&&c?.hora===hora&&c?.pago_monto===599,"se agenda justo la que tocó, con su costo");
juzga(/clip/.test(ult().texto)&&/reservado 30 minutos/.test(ult().texto),"y hasta entonces va la liga");
const falta=(Date.parse(c?.apartada_hasta)-Date.now())/60000; juzga(falta>28&&falta<31,"los 30 minutos de reserva son de verdad");

const { default: sigue }=await import("../netlify/functions/seguimiento.mjs");
clipPagado=true; await sigue();
const pag=ult().texto; console.log("── después de pagar ──\n"+pag+"\n");
juzga(c.pago_estado==="pagado"&&/Recibimos tu pago de \$599 MXN/.test(pag)&&/Buena Vista/.test(pag)&&/15 minutos/.test(pag),"pagó y Clip no avisó: el bot lo descubre y manda la confirmación completa");
juzga(m.aDoctora.some(x=>/Cita pagada/.test(x.texto)),"y te avisa a ti");
/* otro que no pago */
clipPagado=false; const cc=m.base.tablas.get("citas_v2");
cc.push({...c,id:"vencida",pago_estado:"pendiente",pago_ref:"r2",estado:"pendiente",apartada_hasta:new Date(Date.now()-20*60000).toISOString()},
        {...c,id:"amano",pago_estado:"pendiente",pago_ref:"r3",estado:"confirmada",apartada_hasta:new Date(Date.now()-20*60000).toISOString()});
await sigue();
juzga(cc.find(x=>x.id==="vencida").estado==="cancelada"&&/volvió a quedar disponible/.test(ult().texto),"el que no paga: se libera y se le avisa con amabilidad");
juzga(cc.find(x=>x.id==="amano").estado==="confirmada","la que tú confirmaste a mano no se toca");

const { malDicho }=await import("../netlify/functions/lib/estilo.mjs");
const feas=["¡Hola, buenas!","¿Te interesa algo en particular?","¿Te busco un horario?","¿Cuál te acomoda?","para apartártelo","quedó apartada","El horario se te guarda","Al pagar queda fija","Perdón, antes te di horarios equivocados"];
juzga(feas.every(x=>malDicho(x).length),"todas las frases que marcaste se detectan: "+feas.filter(x=>!malDicho(x).length));
const lindas=["¡Hola, buenas noches!","¡Hola, buenas tardes, Cristian!","¿Cuál prefieres?","Tu horario queda reservado 30 minutos","agendar tu cita","aparte de la limpieza"];
juzga(lindas.every(x=>!malDicho(x).length),"y las correctas pasan: "+lindas.filter(x=>malDicho(x).length));
const { pule }=await import('../netlify/functions/lib/estilo.mjs'); const gg=globalThis.fetch; globalThis.fetch=async()=>new Response(JSON.stringify({content:[{type:'text',text:'Tu cita es a las 5:00 pm'}]}),{status:200}); juzga((await pule('¿Te acomoda a las 4:00 pm?'))==='¿Te acomoda a las 4:00 pm?','el corrector nunca puede cambiar una hora'); globalThis.fetch=gg;
juzga(!m.base.rechazos.length,"tu base no rechaza nada "+m.base.rechazos);
for(const q of bien)console.log("   ok   "+q); for(const q of mal)console.log("   MAL  "+q);
console.log(`\n   ${bien.length}/${bien.length+mal.length}`); process.exit(mal.length?1:0);
