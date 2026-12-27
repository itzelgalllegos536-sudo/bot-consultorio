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
 agenda_bloqueos_v2:[{id:U(9),fecha:f(4),todo_el_dia:true,motivo:"Fin de año",doctora:"itzel",duro:true},{id:U(8),fecha:null,hora_ini:"14:00:00",hora_fin:"15:00:00",motivo:"comida"}],
 perfiles_v2:[{id:"u-itzel",rol:"dueña"},{id:"u-karina",rol:"ortodoncista"}]};
let caeBase=false, vence=false; const G=new Map(); let calendarios=0, escrituras=0;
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
  if(p==="/calendars"&&m==="POST"){calendarios++;return R({id:"cal@g"});}
  if(p==="/calendars/cal%40g")return R({id:"cal@g"});
  const id=p.split("/events/")[1];const b=o.body?JSON.parse(o.body):null;const norm=(e)=>{for(const k of["start","end"])if(e[k]?.dateTime&&e[k].dateTime.length===19)e[k]={...e[k],dateTime:e[k].dateTime+"-08:00"};return e;};
  if(m!=="GET")escrituras++;
  if(m==="GET")return R({items:[...G.values()]});
  if(m==="POST"){if(!/^[a-v0-9]{5,}$/.test(b.id))return R({e:"id"},400);if(G.has(b.id))return R({},409);G.set(b.id,norm(b));return R(b);}
  if(m==="PUT"){G.set(id,norm({...b,id}));return R(b);}
  if(m==="DELETE"){if(!G.has(id))return R({},410);G.set(id,{...G.get(id),status:"cancelled"});return new Response(null,{status:204});}}
 throw new Error("fetch inesperado "+u);};
const { default:auth }=await import(L+"google-auth.js"), { default:ahora }=await import(L+"calendario-ahora.mjs");
const C=await import(L+"lib/calendario.mjs");
const pide=(fn,p,t,b)=>fn(new Request("https://x.app/.netlify/functions/"+p,{method:"POST",headers:t?{authorization:"Bearer "+t}:{},body:JSON.stringify(b||{})}));
const vivos=()=>[...G.values()].filter(e=>e.status!=="cancelled"), ev=(n,k="c")=>G.get(k+U(n).replace(/-/g,""));

