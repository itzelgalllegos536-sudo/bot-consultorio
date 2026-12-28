from banco import *
import sys
b=None; bien=mal=0
def ok(c,q,d=''):
    global bien,mal
    if c: bien+=1; print('   ok   ',q)
    else: mal+=1; print('   MAL  ',q,'→',d)
def nuevo(sem=None,**k):
    global b
    if b: ch=b.choques(); ok(not ch['choca'] and not b.err,'la base no rechazó nada ni tronó la pantalla',[ch['choca'],b.err,b.js('__AV')]); b.fin()
    b=Banco(sem,**k); b.pg.add_init_script('')
W="await new Promise(r=>setTimeout(r,350));"
J=lambda c,a=None: b.js(c,a)
R=lambda: J("()=>S.ficha.calc.resumen")
def planea(p='p1'):
    J("p=>abrePaciente(p,'plan')",p); b.esp(400)
    J("async()=>{nuevaLinea();S.nl.sel={c1:{id:'c1',nombre:'Limpieza dental',piezas:[''],cant:1,cita:1},c3:{id:'c3',nombre:'Corona',piezas:['26'],cant:1,cita:2}};await guardaNuevaLineaPlan();}"); b.esp(500)
def abre(op): J("o=>abreCaja(o[0],o[1])",op); b.esp(600)
def linea(n): return "C.L.find(l=>/%s/.test(l.nombre))"%n
def cobra(): J("()=>guardaCaja()"); b.esp(700)
P=lambda: b.db('pagos_v2')
S_=lambda l,m=None: round(sum(float(x['monto'])*(18 if x['moneda']=='USD' else 1) for x in l if not m or x['metodo']==m),2)

print('— La cita completa: agendar la fase, llega, se cobra'); nuevo(); planea()
J("async()=>{await agendaFase(1);S.nc.fecha=hoyISO();S.nc.hora='10:00';await guardaCita()}"); b.esp(500)
cid=b.db('citas_v2')[0]['id']; J("i=>accionCita(i,'llego')",cid); b.esp(400); J("i=>cerrarCita(i,'p1')",cid); b.esp(700)
ok(J("C.L.filter(l=>l.on).map(l=>l.nombre).join()")=='Limpieza dental','la caja abre con lo de esa cita ya marcado',J("C.L.map(l=>l.nombre+l.on).join()"))
ok(J("cajaCuenta().total")==800,'total $800'); b.foto('c1.png')
J("()=>cajaPon('Efectivo')"); [J("t=>cajaTecla(t)",t) for t in '1000']; ok('Cambio $200' in J("document.querySelector('.cj-pant').innerText"),'le da $1,000: cambio $200',J("document.querySelector('.cj-pant').innerText")); b.foto('c2.png')
cobra(); b.foto('c3.png'); r=R(); t=b.db('tratamientos_v2')
ok(r['debe']==0 and r['pagado']==800,'queda pagado y sin deuda',r); ok([x['completado'] for x in t]==[True,False],'la limpieza queda terminada, la corona no')
ok(t[0]['pagado_monto']==800 and t[0]['recibo_falta'] is False,'el tratamiento sabe que se pagó',t[0]); c=b.db('citas_v2')[0]; ok(c['estado']=='completada' and c.get('cerrada_en'),'la cita queda cerrada')
ok(b.db('pacientes_v2')[0]['ultima_visita']==f(0),'y su última visita es hoy'); ok('Agendar la cita 2' in J("document.getElementById('hoja').innerText"),'ofrece agendar la cita 2')
J("()=>cajaSigue(2)"); b.esp(500); ok(J("S.nc.trats.map(t=>t.nombre).join()")=='Corona','y la abre con la corona ya puesta',J("JSON.stringify(S.nc.trats)"))
J("()=>{cerrarModal();ir('hoy')}"); b.esp(700); ok('$800' in J("document.getElementById('hoja').innerText"),'Hoy lo refleja'); J("()=>ir('dinero')"); b.esp(700); ok('$800' in J("document.getElementById('hoja').innerText"),'Finanzas también')

