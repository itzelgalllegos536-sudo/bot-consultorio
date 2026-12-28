# nombres iguales, primera vez al claim, ortodoncia conectada
from banco import *
bien=mal=0
def ok(c,q,d=''):
    global bien,mal
    bien+=bool(c); mal+=not c; print('   ok  ' if c else '   MAL ',q,'' if c else d)
def cierra():
    ch=b.choques(); ok(not ch['choca'] and not b.err and not ch['malconsulta'] and not ch['sobran'],'la base no rechazó nada y nada tronó',[ch,b.err,J('__AV')]); b.fin()
def reng(): return J("()=>S.ficha.calc.reng.map(r=>[r.nombre,r.cdt,r.nombreSeguro,r.precio,r.cubre,r.delPaciente,r.grupo])")

print('— Primera vez'); b=Banco(); J=b.js
J("()=>abrePaciente('p2','plan')"); b.esp(400)
J("async()=>{nuevaLinea();S.nl.sel={c2:{id:'c2',nombre:'Resina',codigo_cdt:'D2392',piezas:['11'],caras:{'11':['M']},cant:1,cita:2}};await guardaNuevaLineaPlan();}"); b.esp(600)
R=reng(); pv=[x for x in R if x[1] in('D0150','D0210','D0350')]
ok(len(pv)==3 and round(sum(x[3] for x in pv))==1800,'la primera vez entra con sus tres códigos y suma US$100',R)
ok(all(x[6]=='preventivo' and x[4]>0 and x[5]==0 for x in pv),'su póliza al 100% la cubre',pv)
ok([x for x in R if x[0]=='Resina'][0][1:3]==['D2330','Resin-based composite, one surface, anterior'],'la resina del 11 va como diente de enfrente',R)
J("()=>{DB.citas_v2=[{id:'cc1',paciente_id:'p2',nombre:'John',fecha:hoyISO(),hora:'10:00',estado:'confirmada',doctora:'itzel',tratamiento:'Consulta de primera vez',llego_en:hoyISO()}]}")
J("()=>abreCaja('p2',{cita:'cc1'})"); b.esp(700); ok(J("C.L.filter(l=>l.on).length")==3 and not J("C.L.some(l=>l.tipo=='nuevo')"),'su consulta abre la caja con esos tres, sin duplicar la consulta',J("C.L.map(l=>l.nombre+l.on)")); b.foto('g1.png')
J("()=>cajaToca(C.L.find(l=>/Foto/.test(l.nombre)).k)"); J("()=>guardaCaja()"); b.esp(900)
li=b.db('claim_lineas_v2'); ok(sorted(x['codigo_cdt'] for x in li)==['D0150','D0210'] and sorted(round(x['monto_cobrado']) for x in li)==[35,50],'al claim solo van las que sí se hicieron, a su precio',li)
ok(all(x['fecha_servicio']==f(0) for x in li),'con la fecha de ese día')
J("()=>{ir('config')}"); b.esp(300)
cierra()

print('— El renglón viejo de US$100'); s=semilla(); s['planes_v2']=[dict(id='pl2',paciente_id='p2',titulo='Plan',estado='activo',moneda='MXN',es_seguro=True,tipo_cambio=18,created_at=f(-9))]
s['tratamientos_v2']=[dict(id='tv',plan_id='pl2',nombre='Trámite inicial de aseguranza',categoria='administrativo',precio=1800,completado=True,fecha_terminado=f(-5),orden=0,reclamo_estado='no_aplica',pagado_monto=1800)]
s['pagos_v2']=[dict(id='pg1',paciente_id='p2',plan_id='pl2',tratamiento_id='tv',monto=1800,moneda='MXN',tipo_cambio=18,metodo='Efectivo',origen='paciente',fecha=f(-5))]
b=Banco(s); J=b.js; J("()=>abrePaciente('p2','plan')"); b.esp(500); J("()=>abreTrat('tv')"); b.esp(200); ok('Cobrárselo a su aseguranza' in J("$('caja').innerText"),'trae el botón'); J("()=>pvConvierte('tv')"); b.esp(200); b.foto('g2.png'); J("()=>{$('pv-D0210').click();$('pv-D0330').click()}"); J("()=>pvConvierteYa('tv')"); b.esp(900)
t=b.db('tratamientos_v2'); P=b.db('pagos_v2'); li=b.db('claim_lineas_v2')
ok(sorted(x['codigo_cdt'] for x in t)==['D0150','D0330','D0350'] and sum(x['precio'] for x in t)==1800,'queda en lo que se le hizo, mismo total',t)
ok(sum(x['monto'] for x in P)==1800 and len(P)==3 and all(x['tratamiento_id'] for x in P),'lo que ya pagó no se pierde ni se duplica',P)
ok(len(li)==3 and all(x['fecha_servicio']==f(-5) for x in li),'y entra al claim con la fecha en que se hizo, no la de hoy',li); cierra()

