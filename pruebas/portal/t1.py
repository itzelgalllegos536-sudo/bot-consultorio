from banco import *
b=Banco(); J=b.js
def paso(n,f):
    e=len(b.err); c=len(b.con); ch=len(J("window.CHOCA||[]")); av0=J("window.__AV.length")
    try: r=f()
    except Exception as x: r='EXC '+str(x)[:200]
    b.esp(500)
    print('▸',n,'|',r if r is not None else '','| avisos',J("window.__AV.slice(%d)"%av0),'| choca',J("(window.CHOCA||[]).slice(%d)"%ch),'|',b.err[e:],[x for x in b.con[c:]][:2])
J("()=>{window.__AV=[];const a=window.aviso;window.aviso=(t,k)=>{__AV.push((k||'')+':'+t);return a(t,k)};window.FUERA=(u,o,R)=>R({ok:true,whatsapp:'texto'},200)}")
hoy=f(0)
paso('cita nueva',lambda:J("""async()=>{await nuevaCita('%s','10:00',{_pacs:[DB.pacientes_v2[0]],_sel:['p1']});S.nc.pacs=[DB.pacientes_v2[0]];S.nc.fecha='%s';S.nc.hora='10:00';S.nc.min=120;S.nc.dra='itzel';S.nc.trats=[{catalogo_id:'c2',nombre:'Resina',min:120}];S.nc.cat='c2';await guardaCita();return JSON.stringify(DB.citas_v2)}"""%(hoy,hoy)))
cid=J("DB.citas_v2[0]?.id")
paso('ver cita',lambda:J("async i=>{await verCita(i);return document.querySelector('.modal,#modal')?.innerText?.slice(0,200)}",cid))
paso('llegó',lambda:J("i=>accionCita(i,'llego')",cid))
paso('odontograma caries 16 MO',lambda:J("""async()=>{abrePaciente('p1','odonto');await new Promise(r=>setTimeout(r,300));const o={};pegaDiente(o,16,{cm:{M:'caries',O:'caries'},interes:true});ponOdo(o);await guardaOdo(o,'x');return JSON.stringify(DB.historia_clinica_v2[0].odontograma)}"""))
paso('de la revisión al plan',lambda:J("async()=>{await guardaArmado(false);return JSON.stringify(DB.tratamientos_v2)}"))
paso('agrega corona a mano',lambda:J("""async()=>{S.ficha=await cargaFicha('p1');nuevaLinea();S.nl.sel={c3:{id:'c3',nombre:'Corona',piezas:['26'],cant:1,cita:2}};await guardaNuevaLineaPlan();return DB.tratamientos_v2.map(t=>t.nombre+' '+t.precio+' '+t.lab_nombre).join(', ')}"""))
paso('cerrar cita',lambda:J("async i=>{await cerrarCita(i,'p1');return DB.citas_v2[0].estado+' '+S.pestana}",cid))
paso('terminar y cobrar mixto',lambda:J("""async()=>{S.ficha=await cargaFicha('p1');const t=DB.tratamientos_v2[0].id;finalizarCita(t);FZ.mixto=true;fzCobro();FZ.efe=500;FZ.tar=fzCargo()-500;await guardaFinalizar();return JSON.stringify(DB.pagos_v2)}"""))
paso('abono suelto',lambda:J("""async()=>{S.ficha=await cargaFicha('p1');cobrar();$('pg-m').value=300;await guardaPago('');return JSON.stringify(DB.pagos_v2)}"""))
print(json.dumps(b.choques(),ensure_ascii=False)); print(b.dial)
b.fin()