print('— Partido: dólares en efectivo y el resto con tarjeta'); nuevo(); planea(); abre(['p1',{'trat':b.db('tratamientos_v2')[1]['id']}])
J("()=>{cajaPon('Efectivo');cajaMon(0,'USD')}"); J("()=>cajaFoco(0,'monto')"); [J("t=>cajaTecla(t)",t) for t in '300']; J("()=>cajaPon('Tarjeta')")
ok(J("C.pagos[1].monto")==2600,'lo que falta entra solo en la tarjeta: $2,600',J("JSON.stringify(C.pagos)")); b.foto('c4.png'); cobra()
p=P(); ok(len(p)==2 and p[0]['moneda']=='USD' and p[0]['monto']==300 and p[1]['monto']==2600,'se guardan las dos con su moneda',p); ok(p[1]['comision_monto']==22.1 and p[0]['comision_monto'] is None,'la comisión sólo a la tarjeta',p[1]['comision_monto'])
ok(R()['debe']==0,'saldo en cero',R()['debe']); g=b.db('gastos_v2'); ok(len(g)==1 and g[0]['monto']==1500,'el laboratorio entra a lo que debes',g)
print('— Todo en dólares, sin pico de centavos'); nuevo(); planea(); abre(['p1',{'trat':b.db('tratamientos_v2')[1]['id']}]); J("()=>{cajaPon('Zelle')}"); cobra()
ok(P()[0]['monto']==444.44 and R()['debe']==0,'US$444.44 salda $8,000',[P()[0]['monto'],R()['debe']]); ok(b.db('planes_v2')[0]['monto_pagado']>7999,'el plan guarda su total')
print('— Paga de menos y vuelve a pagar'); nuevo(); planea(); abre(['p1',{'trat':b.db('tratamientos_v2')[1]['id']}]); J("()=>cajaPon('Transferencia')"); [J("t=>cajaTecla(t)",t) for t in '3000']
ok('Queda debiendo $5,000' in J("document.querySelector('.cj-nota').innerText"),'dice cuánto queda debiendo'); cobra(); t=b.db('tratamientos_v2')[1]; ok(t['pagado_monto']==3000,'el tratamiento dice $3,000, no $8,000',t['pagado_monto'])
ok(R()['debe']==5000,'debe $5,000'); abre(['p1',{}]); ok(J("cajaCuenta().total")==5000,'al volver propone los $5,000'); b.foto('c5.png'); J("()=>cajaPon('Clip')"); cobra(); ok(R()['debe']==0 and P()[1]['metodo']=='Clip','con Clip queda saldado',R()['debe'])
J("()=>abrePaciente('p1','finanzas')"); b.esp(500); J("i=>borraPago(i)",P()[1]['id']); b.esp(500); ok(R()['debe']==5000 and b.db('tratamientos_v2')[1]['pagado_monto']==3000,'si borra un cobro, todo regresa',[R()['debe'],b.db('tratamientos_v2')[1]['pagado_monto']])
J("async i=>{editaPago(i);$('pg-m').value=2500;await guardaPagoEditado(i)}",P()[0]['id']); b.esp(500); ok(b.db('tratamientos_v2')[1]['pagado_monto']==2500 and R()['debe']==5500,'y si corrige el monto también',b.db('tratamientos_v2')[1]['pagado_monto'])