print('— Mis nombres y los de ellos'); s=semilla(); s['catalogo_tratamientos']+= [dict(id='c5',nombre='Corona de zirconia',categoria='Corona',precio=8000,activo=True,moneda='MXN'),dict(id='c6',nombre='Extracción',categoria='Cirugía',precio=900,activo=True,moneda='MXN'),dict(id='c7',nombre='Guarda oclusal',categoria='Otros',precio=2000,activo=True,moneda='MXN')]
b=Banco(s); J=b.js; J("()=>ir('catalogo')"); b.esp(500); ok('3 sin igualar' in J("$('hoja').innerText"),'el catálogo dice cuántos faltan',J("$('hoja').innerText")[:300]); J("()=>igualaCatalogo()"); b.esp(250); b.foto('g3.png')
ok(J("_igual.map(x=>x.c.nombre+':'+(x.k||'?')).join()")=='Corona de zirconia:D2740,Extracción:?,Guarda oclusal:?','propone el que es seguro y pregunta los otros',J("_igual.map(x=>x.c.nombre+':'+(x.k||'?')).join()"))
J("()=>igualaUno(1)"); b.esp(200); b.foto('g4.png'); J("()=>escogeCdtYa('D7140')"); b.esp(200); J("()=>igualaGuarda()"); b.esp(500); c={x['id']:x for x in b.db('catalogo_tratamientos')}; ok(c['c5']['codigo_cdt']=='D2740' and c['c5']['nombre_en'] and c['c6']['codigo_cdt']=='D7140' and not c['c7'].get('codigo_cdt'),'se guardan solo los escogidos')
for q,e in (('profilaxis','Limpieza dental'),('cleaning','Limpieza dental'),('root canal','Endodoncia'),('empaste','Resina'),('D2740','Corona'),('zirconia','Corona de zirconia')):
    r=J("q=>S.catalogo.filter(c=>cuadraTrat(c,q)).map(c=>c.nombre)",q); ok(e in r,f'buscar "{q}" encuentra {e}',r)
J("()=>abrePaciente('p2','plan')"); b.esp(400); J("async()=>{nuevaLinea();lineaSuelta();const id=Object.keys(S.nl.sel)[0];Object.assign(S.nl.sel[id],{nombre:'Guarda para dormir',precio:2000,piezas:['']});await guardaNuevaLineaPlan();}"); b.esp(600); J("()=>cerrarModal()"); J("()=>refrescaFicha()"); b.esp(500)
g=[x for x in b.db('tratamientos_v2') if x['nombre'].startswith('Guarda')][0]; ok(not g.get('codigo_cdt'),'algo con duda no lleva código inventado',g); J("i=>cambiaCdtTrat(i)",g['id']); b.esp(200); J("()=>escogeCdtYa('D9944')"); b.esp(500)
ok(b.db('tratamientos_v2')[-1]['codigo_cdt']=='D9944' or [x for x in b.db('tratamientos_v2') if x['id']==g['id']][0]['codigo_cdt']=='D9944','lo escoges una vez'); ok(J("entiendeCdt('Guarda para dormir').cdt")=='D9944' and [x for x in b.db('config_v2') if x['key']=='alias_cdt'],'y la siguiente ya se lo sabe',b.db('config_v2'))
J("()=>{const id=S.ficha.trats[0].id;S.ficha.trats[0].nombre}"); J("()=>{S.pestana='odonto'}")
J("()=>{S.ficha.historia={odontograma:{'11':{estado:'caries',caras:['M']},'36':{estado:'caries',caras:['M','O']}}}}"); ok(J("()=>['11','36'].map(n=>proponeDe(n).out.map(o=>o.codigo_cdt).join()).join('|')")=='D2330|D2392','del odontograma: 11 con código de enfrente, 36 de muela',J("()=>['11','36'].map(n=>proponeDe(n))")); cierra()

