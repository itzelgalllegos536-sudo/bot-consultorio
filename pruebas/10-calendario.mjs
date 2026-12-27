/* LA AGENDA Y GOOGLE CALENDAR, contra un Google y una base de mentiras. */
process.env.SUPABASE_SERVICE_ROLE_KEY="servicio"; process.env.SUPABASE_URL="https://falso.supabase.co"; process.env.GOOGLE_CLIENT_ID="cid"; process.env.GOOGLE_CLIENT_SECRET="sec";
const L="../../consultorioitzel/netlify/functions/";
const bien=[],mal=[];const juzga=(c,q)=>(c?bien:mal).push(q);
const f=(n)=>{const d=new Date();d.setDate(d.getDate()+n);return new Intl.DateTimeFormat("en-CA",{timeZone:"America/Tijuana"}).format(d)};
const U=(n)=>`00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const base={config_v2:[],citas_v2:[
  {id:U(1),nombre:"Ana",fecha:f(2),hora:"10:00",duracion_min:60,tratamiento:"Limpieza",estado:"pendiente",doctora:"itzel",telefono:"664",pago_requerido:true,pago_estado:"pendiente"},
  {id:U(2),nombre:"Beto",fecha:f(2),hora:"16:00",duracion_min:90,tratamiento:"Ajuste",estado:"confirmada",doctora:"karina"},
  {id:U(3),nombre:"Cancelada",fecha:f(3),hora:"11:00",estado:"cancelada",doctora:"itzel"}],
 agenda_bloqueos_v2:[{id:U(9),fecha:f(4),todo_el_dia:true,motivo:"Fin de año",doctora:"itzel",duro:true},{id:U(7),fecha:f(7),todo_el_dia:true,motivo:"Cerrado",doctora:null,duro:true},{id:U(8),fecha:null,hora_ini:"14:00:00",hora_fin:"15:00:00",motivo:"comida"}],
 perfiles_v2:[{id:"u-itzel",rol:"dueña"},{id:"u-karina",rol:"ortodoncista"}]};
let caeBase=false, vence=false; const cals=new Map(); let escrituras=0; const acl=[];
const R=(d,s=200)=>new Response(d===null?"":JSON.stringify(d),{status:s});
globalThis.fetch=async(u,o={})=>{u=new URL(u);const m=(o.method||"GET").toUpperCase();
 if(u.host==="falso.supabase.co"){
  if(u.pathname==="/auth/v1/user"){const t=o.headers.Authorization.slice(7);return t.startsWith("tok-")?R({id:"u-"+t.slice(4),email:"x@x"}):R({},401);}
  const t=u.pathname.split("/").pop();if(caeBase&&t!=="config_v2")return R({m:"caida"},500);
  const q=[...u.searchParams];const pasa=(r)=>q.every(([k,v])=>{if(["select","order","limit","on_conflict"].includes(k))return true;const i=v.indexOf(".");const op=v.slice(0,i),x=v.slice(i+1);const y=r[k]==null?null:String(r[k]);
   if(op==="eq")return y===x;if(op==="gte")return y!==null&&y>=x;if(op==="lte")return y!==null&&y<=x;if(op==="in")return x.slice(1,-1).split(",").includes(y);if(op==="not")return !x.slice(4,-1).split(",").includes(y);return true;});
  if(m==="GET")return R(base[t].filter(pasa));const b=o.body?JSON.parse(o.body):null;
  if(m==="POST"){for(const r of [].concat(b)){if(t==="config_v2"){const e=base[t].find(x=>x.key===r.key);e?e.value=r.value:base[t].push(r);}else{if(base[t].some(x=>x.id===r.id))return R({},409);base[t].push(r);}}return R([]);}
  if(m==="PATCH"){const a=base[t].filter(pasa);a.forEach(r=>Object.assign(r,b));return R(a);}
  if(m==="DELETE"){base[t]=base[t].filter(r=>!pasa(r));return R([]);}}
 if(u.host==="oauth2.googleapis.com")return vence?R({error:"invalid_grant"},400):R({access_token:"a",refresh_token:"r",expires_in:3600});
 if(u.host==="www.googleapis.com"){const p=u.pathname.replace("/calendar/v3","");
  const b=o.body?JSON.parse(o.body):null;
  if(p==="/calendars"&&m==="POST"){const id="cal"+(cals.size+1)+"@g";cals.set(id,{nombre:b.summary,G:new Map()});return R({id});}
  const [,cid,que,id]=p.match(/^\/calendars\/([^/]+)(?:\/(events|acl)(?:\/(.+))?)?$/).map(x=>x&&decodeURIComponent(x));
  const c=cals.get(cid);if(!c)return R({},404);if(!que)return R({id:cid});
  if(que==="acl"){if(m==="POST"){acl.push(c.nombre+"|"+b.role+"|"+b.scope.value);return R({});}const n=acl.findIndex(x=>x.startsWith(c.nombre+"|")&&id==="user:"+x.split("|")[2]);if(n<0)return R({},404);acl.splice(n,1);return new Response(null,{status:204});}
  const G=c.G;const norm=(e)=>{for(const k of["start","end"])if(e[k]?.dateTime&&e[k].dateTime.length===19)e[k]={...e[k],dateTime:e[k].dateTime+"-08:00"};return e;};
  if(m!=="GET")escrituras++;
  if(m==="GET")return R({items:[...G.values()]});
  if(m==="POST"){if(!/^[a-v0-9]{5,}$/.test(b.id))return R({e:"id"},400);if(G.has(b.id))return R({},409);G.set(b.id,norm(b));return R(b);}
  if(m==="PUT"){G.set(id,norm({...b,id}));return R(b);}
  if(m==="DELETE"){if(!G.has(id))return R({},410);G.set(id,{...G.get(id),status:"cancelled"});return new Response(null,{status:204});}}
 throw new Error("fetch inesperado "+u);};
const { default:auth }=await import(L+"google-auth.js"), { default:ahora }=await import(L+"calendario-ahora.mjs");
const C=await import(L+"lib/calendario.mjs");
const pide=(fn,p,t,b)=>fn(new Request("https://x.app/.netlify/functions/"+p,{method:"POST",headers:t?{authorization:"Bearer "+t}:{},body:JSON.stringify(b||{})}));
const de=(n)=>[...cals.values()].find(c=>c.nombre==="Consultorio "+n)?.G||new Map();
const vivos=(q)=>[...de(q).values()].filter(e=>e.status!=="cancelled"), ev=(q,n,k="c")=>de(q).get(k+U(n).replace(/-/g,""));

juzga((await C.sincroniza()).conectado===false,"sin conectar no hace nada");
juzga((await pide(auth,"google-auth",null)).status===401,"un extraño no puede conectar un calendario");
juzga((await pide(auth,"google-auth","tok-karina")).status===403,"Karina tampoco: sólo la dueña");
juzga((await auth(new Request("https://x.app/.netlify/functions/google-auth?code=malo"))).status===400,"ni entrando directo con un código de otra cuenta");
juzga((await auth(new Request("https://x.app/.netlify/functions/google-auth?code=c&state=abc.123"))).status===400,"ni con un boleto inventado");
const {url}=await (await pide(auth,"google-auth","tok-itzel")).json(); const st=new URL(url).searchParams.get("state");
const vuelta=await auth(new Request(`https://x.app/.netlify/functions/google-auth?code=c&state=${st}`));
juzga(vuelta.status===200&&cals.size===2,"ella sí: se crean dos calendarios, el suyo y el de Karina");
juzga(vivos("Itzel").length===3&&vivos("Karina").length===2,"cada cita y bloqueo en el suyo; el de las dos, en ambos; la cancelada y la comida no");
juzga(ev("Itzel",1).summary==="Ana · Limpieza"&&ev("Itzel",1).start.dateTime.startsWith(f(2)+"T10:00")&&ev("Itzel",1).end.dateTime.includes("T11:00")&&/Falta su pago/.test(ev("Itzel",1).description),"con nombre, hora, duración de verdad y si falta el pago");
juzga(ev("Karina",2).summary==="Beto · Ajuste"&&!/pago/i.test(ev("Karina",2).description),"las de Karina, sin nada de dinero");
juzga(!ev("Karina",1)&&!ev("Itzel",2)&&!ev("Karina",9,"b"),"Karina no ve pacientes ni bloqueos de Itzel");
juzga(ev("Itzel",9,"b").start.date===f(4)&&ev("Itzel",9,"b").end.date===f(5),"el bloqueo de todo el día cae en su día");
juzga(!acl.length,"a Karina no se le comparte nada hasta que ella lo diga");
juzga(ev("Itzel",1).visibility==="private"&&ev("Itzel",9,"b").visibility==="private","sin compartir, lo de Itzel va privado");
juzga((await pide(ahora,"calendario-ahora","tok-karina",{accion:"karina",correo:"x@gmail.com"})).status===403&&!acl.length,"y sólo la dueña lo puede compartir");
juzga((await pide(ahora,"calendario-ahora","tok-itzel",{accion:"karina",correo:"no es correo"})).status===400&&!acl.length,"un correo mal escrito no pasa");
await pide(ahora,"calendario-ahora","tok-itzel",{accion:"karina",correo:"uno@gmail.com"});
juzga(acl.join()==="Consultorio Karina|reader|uno@gmail.com,Consultorio Itzel|reader|uno@gmail.com","se le comparten los dos y sólo para ver");
juzga(ev("Karina",2).visibility==="default"&&ev("Itzel",1).visibility==="default"&&ev("Itzel",1).summary==="Ana · Limpieza","Karina lee el nombre en sus citas y en las de Itzel, no 'ocupado'");
juzga(!/pago|Tel/i.test(ev("Itzel",1).description),"pero de los de Itzel no ve teléfono ni pagos");
juzga(ev("Itzel",9,"b").visibility==="private"&&ev("Karina",7,"b").visibility==="default","los bloqueos de Itzel le salen como ocupado, sin el motivo");
escrituras=0; await C.sincroniza(); juzga(escrituras===0,"y ya compartido tampoco reescribe de más");
await pide(ahora,"calendario-ahora","tok-itzel",{accion:"karina",correo:"dos@gmail.com"});
juzga(acl.join()==="Consultorio Karina|reader|dos@gmail.com,Consultorio Itzel|reader|dos@gmail.com","si cambia el correo, el de antes deja de verlo");
await pide(ahora,"calendario-ahora","tok-itzel",{accion:"karina",correo:""}); juzga(!acl.length&&ev("Itzel",1).visibility==="private"&&/Falta su pago/.test(ev("Itzel",1).description),"se puede dejar de compartir, y lo de Itzel vuelve a ir completo y privado");
escrituras=0; await C.sincroniza(); juzga(escrituras===0,"si no cambió nada, no toca nada");
base.citas_v2[0].hora="12:00"; base.citas_v2[1].estado="cancelada"; await C.sincroniza();
juzga(ev("Itzel",1).start.dateTime.includes("T12:00")&&ev("Karina",2).status==="cancelled","mover y cancelar en el portal se refleja");
const foto=()=>JSON.stringify([base.citas_v2,base.agenda_bloqueos_v2]), antes=foto(), I=de("Itzel");
I.set(ev("Itzel",1).id,{...ev("Itzel",1),start:{dateTime:f(2)+"T18:00:00-08:00"}});
I.set(ev("Itzel",9,"b").id,{...ev("Itzel",9,"b"),status:"cancelled"});
I.set("mano",{id:"mano",status:"confirmed",summary:"Toby",start:{dateTime:f(5)+"T09:00:00-08:00"},end:{dateTime:f(5)+"T11:00:00-08:00"}});
await C.sincroniza();
juzga(foto()===antes,"mover, borrar o agregar en Google NO cambia nada de la agenda");
juzga(ev("Itzel",1).start.dateTime.includes("T12:00")&&ev("Itzel",9,"b").status==="confirmed","lo movido o borrado regresa a como está en el portal");
juzga(I.get("mano").status==="confirmed","y lo que ella agregó a mano en Google se respeta");
base.citas_v2[0].doctora="karina"; await C.sincroniza();
juzga(ev("Itzel",1).status==="cancelled"&&ev("Karina",1)?.status==="confirmed"&&!/pago/i.test(ev("Karina",1).description),"si una cita cambia de doctora, cambia de calendario");
const n=vivos("Itzel").length+vivos("Karina").length; caeBase=true; const r=await C.sincronizaYAnota(); caeBase=false; juzga(r.error&&vivos("Itzel").length+vivos("Karina").length===n,"si la base se cae, NO borra nada de Google");
base.config_v2.find(c=>c.key==="google_tokens").value=JSON.stringify({refresh_token:"r",expiry_date:1}); vence=true; await C.sincronizaYAnota(); vence=false;
const e=JSON.parse(base.config_v2.find(c=>c.key==="google_agenda_estado").value); juzga(e.ok===false&&e.reconectar,"si Google se desconecta, queda anotado");
juzga((await pide(ahora,"calendario-ahora",null,{accion:"sincroniza"})).status===401,"sin sesión no se puede disparar");
const { createRequire }=await import("node:module"); const buz=createRequire(import.meta.url)(L+"gmail-buzon.js").handler;
juzga((await buz({queryStringParameters:{accion:"lista"},headers:{}})).statusCode===401&&(await buz({queryStringParameters:{accion:"lista"},headers:{authorization:"Bearer tok-karina"}})).statusCode===401,"el buzón de correo ya no se abre sin la sesión de la dueña");
juzga((await buz({queryStringParameters:{accion:"lista"},headers:{authorization:"Bearer tok-itzel"}})).statusCode!==401,"y a ella sí la deja pasar");
const { default:correo }=await import(L+"gmail-auth.js"); const gc=(q="")=>correo(new Request("https://x.app/.netlify/functions/gmail-auth"+q));
juzga((await pide(correo,"gmail-auth",null)).status===401&&(await pide(correo,"gmail-auth","tok-karina")).status===403&&(await gc()).status===400,"nadie más que ella puede conectar el correo del consultorio");
juzga((await gc("?code=malo")).status===400&&(await gc("?code=c&state=abc.123")).status===400&&!base.config_v2.some(c=>c.key==="gmail_tokens"),"ni meter su propia cuenta de correo por la puerta de atrás");
juzga(/accounts\.google\.com.*state=/.test((await (await pide(correo,"gmail-auth","tok-itzel")).json()).url),"y a ella sí la manda a Google");
/* las funciones que leen o escriben la base no contestan sin sesion */
const req=createRequire(import.meta.url); const abiertas=[];
for(const n of "asistente bot-portal whatsapp-send send-reminder crm-correo leer-plan leer-expediente leer-estado finanzas-ia explicar-tratamiento generate-narrativa parse-carta parse-eob parse-insurance parse-patient parse-recibo traducir sheet-tramitador consentimiento-ver consentimiento-guardar".split(" ")){
  let m;try{m=req(L+n+".js")}catch(e){if(e.code!=="MODULE_NOT_FOUND")throw e;/* paquete que solo esta en Netlify */ const {readFileSync}=await import("node:fs");if(!/esDuena\(await quienEs/.test(readFileSync(new URL(L+n+".js",import.meta.url),"utf8")))abiertas.push(n);continue;} const fn=m.handler||m.default?.handler; if(!fn){abiertas.push(n+" sin handler");continue;}
  for(const h of [{},{authorization:"Bearer falso"},...(/consent/.test(n)?[]:[{authorization:"Bearer tok-karina"}])]){const r=await fn({httpMethod:"POST",headers:h,body:"{}",queryStringParameters:{}}).catch(e=>({statusCode:"trueno "+e.message}));if(r.statusCode!==401)abiertas.push(n+" "+r.statusCode);}
}
juzga(!abiertas.length,"ninguna función del portal contesta sin sesión "+abiertas.join(", "));
{const m=req(L+"asistente.js").handler; const r=await m({httpMethod:"POST",headers:{authorization:"Bearer tok-itzel"},body:"{}",queryStringParameters:{}}).catch(()=>({}));juzga(r.statusCode!==401,"y a ella el asistente sí le contesta");}
for(const q of bien)console.log("   ok   "+q);for(const q of mal)console.log("   MAL  "+q);console.log(`\n   ${bien.length}/${bien.length+mal.length}`);process.exit(mal.length?1:0);