print('— El anticipo de Clip y la ortodoncia no se mezclan')
sem=semilla(); sem['pagos_v2']=[dict(id='pg1',paciente_id='p1',monto=599,moneda='MXN',metodo='Clip',origen='paciente',concepto='Anticipo de cita',fecha=f(-1)),dict(id='pg2',paciente_id='p1',monto=900,moneda='MXN',metodo='Efectivo',origen='ortodoncia',caso_id='o1',concepto='Ajuste del mes 1',fecha=f(-40))]
sem['ortodoncia_v2']=[dict(id='o1',paciente_id='p1',lo_hace='karina',estado='activo',ajuste_valor=900,meses=24,mes_inicio=f(-60),colocacion=5000,created_at=f(-60))]
nuevo(sem); planea(); abre(['p1',{'trat':b.db('tratamientos_v2')[0]['id']}]); q=J("()=>{const q=cajaCuenta();return [q.bruto,q.anticipo,q.total]}"); ok(q==[800,599,201],'limpieza $800 menos su anticipo $599: cobra $201',q); b.foto('c6.png')
J("()=>cajaPon('Efectivo')"); cobra(); ok(R()['debe']==0 and R()['aFavor']==0,'queda en cero exacto',R()); ok([x for x in P() if x['id']=='pg1'][0]['tratamiento_id'],'el anticipo queda amarrado a la limpieza')
abre(['p1',{'orto':True}]); ok(J("cajaCuenta().total")==900,'el ajuste del mes: $900',J("JSON.stringify(C.L)")); J("()=>cajaPon('Tarjeta')"); cobra(); x=P()[-1]; ok(x['origen']=='ortodoncia' and x['caso_id']=='o1' and x['plan_id'] is None and x['metodo']=='Tarjeta','se guarda en su caso, con cómo pagó',x)
ok(R()['aFavor']==0,'y no le inventa saldo a favor al plan',R()['aFavor']); abre(['p1',{'orto':True}]); ok(J("cajaCuenta().total")==0,'no se cobra dos veces el mismo mes')
print('— El anticipo es más grande que lo de hoy'); sem=semilla(); sem['pagos_v2']=[dict(id='pg1',paciente_id='p1',monto=1000,moneda='MXN',metodo='Clip',origen='paciente',concepto='Anticipo de cita',fecha=f(-1),recibo_grupo=None)]
nuevo(sem); planea(); abre(['p1',{'trat':b.db('tratamientos_v2')[0]['id']}]); ok(J("cajaCuenta().total")==0,'no hay nada que cobrar'); ok(J("document.getElementById('cj-ok').innerText")=='Terminar','el botón dice Terminar',J("document.getElementById('cj-ok').innerText")); cobra()
ok(sorted(x['monto'] for x in P())==[200,800] and S_(P())==1000,'se parte: $800 a la limpieza y $200 siguen a cuenta',P()); ok(R()['aFavor']==200,'$200 a favor',R()['aFavor'])
print('— Un abono viejo tapa primero la deuda vieja'); sem=semilla(); sem['planes_v2']=[dict(id='pl1',paciente_id='p1',titulo='Plan',estado='activo',moneda='MXN',es_seguro=False,created_at=f(-90))]
sem['tratamientos_v2']=[dict(id='t1',plan_id='pl1',nombre='Puente',precio=5000,completado=True,fecha_terminado=f(-80),orden=1),dict(id='t2',plan_id='pl1',nombre='Resina',precio=1200,completado=False,orden=2,cita=2)]
sem['pagos_v2']=[dict(id='v1',paciente_id='p1',plan_id='pl1',monto=4000,moneda='MXN',metodo='efectivo',origen='paciente',concepto='pago',fecha=f(-80))]
nuevo(sem); abre(['p1',{'trat':'t2'}]); ok(J("cajaCuenta().total")==1200,'la resina se cobra completa',J("cajaCuenta().total")); abre(['p1',{}]); ok(J("cajaCuenta().total")==1000,'y de lo viejo debe $1,000',J("cajaCuenta().total"))

print('— Sin internet'); nuevo(); planea(); abre(['p1',{'trat':b.db('tratamientos_v2')[1]['id']}]); J("()=>{cajaPon('Efectivo');cajaFoco(0,'monto')}"); [J("t=>cajaTecla(t)",t) for t in '5000']; J("()=>{cajaPon('Tarjeta');window.FALLA=()=>true}"); cobra()
ok('Sin internet' in J("document.getElementById('hoja').innerText") and not P(),'lo dice y no se pierde',J("document.getElementById('hoja').innerText")); J("async()=>{window.FALLA=null;await mandaPendientes();await mandaPendientes()}"); b.esp(500)
ok(sorted((x['metodo'],x['monto']) for x in P())==[('Efectivo',5000),('Tarjeta',3000)],'al volver entran las dos partes, una sola vez',P()); t=b.db('tratamientos_v2')[1]; ok(t['completado'] and t['pagado_monto']==8000 and len(b.db('gastos_v2'))==1,'y queda terminado, pagado y con su laboratorio',t)
print('— La red se corta DESPUÉS de guardar'); nuevo(); planea(); abre(['p1',{'trat':b.db('tratamientos_v2')[1]['id']}]); J("()=>{cajaPon('Tarjeta');window.FALLA=(m,t)=>t==='tratamientos_v2'||t==='planes_v2'||(m==='GET'&&t==='pacientes_v2')}"); cobra(); J("async()=>{window.FALLA=null;await mandaPendientes()}"); b.esp(400)
ok(len(P())==1 and b.db('tratamientos_v2')[1]['completado'],'no se cobra doble y sí se termina',[len(P()),b.db('tratamientos_v2')[1].get('completado')])
print('— Si la base lo rechaza, dice la verdad'); 
nuevo(); b.fin(); b=Banco(esquema='esquema.json'); planea(); abre(['p1',{'trat':b.db('tratamientos_v2')[1]['id']}]); J("()=>cajaPon('Efectivo')"); cobra(); ok('sin internet' not in ' '.join(J('__AV')).lower() and 'no acepta' in ' '.join(J('__AV')) and not b.db('tratamientos_v2')[1]['completado'] and J("leePendientes().length")==0,'no dice "sin señal", no lo da por terminado y se puede reintentar',J('__AV')); b.fin(); b=None