print('— Claim con código equivocado'); s=semilla(); s['claims_v2']=[dict(id='cl1',paciente_id='p2',aseguradora='MetLife',periodo=f(0)[:7],estado='borrador')]; s['claim_lineas_v2']=[dict(id='li1',claim_id='cl1',codigo_cdt='D2391',descripcion='Resina',pieza_fdi='11',superficies='M',fecha_servicio=f(0),monto_cobrado=80,estado='en_claim')]
b=Banco(s); J=b.js; J("()=>irAClaim('cl1')"); b.esp(600); ok('va como D2330' in J("$('hoja').innerText"),'lo avisa antes de mandarlo',J("$('hoja').innerText")[:400]); b.foto('g5.png'); J("()=>corrigeCodigos()"); b.esp(500); ok(b.db('claim_lineas_v2')[0]['codigo_cdt']=='D2330' and 'va como' not in J("$('hoja').innerText"),'y se corrige con un toque'); cierra()

print('— Ortodoncia, paciente que paga de su bolsa'); s=semilla(); ini=(hoy.replace(day=1)-datetime.timedelta(days=40)).replace(day=5).isoformat()
s['ortodoncia_v2']=[dict(id='o1',paciente_id='p1',lo_hace='karina',estado='activo',ajuste_valor=900,meses=24,mes_inicio=ini,colocacion=5000,citas_estimadas=24,frecuencia_semanas=4,aparato='bracket_metalico',arcadas='ambas',created_at=f(-60))]
s['ortodoncia_citas_v2']=[dict(id='oc%d'%i,caso_id='o1',numero=i,fecha_prog=f(-60+28*(i-1)),estado='asistio' if i==1 else 'pendiente',fecha_real=ini if i==1 else None) for i in range(1,25)]
s['pagos_v2']=[dict(id='pg0',paciente_id='p1',caso_id='o1',monto=5000,moneda='MXN',metodo='Efectivo',origen='ortodoncia',concepto='Colocación de ortodoncia',fecha=ini)]
s['citas_v2']=[dict(id='cc1',paciente_id='p1',nombre='Rosa Local',fecha=f(0),hora='10:00',estado='confirmada',doctora='karina',tratamiento='Ajuste de ortodoncia',duracion_min=60,llego_en=f(0))]
b=Banco(s,h=1000); J=b.js; J("()=>abrePaciente('p1','orto')"); b.esp(600); x=J("$('hoja').innerText"); ok('seguranza' not in x and 'cheque' not in x.lower(),'sin aseguranza no le habla de cheques',x[:900]); ok('Ha pagado' in x or 'HA PAGADO' in x,'enseña lo que ha pagado él'); b.foto('g6.png',True)
mes=J("S.ficha.ortoCalc.mesActual"); d=J("S.ficha.ortoCalc.debe.map(x=>x.n)"); ok(d==[1],'el mes que vino y no se cobró sale como pendiente',[d,mes])
J("()=>abreCaja('p1',{cita:'cc1'})"); b.esp(700); on=J("C.L.filter(l=>l.on).map(l=>l.nombre+' '+l.monto)"); ok(len(on)==2 and all(' 900' in z for z in on) and not J("C.L.some(l=>l.tipo=='nuevo')"),'su cita abre con lo que debe y el ajuste de este mes, sin meterlo al plan',on); b.foto('g7.png')
J("()=>cajaPon('Efectivo')"); J("()=>guardaCaja()"); b.esp(1000); oc=b.db('ortodoncia_citas_v2'); ok(oc[1]['estado']=='asistio' and oc[1]['fecha_real']==f(0) and oc[1]['cita_id']=='cc1','al cobrar, su visita queda sola en la bitácora',oc[1]); ok(b.db('citas_v2')[0]['estado']=='completada','la cita queda cerrada'); ok(b.db('ortodoncia_v2')[0]['ultimo_ajuste']==f(0),'y el último ajuste es hoy')
c=J("S.ficha.ortoCalc"); ok(c['ajustesPagados']==2 and c['pago']==6800 and not c['tocaPagar'] and not c['debe'],'la cuenta del caso ya cuenta sus pagos',c); ok(J("S.ficha.calc.resumen.aFavor")==0,'y no se le inventa saldo en el plan'); b.foto('g8.png')
J("()=>ortoAnota('o1',ortoDeCita('cc1'))"); b.esp(700); ok('Cita 2' in J("$('caja').innerText"),'de ahí pasa a anotar el arco'); J("()=>{$('oc-arco').selectedIndex=2;return ortoCitaGuardar('oc2')}"); b.esp(500)
J("()=>ortoAgenda('oc3')"); b.esp(700); ok(J("[S.nc.dra,S.nc.min,S.nc.trats.length,S.nc.trats[0].nombre].join()")=='karina,60,1,Ajuste de ortodoncia','la siguiente se agenda con Karina, 1 hora',J("[S.nc.dra,S.nc.min,S.nc.trats]")); J("d=>{S.nc.fecha=d;S.nc.hora='11:00';return guardaCita()}",f(28)); b.esp(700); n=b.db('citas_v2')[-1]; ok(b.db('ortodoncia_citas_v2')[2]['cita_id']==n['id'] and n['doctora']=='karina','y queda amarrada a la agenda',[n,b.db('ortodoncia_citas_v2')[2]])
J("()=>ortoAbrir('o1')"); b.esp(500); L=b.db('ortodoncia_citas_v2'); ok(L[3]['fecha_prog']==f(56) and L[23]['fecha_prog']==f(28*22),'las que siguen se recorren cada 4 semanas',[L[3],L[23]]); ok('Agendada' in J("$('hoja').innerText") and '11:00' in J("$('hoja').innerText"),'el caso enseña su cita de verdad',J("$('hoja').innerText")[:700]); b.foto('g9.png'); J("i=>accionCita(i,'no_asistio')",n['id']); b.esp(500); ok(b.db('ortodoncia_citas_v2')[2]['estado']=='falto','si no viene, la falta se anota sola')
J("()=>abreCaja('p1',{cita:'cc1'})"); b.esp(600); ok(J("cajaCuenta().total")==0,'abrir otra vez no vuelve a cobrar el mes',J("C.L")); cierra()