juzga((await C.sincroniza()).conectado===false,"sin conectar no hace nada");
juzga((await pide(auth,"google-auth",null)).status===401,"un extraño no puede conectar un calendario");
juzga((await pide(auth,"google-auth","tok-karina")).status===403,"Karina tampoco: sólo la dueña");
juzga((await auth(new Request("https://x.app/.netlify/functions/google-auth?code=malo"))).status===400,"ni entrando directo con un código de otra cuenta");
juzga((await auth(new Request("https://x.app/.netlify/functions/google-auth?code=c&state=abc.123"))).status===400,"ni con un boleto inventado");
const {url}=await (await pide(auth,"google-auth","tok-itzel")).json(); const st=new URL(url).searchParams.get("state");
const vuelta=await auth(new Request(`https://x.app/.netlify/functions/google-auth?code=c&state=${st}`));
juzga(vuelta.status===200&&calendarios===1,"ella sí: se conecta y se crea el calendario Consultorio");
juzga(vivos().length===3,"suben las 2 citas y el bloqueo; la cancelada y la comida no");
juzga(ev(1).summary==="Ana · Limpieza"&&ev(1).start.dateTime.startsWith(f(2)+"T10:00")&&ev(1).end.dateTime.includes("T11:00")&&/Falta su pago/.test(ev(1).description),"con nombre, hora, duración de verdad y si falta el pago");
juzga(ev(2).summary==="Karina · Beto · Ajuste"&&ev(2).end.dateTime.includes("T17:30")&&!/pago/i.test(ev(2).description),"las de Karina, marcadas y sin nada de dinero");
juzga(ev(9,"b").start.date===f(4)&&ev(9,"b").end.date===f(5),"el bloqueo de todo el día cae en su día");
escrituras=0; await C.sincroniza(); juzga(escrituras===0,"si no cambió nada, no toca nada");
base.citas_v2[0].hora="12:00"; base.citas_v2[1].estado="cancelada"; await C.sincroniza();
juzga(ev(1).start.dateTime.includes("T12:00")&&ev(2).status==="cancelled","mover y cancelar en el portal se refleja");
G.set(ev(1).id,{...ev(1),start:{dateTime:f(2)+"T18:00:00-08:00"}}); await C.sincroniza();
juzga(ev(1).start.dateTime.includes("T12:00")&&base.citas_v2[0].hora==="12:00","arrastrar una cita en el teléfono NO mueve a la paciente");
G.set(ev(1).id,{...ev(1),status:"cancelled"}); await C.sincroniza(); juzga(ev(1).status==="confirmed"&&base.citas_v2[0].estado==="pendiente","ni borrarla la cancela");
G.set("telefono1",{id:"telefono1",status:"confirmed",summary:"Dentista de Toby",start:{dateTime:f(5)+"T09:00:00-08:00"},end:{dateTime:f(5)+"T11:00:00-08:00"}});
await C.sincroniza(); const nb=base.agenda_bloqueos_v2.find(b=>b.motivo==="Dentista de Toby");
juzga(nb&&nb.fecha===f(5)&&nb.hora_ini==="09:00"&&nb.hora_fin==="11:00"&&nb.doctora==="itzel"&&nb.duro,"lo que pone en el teléfono cierra ese horario, sólo a ella");
await C.sincroniza(); juzga(base.agenda_bloqueos_v2.filter(b=>b.motivo==="Dentista de Toby").length===1&&vivos().filter(e=>/Toby/.test(e.summary)).length===1,"y no se duplica");
const idT="b"+nb.id.replace(/-/g,""); G.set(idT,{...G.get(idT),start:{dateTime:f(6)+"T15:00:00-08:00"},end:{dateTime:f(6)+"T16:00:00-08:00"}}); await C.sincroniza();
juzga(base.agenda_bloqueos_v2.find(b=>b.id===nb.id).fecha===f(6)&&base.agenda_bloqueos_v2.find(b=>b.id===nb.id).hora_ini==="15:00","moverlo en el teléfono lo mueve en la agenda");
G.set(idT,{...G.get(idT),status:"cancelled"}); await C.sincroniza(); juzga(!base.agenda_bloqueos_v2.some(b=>b.id===nb.id),"y borrarlo lo quita de la agenda");
G.set("vaca",{id:"vaca",status:"confirmed",summary:"Vacaciones",start:{date:f(10)},end:{date:f(13)}}); await C.sincroniza();
juzga(base.agenda_bloqueos_v2.filter(b=>b.motivo==="Vacaciones").map(b=>b.fecha).sort().join()===[f(10),f(11),f(12)].join(),"unas vacaciones de 3 días cierran los 3");
await C.sincroniza();
const n=vivos().length; caeBase=true; const r=await C.sincronizaYAnota(); caeBase=false; juzga(r.error&&vivos().length===n,"si la base se cae, NO borra nada de Google");
base.config_v2.find(c=>c.key==="google_tokens").value=JSON.stringify({refresh_token:"r",expiry_date:1}); vence=true; await C.sincronizaYAnota(); vence=false;
const e=JSON.parse(base.config_v2.find(c=>c.key==="google_agenda_estado").value); juzga(e.ok===false&&e.reconectar,"si Google se desconecta, queda anotado");
juzga((await pide(ahora,"calendario-ahora",null,{accion:"sincroniza"})).status===401,"sin sesión no se puede disparar");
const { createRequire }=await import("node:module"); const buz=createRequire(import.meta.url)(L+"gmail-buzon.js").handler;
juzga((await buz({queryStringParameters:{accion:"lista"},headers:{}})).statusCode===401&&(await buz({queryStringParameters:{accion:"lista"},headers:{authorization:"Bearer tok-karina"}})).statusCode===401,"el buzón de correo ya no se abre sin la sesión de la dueña");
juzga((await buz({queryStringParameters:{accion:"lista"},headers:{authorization:"Bearer tok-itzel"}})).statusCode!==401,"y a ella sí la deja pasar");
for(const q of bien)console.log("   ok   "+q);for(const q of mal)console.log("   MAL  "+q);console.log(`\n   ${bien.length}/${bien.length+mal.length}`);process.exit(mal.length?1:0);