print('— Consulta de alguien sin plan'); sem=semilla(); sem['citas_v2']=[dict(id='cc1',paciente_id='p1',nombre='Rosa Local',fecha=f(0),hora='12:00',estado='confirmada',doctora='itzel',tratamiento='Consulta de diagnóstico',duracion_min=45,pago_estado='pagado',pago_monto=599,pago_moneda='MXN')]
sem['pagos_v2']=[dict(id='pg1',paciente_id='p1',monto=599,moneda='MXN',metodo='Clip',origen='paciente',concepto='Anticipo de cita · hoy',fecha=f(0))]
nuevo(sem); J("()=>{ir('cobrar')}"); b.esp(600); b.foto('c0.png'); J("()=>abreCaja('p1',{cita:'cc1'})"); b.esp(600); q=J("()=>{const q=cajaCuenta();return [q.bruto,q.anticipo,q.total,q.on.map(l=>l.nombre).join()]}"); ok(q==[599,599,0,'Consulta de diagnóstico'],'sale la consulta ya pagada por Clip',q); cobra()
ok(len(b.db('planes_v2'))==1 and b.db('tratamientos_v2')[0]['completado'] and R()['debe']==0 and R()['aFavor']==0,'queda en su expediente, terminada y sin saldo raro',R()); ok(b.db('citas_v2')[0]['estado']=='completada','y la cita cerrada')
print('— Aseguranza'); nuevo(); J("()=>abrePaciente('p2','plan')"); b.esp(400); J("async()=>{nuevaLinea();S.nl.sel={c4:{id:'c4',nombre:'Endodoncia',piezas:['36'],cant:1,cita:1},c2:{id:'c2',nombre:'Resina',piezas:['16'],cant:1,cita:1}};await guardaNuevaLineaPlan();}"); b.esp(500)
ok(J("S.ficha.calc.reng.filter(x=>esPV(x.t)).map(x=>x.precio).reduce((a,b)=>a+b,0)")==1800,'la primera vez suma US$100')
J("async()=>{const t=S.ficha.trats.find(x=>x.nombre=='Resina');abreTrat(t.id);$('tr-p').value=1000;await guardaPrecioTrat(t.id)}"); b.esp(400); ok(J("S.ficha.calc.reng.find(x=>x.nombre=='Resina').precio")==1000,'el precio que escribes se respeta')
abre(['p2',{'trat':[x for x in b.db('tratamientos_v2') if x['nombre']=='Endodoncia'][0]['id']}]); J("()=>{C.L.filter(l=>['D0150','D0210','D0350'].some(k=>l.nombre==CDT[k].es)).forEach(l=>cajaToca(l.k))}"); b.esp(200); b.foto('c7.png'); J("()=>cajaPon('Tarjeta')"); cobra(); li=b.db('claim_lineas_v2'); ok(sorted(x['descripcion'] for x in li)==['Endodoncia','Fotografías','Radiografías completas','Resina','Revisión completa de primera vez'],'al claim van los dos tratamientos y su primera vez',[x['descripcion'] for x in li])
li=[x for x in li if x['descripcion']=='Endodoncia']; ok(li[0]['monto_cobrado']==400 and li[0]['monto_estimado']>0,'con tu honorario completo y lo que se espera aparte',li[0]); J("()=>abrePaciente('p2','plan')"); b.esp(400); rid=[x for x in b.db('tratamientos_v2') if x['nombre']=='Resina'][0]['id']; J("i=>desTerminaTrat(i)",rid); b.esp(400); ok(not [x for x in b.db('tratamientos_v2') if x['id']==rid][0]['completado'],'antes de mandar el claim sí se puede quitar la palomita')
abre(['p2',{'trat':rid}]); ok(J("cajaCuenta().total")==0,'al volver a terminarla no se cobra otra vez',J("cajaCuenta().total")); cobra(); ok(len(b.db('claim_lineas_v2'))==5,'y regresa al claim una sola vez',len(b.db('claim_lineas_v2')))
c=b.db('claims_v2')[0]['id']; J("async c=>{irAClaim(c);await new Promise(r=>setTimeout(r,400));mandaClaim(c);await confirmaEnvio(c)}",c); b.esp(400); J("async c=>{registraCheque(c)}",c); ok(J("$('ch-m-0').value")==str(J("esperadoDe(S.claimAbierto.lineas[0])")),'el cheque propone lo esperado, no el honorario',J("$('ch-m-0').value")); J("async c=>{const i=S.claimAbierto.lineas.findIndex(l=>/Endo/.test(l.descripcion));$('ch-m-'+i).value=100;$('ch-r-'+i).value='no_cubierto';tocaMotivo(i);await guardaCheque(c)}",c); b.esp(500)
ch=b.db('cheques_v2'); ok(len(ch)==1 and ch[0]['monto_total']>100,'el cheque sí se guarda',J('__AV')); J("()=>abrePaciente('p2','finanzas')"); b.esp(500); pa=J("()=>{const r=S.ficha.calc.reng.find(x=>/Endo/.test(x.nombre));return [r.delPaciente,pagadoDeTrat(r.t.id)]}"); d=R()['debe']; ok(abs(d-(pa[0]-pa[1]))<1 and d>0,'lo que no pagó la aseguranza lo debe el paciente, y las dos cuentas dicen lo mismo',[pa,d])
abre(['p2',{}]); ok(abs(J("cajaCuenta().total")-d)<1,'y la caja propone ese mismo número',[J("cajaCuenta().total"),d])
print('— Plan de pagos'); nuevo(); planea(); J("async()=>{await planDePagos(S.ficha.plan.id);S.fin.modo='pagos-iguales';S.fin.n=4;pintaPlanPagos();await guardaPlanPagos()}"); b.esp(500); abre(['p1',{'todo':True}]); ok('Pago 1 · $2,200' in J("document.querySelector('.cj-ticket').innerText"),'la caja ofrece el pago que toca',J("document.querySelector('.cj-ticket').innerText")); J("()=>{[...document.querySelectorAll('.cj-ticket .btn')].pop().click();cajaPon('Efectivo')}"); cobra()
ok(J("parcialidades(S.ficha).map(x=>x.falta).join()")=='0,2200,2200,2200','se palomea solo',J("parcialidades(S.ficha).map(x=>x.falta).join()")); ok(b.db('planes_v2')[0]['esquema']['lineas'][0]['estado']=='pagado','y así lo ve también el portal del paciente'); J("()=>abrePaciente('p1','plan')"); b.esp(500); ok('Pagado' in J("document.getElementById('cuerpo').innerText"),'sale en su plan')
print('— Notas y citas'); J("async()=>{nuevaNotaImp();$('ni-t').value='Ojo';$('ni-x').value='uno';await guardaNotaImp()}"); b.esp(300); J("async()=>{const i=DB.notas_clinicas_v2[0].id;nuevaNotaImp(i);$('ni-x').value='dos';await guardaNotaImp(i)}"); b.esp(300); ok(J("notasVigentes(S.ficha.notas).filter(esImportante).map(n=>n.texto).join()")=='dos','una nota importante se puede corregir'); J("async()=>{await quitaNotaImp(DB.notas_clinicas_v2[1].id)}"); b.esp(300); ok(J("notasVigentes(S.ficha.notas).filter(esImportante).length")==0 and len(b.db('notas_clinicas_v2'))==3,'y quitar, sin borrar el historial')
J("()=>{DB.citas_v2=[{id:'cc1',paciente_id:'p1',nombre:'Rosa',fecha:hoyISO(),hora:'12:00',estado:'pendiente',doctora:'itzel'}];window.prompt=()=>null}"); J("()=>accionCita('cc1','cancelar')"); b.esp(300); ok(b.db('citas_v2')[0]['estado']=='pendiente','si te arrepientes de cancelar, no se cancela'); J("()=>accionCita('cc1','confirmar')"); b.esp(500); ok(J("S.pacienteId")=='p1' and J("document.querySelector('#hoja h1').innerText")=='Rosa Local','confirmar desde el expediente te deja en el expediente')
nuevo(); b.fin()
print(f'\n   {bien}/{bien+mal}'); sys.exit(1 if mal else 0)