print('— Un caso que ya venía de antes'); s=semilla(); s['ortodoncia_v2']=[dict(id='o1',paciente_id='p1',lo_hace='karina',estado='activo',ajuste_valor=900,meses=24,mes_inicio=f(-150),colocacion=5000,frecuencia_semanas=4)]; s['citas_v2']=[dict(id='cc1',paciente_id='p1',nombre='Rosa',fecha=f(0),hora='10:00',estado='confirmada',doctora='karina',tratamiento='Ajuste de ortodoncia',llego_en=f(0))]
b=Banco(s,h=1000); J=b.js; J("()=>abreCaja('p1',{cita:'cc1'})"); b.esp(600); ok(J("cajaCuenta().total")==900,'no le cobra la colocación de golpe',J("C.L.filter(l=>l.on)")); J("()=>abrePaciente('p1','orto')"); b.esp(500); ok('No está anotado el pago' in J("$('hoja').innerText"),'pregunta por la colocación'); J("()=>ortoYaPago([0])"); b.esp(600); c=J("S.ficha.ortoCalc"); ok(c['colFalta']==0 and c['pago']==5000 and not b.db('pagos_v2') and 'No está anotado' not in J("$('hoja').innerText"),'"Ya la pagó" la quita sin meter dinero a Finanzas',c); cierra()

