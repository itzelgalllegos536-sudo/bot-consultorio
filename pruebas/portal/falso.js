// Supabase de mentiras: base en memoria con filtros de PostgREST
(() => {
const DB = window.DB = window.__SEMILLA || {};
const LOG = window.LOG = []; window.FALLA = null;
let n = 1; const uid = () => '00000000-0000-4000-9000-' + String(n++).padStart(12,'0');
const NOFILTRO = new Set(['select','order','limit','offset','on_conflict','columns']);
const val = (r,k) => { if(k.includes('->>')){const [a,b]=k.split('->>');return r[a]?.[b];} return r[k]; };
function cmp(y, op, x){
  if(op==='eq') return y!=null && String(y).toLowerCase()===x.toLowerCase();
  if(op==='neq') return y!=null && String(y)!==x;
  if(op==='is') return x==='null'? y==null : x==='not.null'? y!=null : x==='true'? y===true : x==='false'? y===false : false;
  if(y==null) return false;
  const nn = !isNaN(y)&&!isNaN(x)&&x!=='' ; const a = nn?Number(y):String(y), b = nn?Number(x):x;
  if(op==='gte') return a>=b; if(op==='lte') return a<=b; if(op==='gt') return a>b; if(op==='lt') return a<b;
  if(op==='like'||op==='ilike'){ const re=new RegExp('^'+x.replace(/[.+?^${}()|[\]\\]/g,'\\$&').replace(/[*%]/g,'.*')+'$', op==='ilike'?'i':''); return re.test(String(y)); }
  if(op==='in') return x.replace(/^\(|\)$/g,'').split(',').map(s=>s.replace(/^"|"$/g,'')).includes(String(y));
  if(op==='cs') return JSON.stringify(y).includes(x.replace(/[{}[\]]/g,''));
  throw new Error('operador '+op);
}
function parte(s){ const o=[]; let p=0,b=''; for(const c of s){ if(c==='(')p++; if(c===')')p--; if(c===','&&!p){o.push(b);b='';}else b+=c;} if(b)o.push(b); return o; }
function cond(r, k, v){
  if(k==='or'||k==='and'||k==='not.or'||k==='not.and'){ const l=parte(v.replace(/^\(|\)$/g,'').replace(/^\(/,'')); const f=l.map(e=>{const m=e.match(/^(or|and)(\(.*\))$/); if(m) return cond(r,m[1],m[2]); const i=e.indexOf('.'); return cond(r,e.slice(0,i),e.slice(i+1));}); const z=k.endsWith('or')?f.some(Boolean):f.every(Boolean); return k.startsWith('not')?!z:z; }
  let no=false; if(v.startsWith('not.')){no=true;v=v.slice(4);} const i=v.indexOf('.'); const z=cmp(val(r,k),v.slice(0,i),v.slice(i+1));
  return no?!z:z;
}
function dispara(t,op,r){ // los triggers de su base
  if(t==='tratamientos_v2'){ const p=(DB.planes_v2||[]).find(x=>x.id===r.plan_id); if(r.completado&&p?.es_seguro&&r.reclamo_estado==='no_aplica'){r.reclamo_estado='por_enviar';r.fecha_completado=r.fecha_completado||new Date().toISOString().slice(0,10);} if(p&&!p.es_seguro) r.reclamo_estado='no_aplica'; }
  if(t==='pagos_v2'&&op==='I'&&r.origen==='aseguradora'&&r.tratamiento_id){const x=(DB.tratamientos_v2||[]).find(y=>y.id===r.tratamiento_id); if(x)x.reclamo_estado='pagado';}
}
function sellaOrto(r,b){ const L=['aclaraciones','visible_portal','cita_id'];
  if(r.sellada_en&&r.sello){ for(const k of Object.keys(b)) if(!L.includes(k)&&JSON.stringify(b[k])!==JSON.stringify(r[k])) return 'Esa nota ya está sellada: no se puede cambiar';
    if(b.aclaraciones){ const n=(r.aclaraciones||[]).length; if(b.aclaraciones.length!==n+1) return 'Esa nota ya está sellada: solo se le agregan aclaraciones'; Object.assign(b.aclaraciones[n],{en:new Date().toISOString(),quien:'Dra. Itzel Gallegos'}); } }
  else if(b.sellada_en){ b.sellada_en=new Date().toISOString(); b.sellada_por='Dra. Itzel Gallegos'; b.sello='A1B2C3D4E5F6'; } return null; }
const J=(d,s=200)=>new Response(d==null?'':JSON.stringify(d),{status:s,headers:{'Content-Type':'application/json'}});
const err=(msg,code,s=400)=>J({message:msg,code},s);
const nomP=id=>{const p=(DB.pacientes_v2||[]).find(x=>x.id===id)||{};return ((p.nombre||'')+' '+(p.apellidos||'')).trim();};
window.VISTAS = {
 claims_tablero_v2:()=>(DB.claims_v2||[]).map(c=>{const l=(DB.claim_lineas_v2||[]).filter(x=>x.claim_id===c.id);return {...c,paciente:nomP(c.paciente_id),lineas:l.length,total_cobrado:l.reduce((s,x)=>s+(+x.monto_cobrado||0),0),total_pagado:l.reduce((s,x)=>s+(+x.monto_pagado||0),0),docs_listos:(DB.claim_docs_v2||[]).filter(d=>d.claim_id===c.id&&d.listo).length};}),
 claims_por_cobrar_v2:()=>(DB.claim_lineas_v2||[]).filter(l=>['en_claim','enviado','no_pagado'].includes(l.estado)).map(l=>{const c=(DB.claims_v2||[]).find(x=>x.id===l.claim_id)||{};return {...l,linea_id:l.id,estado_linea:l.estado,paciente_id:c.paciente_id,aseguradora:c.aseguradora,periodo:c.periodo,estado_claim:c.estado,enviado_at:c.enviado_at,paciente:nomP(c.paciente_id)};}),
 debo_especialista_v2:()=>(DB.tratamientos_v2||[]).filter(t=>t.especialista_id).map(t=>({tratamiento_id:t.id,especialista_id:t.especialista_id,nombre:t.nombre,le_toca:t.costo_especialista||0,pagado:!!t.pagado_especialista}))
};
const real = window.fetch;
window.fetch = async (u,o={}) => {
  u = new URL(typeof u==='string'?u:u.url, location.href); const m=(o.method||'GET').toUpperCase();
  if(!u.pathname.includes('/rest/v1/')){ LOG.push({m,u:u.href.slice(0,160),b:o.body&&String(o.body).slice(0,600),fuera:true}); return window.FUERA? window.FUERA(u,o,J) : J({error:'sin red'},503); }
  const t=u.pathname.split('/rest/v1/')[1];
  if(t.startsWith('rpc/')){ LOG.push({m,t,b:o.body}); return J({ok:true}); }
  if(window.FALLA && window.FALLA(m,t,u)){ throw new TypeError('Failed to fetch'); }
  if(!DB[t]) DB[t]=[];
  const q=[...u.searchParams]; const pasa=r=>q.every(([k,v])=>NOFILTRO.has(k)||cond(r,k,v));
  const b=o.body?JSON.parse(o.body):null;
  const E0=window.ESQ||null;
  if(E0){ if(!E0.cols[t]){ (window.NOTABLA=window.NOTABLA||{})[t]=1; return err(`relation "public.${t}" does not exist`,'42P01',404); }
    const usa=new Set(); const saca=(k,v)=>{ if(k==='or'||k==='and'){ parte(v.replace(/^\(|\)$/g,'')).forEach(e=>{const mm=e.match(/^(or|and)(\(.*\))$/); mm?saca(mm[1],mm[2]):usa.add(e.split('.')[0]);}); } else if(k==='order') v.split(',').forEach(x=>usa.add(x.split('.')[0])); else if(k==='select') parte(v).forEach(x=>{ if(x!=='*'&&!x.includes('(')) usa.add(x.split(':').pop().trim()); }); else if(!NOFILTRO.has(k)) usa.add(k); };
    q.forEach(([k,v])=>saca(k,v));
    for(const k of usa) if(k&&!E0.cols[t].includes(k.split('->')[0])){ const F=(window.MALCONSULTA=window.MALCONSULTA||{}); F[t+'.'+k]=(F[t+'.'+k]||0)+1; return err(`column ${t}.${k} does not exist`,'42703'); } }
  if(m!=='GET') LOG.push({m,t,q:decodeURIComponent(u.search),b});
  const esq=(window.ESQUEMA||{})[t];
  if(b&&esq) for(const f of [].concat(b)) for(const k of Object.keys(f)) if(!esq.includes(k)){ (window.SOBRAN=window.SOBRAN||{}); (SOBRAN[t]=SOBRAN[t]||new Set()).add(k); return err(`Could not find the '${k}' column of '${t}' in the schema cache`,'PGRST204'); }
  if(m==='GET'){
    let f=(window.VISTAS[t]?window.VISTAS[t]():DB[t]).filter(pasa).map(r=>({...r}));
    const or=q.filter(x=>x[0]==='order').flatMap(x=>x[1].split(',')).map(x=>x.split('.'));
    f.sort((a,b)=>{for(const [k,...d] of or){let x=val(a,k),y=val(b,k); if(x==y)continue; if(x==null)return d.includes('nullsfirst')?-1:1; if(y==null)return d.includes('nullsfirst')?1:-1; const c=x<y?-1:1; return d.includes('desc')?-c:c;}return 0;});
    const lim=u.searchParams.get('limit'); if(lim) f=f.slice(0,+lim); return J(f);
  }
  const E=window.ESQ||null;
  if(b&&E&&m!=='GET') for(const f of [].concat(b)){
    if(!E.cols[t]) return err(`relation "public.${t}" does not exist`,'42P01',404);
    for(const k of Object.keys(f)) if(!E.cols[t].includes(k)){ (window.SOBRAN=window.SOBRAN||{}); (SOBRAN[t]=SOBRAN[t]||{})[k]=1; return err(`Could not find the '${k}' column of '${t}' in the schema cache`,'PGRST204'); }
    if(m==='POST') for(const k of E.oblig[t]) if(k!=='id'&&f[k]==null&&!u.searchParams.get('on_conflict')){ (window.CHOCA=window.CHOCA||[]).push([t,'falta '+k]); return err(`null value in column "${k}" of relation "${t}" violates not-null constraint`,'23502'); }
    for(const [k,l] of Object.entries(E.chk[t]||{})) if(f[k]!=null&&!l.includes(String(f[k]))){ (window.CHOCA=window.CHOCA||[]).push([t,k,f[k]]); return err(`new row for relation "${t}" violates check constraint "${t}_${k}_check"`,'23514'); }
    if((t==='pagos_v2'||t==='gastos_v2')&&'monto' in f&&!(Number(f.monto)>0)){ (window.CHOCA=window.CHOCA||[]).push([t,'monto',f.monto]); return err('violates check constraint monto','23514'); }
    for(const [k,ty] of Object.entries(E.tipos[t])) if(f[k]!=null){ const v=f[k];
      const mal = ty==='uuid'? !/^([0-9a-f-]{36}|[a-z]+-?\w*)$/i.test(v) : ty==='date'? !/^\d{4}-\d\d-\d\d/.test(v) : (ty==='numeric'||ty==='integer'||ty==='smallint')? (v===''||isNaN(v)||(ty!=='numeric'&&!Number.isInteger(Number(v)))) : ty==='boolean'? typeof v!=='boolean' : false;
      if(mal){ (window.CHOCA=window.CHOCA||[]).push([t,k+':'+ty,v]); return err(`invalid input syntax for type ${ty}: "${v}"`,'22P02'); } }
  }
  if(E&&t==='notas_clinicas_v2'&&(m==='PATCH'||m==='DELETE')){ (window.CHOCA=window.CHOCA||[]).push([t,m,'trigger']); return err('Las notas no se pueden modificar','P0001'); }
  if(E&&t==='firmas_recibo_v2'&&(m==='PATCH'||m==='DELETE')) return err('no se modifica','P0001');
  const ahora=new Date().toISOString();
  if(m==='POST'){ const oc=u.searchParams.get('on_conflict'); const out=[];
    for(const r of [].concat(b)){ if(oc){const e=DB[t].find(x=>oc.split(',').every(k=>String(x[k])===String(r[k]))); if(e){Object.assign(e,r);out.push({...e});continue;}}
      const f={id:uid(),created_at:ahora,...(t==='tratamientos_v2'?{reclamo_estado:'no_aplica'}:{}),...r}; if(t==='ortodoncia_citas_v2') sellaOrto({},f); dispara(t,'I',f); if(r.id&&DB[t].some(x=>x.id===r.id)) return err('duplicate key','23505',409); DB[t].push(f); out.push({...f}); }
    return J(out,201); }
  if(m==='PATCH'){ const a=DB[t].filter(pasa); if(t==='ortodoncia_citas_v2') for(const r of a){ const z=sellaOrto(r,b); if(z) return err(z,'P0001'); } a.forEach(r=>{Object.assign(r,b);dispara(t,'U',r);}); return J(a.map(r=>({...r}))); }
  if(m==='DELETE'){ const quita=DB[t].filter(pasa); if(t==='ortodoncia_citas_v2'&&quita.some(r=>r.sello)) return err('Esa nota ya está sellada: no se puede borrar','P0001'); DB[t]=DB[t].filter(r=>!quita.includes(r)); return J(quita); }
};
const ses={access_token:'tok',expires_at:Date.now()/1000+3600,user:{id:'u-itzel',email:'itzel@x'}};
window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:ses}}),refreshSession:async()=>({data:{session:ses}}),getUser:async()=>({data:{user:ses.user}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({})},
  storage:{from:()=>({upload:async(r)=>({data:{path:r},error:null}),createSignedUrl:async(r)=>({data:{signedUrl:'data:,'+r},error:null}),createSignedUrls:async(l)=>({data:l.map(p=>({path:p,signedUrl:'data:,'})),error:null}),remove:async()=>({error:null}),getPublicUrl:r=>({data:{publicUrl:'data:,'}}),list:async()=>({data:[]})}),getBucket:async()=>({data:{public:false}}),listBuckets:async()=>({data:[]})},
  from:()=>({select:async()=>({data:[],error:null})}),channel:()=>({on(){return this},subscribe(){return this}}),removeChannel(){}})};
})();