print('— Ortodoncia con aseguranza'); s=semilla(); s['ortodoncia_v2']=[dict(id='o1',paciente_id='p2',lo_hace='karina',estado='activo',ajuste_valor=900,meses=24,mes_inicio=f(0),colocacion=5000,created_at=f(0))]; s['cheques_v2']=[dict(id='ch1',paciente_id='p2',monto_total=500,monto_usd=500,monto_mxn=9000,fecha=f(0),created_at=f(0))]
s['citas_v2']=[dict(id='cc1',paciente_id='p2',nombre='John',fecha=f(0),hora='10:00',estado='confirmada',doctora='karina',tratamiento='Ajuste de ortodoncia',llego_en=f(0))]
b=Banco(s,h=1000); J=b.js; J("()=>abrePaciente('p2','orto')"); b.esp(600); c=J("S.ficha.ortoCalc"); ok(c['ajustesCubiertos']==4 and c['sobra']==400 and c['falta']==26600-9000,'el cheque cubre colocación y 4 ajustes, sobran $400',c); b.foto('g10.png',True)
J("()=>abreCaja('p2',{cita:'cc1'})"); b.esp(600); ok(J("cajaCuenta().total")==0 and 'lo cubrió su aseguranza' in J("$('hoja').innerText"),'este mes no se le cobra y dice por qué',J("$('hoja').innerText")[:400]); J("()=>guardaCaja()"); b.esp(800); ok(b.db('ortodoncia_citas_v2')[0]['estado']=='asistio' and not b.db('pagos_v2'),'aun sin cobro queda su visita'); cierra()

print('— Karina cierra su cita'); s=semilla(); s['perfiles_v2']=[dict(id='u-itzel',rol='ortodoncista',nombre='Dra. Karina Castro',colega='karina')]; s['ortodoncia_v2']=[dict(id='o1',paciente_id='p1',lo_hace='karina',estado='activo',ajuste_valor=900,meses=24,mes_inicio=f(-30),colocacion=5000)]; s['ortodoncia_citas_v2']=[dict(id='oc1',caso_id='o1',numero=1,fecha_prog=f(0),estado='pendiente')]
s['citas_v2']=[dict(id='cc1',paciente_id='p1',nombre='Rosa',fecha=f(0),hora='10:00',estado='confirmada',doctora='karina',tratamiento='Ajuste',llego_en=f(0))]
b=Banco(s); J=b.js; J("()=>cerrarCita('cc1','p1')"); b.esp(1000); ok(b.db('ortodoncia_citas_v2')[0]['estado']=='asistio' and 'Arco' in J("$('caja').innerText"),'queda en su bitácora y le abre para anotar el arco',[b.db('ortodoncia_citas_v2'),J("$('caja').innerText")[:200],b.err]); cierra()

print('— Cheque compartido: la primera vez es tuya completa'); s=semilla(); s['pacientes_v2'][1]['compartido_con']='karina'; s['colegas_v2']=[dict(id='k',nombre='Karina',slug='karina',activo=True)]; s['planes_v2']=[dict(id='pl2',paciente_id='p2',titulo='Plan',estado='activo',moneda='MXN',es_seguro=True,created_at=f(-9))]
s['tratamientos_v2']=[dict(id='ta',plan_id='pl2',nombre='Revisión completa de primera vez',codigo_cdt='D0150',categoria='Diagnóstico',notas='Primera vez de aseguranza',precio=630,completado=True,fecha_terminado=f(-3)),dict(id='tb',plan_id='pl2',nombre='Limpieza dental',catalogo_id='c1',codigo_cdt='D1110',precio=960,completado=True,fecha_terminado=f(-3))]
b=Banco(s); J=b.js; J("()=>nuevoCheque('p2')"); b.esp(500); ok(not J("$('ch-alta').checked"),'ya no descuenta otra vez los $1,800 del alta')
J("()=>{const C=S.cheque;$('ch-u').value=100;$('ch-tc').value=18;C.trats.forEach((t,i)=>{$('ch-t-'+i).checked=true;$('ch-m-'+i).value=50});ecoCheque()}"); q=J("reparteCheque(datosCheque())"); ok(q['lineas'][0]['para_colega']==0 and q['lineas'][1]['para_colega']>0,'solo se reparte la limpieza',q['lineas']); cierra()
print(f'\n   {bien}/{bien+mal}')
