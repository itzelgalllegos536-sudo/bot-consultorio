# notas de ortodoncia: listas, brackets por diente, sello, costo por cita
from banco import *
bien=mal=0
def ok(c,q,d=''):
    global bien,mal
    bien+=bool(c); mal+=not c; print('   ok  ' if c else '   MAL ',q,'' if c else d)
def cierra():
    ch=b.choques(); ok(not ch['choca'] and not b.err and not ch['malconsulta'] and not ch['sobran'],'la base no rechazó nada y nada tronó',[ch,b.err,J('__AV')]); b.fin()
T=lambda: J("$('hoja').innerText")
def sem1():
    s=semilla(); ini=(hoy.replace(day=1)-datetime.timedelta(days=40)).replace(day=5); i2=(ini+datetime.timedelta(days=30)).isoformat(); ini=ini.isoformat()
    s['ortodoncia_v2']=[dict(id='o1',paciente_id='p1',lo_hace='karina',estado='activo',ajuste_valor=900,meses=24,mes_inicio=ini,colocacion=5000,citas_estimadas=24,frecuencia_semanas=4,aparato='bracket_metalico',arcadas='ambas')]
    s['ortodoncia_citas_v2']=[dict(id='oc%d'%i,caso_id='o1',numero=i,fecha_prog=f(28*(i-3)),estado='pendiente') for i in range(1,25)]
    s['ortodoncia_citas_v2'][0].update(estado='asistio',fecha_real=ini,sellada_en=ini,sello='111122223333',sellada_por='Dra. Itzel Gallegos',nota='Cita 1.',arco='.012 NiTi',calibre='.012 NiTi',datos=dict(arcoS='.012 NiTi',arcoI='.012 NiTi',lig='Elásticas',cayo=False,costo=dict(de='col')))
    s['ortodoncia_citas_v2'][1].update(estado='asistio',fecha_real=i2,arco='.014 NiTi',calibre='.014 NiTi',incidencia='Bracket caído',pieza='15, 24',nota='Cita 2.',datos=dict(arcoS='.014 NiTi',arcoI='.014 NiTi',lig='Elásticas',ela=dict(t='Clase II',l='Ambos',m='3/16',h='24 horas'),cayo=True,caidos={'24':'r','15':'p'},costo=dict(de='ajuste')))
    s['pagos_v2']=[dict(id='pg0',paciente_id='p1',caso_id='o1',monto=5000,moneda='MXN',metodo='Efectivo',origen='ortodoncia',concepto='Colocación de ortodoncia',fecha=ini),dict(id='pg1',paciente_id='p1',caso_id='o1',monto=900,moneda='MXN',metodo='Efectivo',origen='ortodoncia',concepto='Ajuste del mes 2',fecha=i2)]
    s['citas_v2']=[dict(id='cc1',paciente_id='p1',nombre='Rosa Local',fecha=f(0),hora='10:00',estado='confirmada',doctora='karina',tratamiento='Ajuste de ortodoncia',llego_en=f(0))]
    return s
print('— Llenarla'); b=Banco(sem1(),h=1150); J=b.js
J("()=>ortoAbrir('o1')"); b.esp(700); b.foto('n1.png'); x=T(); ok('2 en total' in x and 'falta reponer el 15' in x,'el caso ya dice cuántos brackets y cuál falta',x[:900])
J("()=>ortoCita('oc3')"); b.esp(300); ok(J("[ON.d.arcoS,ON.d.lig,ON.d.ela.t].join()")=='.014 NiTi,Elásticas,Clase II','abre con lo de la cita pasada'); ok('¿Se repuso el 15?' in T(),'pregunta por el que quedó pendiente')
b.pg.select_option('select[onchange*="arcoS"]','.016 NiTi'); b.pg.click('text=Cambio de arco >> nth=0') if False else J("()=>onChip('hizo','Cambio de arco')"); J("()=>{ON.d.repuestos=['15'];onPinta()}")
b.pg.click('.on-q:has-text("Se le cayó un bracket") .chip:has-text("Sí")'); b.esp(150); b.pg.click('.on-dts button[aria-label^="24,"]'); b.esp(120); b.pg.click('.on-dts button[aria-label^="36,"]'); b.esp(120)
ok('ya se había caído una vez' in T(),'el 24 avisa que ya se había caído',T()[:1500]); b.pg.select_option('select[aria-label="Qué pasó con el 36"]','p'); b.pg.click('.chip:has-text("Regular")'); b.pg.click('.on-q:has-text("Algo le molesta") .chip:has-text("No")'); b.pg.select_option('select[onchange*="\'sig\'"]','Cerrar espacios'); b.pg.fill('input[oninput*="costo.extra"]','200'); b.esp(150); b.foto('n2.png',True)
n=J("onTexto()"); print('      ',n)
for q in ('superior .016 NiTi (antes .014 NiTi)','inferior .014 NiTi, sigue igual','Se repuso el bracket que estaba pendiente: 15','Se cayeron 2 brackets: 24 (repuesto hoy) y 36 (queda pendiente)','Higiene regular','Sin molestias','Costo de la cita: $1,100 ($900 y $200 de bracket)'): ok(q in n,'la nota dice: '+q)
J("()=>onGuarda()"); b.esp(800); o=b.db('ortodoncia_citas_v2')[2]; ok(o['estado']=='asistio' and not o.get('sello') and o['pieza']=='24, 36' and o['costo']==1100,'se puede guardar sin sellar',o); J("()=>ortoCita('oc3')"); b.esp(200); ok(J("ON.d.caidos['36']")=='p' and 'Sellar la nota' in T(),'y seguirle después')
print('— Sellarla'); J("()=>onSella()"); b.esp(150); ok('no se puede cambiar' in J("$('caja').innerText"),'avisa antes'); b.pg.click('#caja .btn.p'); b.esp(1000); x=T(); ok('Nota sellada' in x and 'folio A1B2C3D4E5F6' in x and 'Dra. Itzel Gallegos' in x,'queda con sello, hora y nombre',x[:900]); b.foto('n3.png')
ok(not J("!!document.querySelector('#hoja select')"),'ya no hay nada que editar'); r=J("()=>cambia('ortodoncia_citas_v2','id=eq.oc3',{nota:'otra'}).then(()=>'dejó').catch(e=>e.message)"); ok('sellada' in r,'aunque se intente por otro lado, la base no deja',r)
nc=b.db('notas_clinicas_v2'); ok(len(nc)==1 and 'Cita 3' in nc[0]['texto'],'y se copia a su expediente',nc)
J("()=>onAclara()"); J("()=>{$('on-ac').value='El 36 se repuso el lunes.'}"); J("()=>onAclaraYa()"); b.esp(900); ok('El 36 se repuso el lunes.' in T(),'se le agrega una aclaración',T()[:900])
print('— Cobrarla'); ok('Faltan $1,100' in T(),'dice cuánto falta de esa cita',T()[:900]); J("()=>abreCaja('p1',{cita:'cc1'})"); b.esp(700); L=J("C.L.filter(l=>l.on).map(l=>l.nombre+' '+l.monto)"); ok(J("cajaCuenta().total")==1100 and any('Bracket 24, 36' in z for z in L),'la caja trae el ajuste y el bracket',L); J("()=>cajaPon('Efectivo')"); J("()=>guardaCaja()"); b.esp(1000)
ok(b.db('ortodoncia_citas_v2')[2]['cita_id']=='cc1' and b.db('ortodoncia_citas_v2')[3]['estado']=='pendiente','no se anota doble'); J("()=>ortoAbrir('o1')"); b.esp(600); x=T(); ok('4 en total' in x and '$1,100' in x and 'debe' not in x.split('BITÁCORA')[-1].split('Cita 2')[0],'el resumen: 4 brackets, $1,100 pagados',x[:1500]); b.foto('n4.png',True)
c=J("ORTO.calc"); ok(c['pago']==6800 and c['falta']==26600-6800,'el bracket no se confunde con el pago del caso',[c['pago'],c['falta'],c['total']]); ok(J("bracketsTxt(bracketsDe(ORTO.citas))")=='24 ×2, 15, 36','24 dos veces, 15 y 36',J("bracketsTxt(bracketsDe(ORTO.citas))"))
ok(b.db('ortodoncia_citas_v2')[3]['fecha_prog']==f(28),'la siguiente queda a 4 semanas',b.db('ortodoncia_citas_v2')[3]); cierra()
print('— Urgencia, falta y sin costo'); b=Banco(sem1()); J=b.js; J("()=>ortoAbrir('o1')"); b.esp(600); J("()=>ortoUrgencia()"); b.esp(200); J("()=>{onDiente(24);onGuarda()}"); b.esp(800); u=b.db('ortodoncia_citas_v2')[-1]; ok(u['estado']=='urgencia' and u['pieza']=='24' and u['numero'] is None and 'Sin costo' in u['nota'],'una urgencia no corre el número de cita',u)
J("()=>{DB.citas_v2.push({id:'cx',paciente_id:'p1',nombre:'Rosa',fecha:hoyISO(),hora:'12:00',estado:'confirmada',doctora:'karina',tratamiento:'Ajuste de brackets'})}"); J("()=>accionCita('cx','no_asistio')"); b.esp(600); o=b.db('ortodoncia_citas_v2')[2]; ok(o['estado']=='falto' and o['cita_id']=='cx','la falta se anota sola aunque la hayas agendado desde la agenda',o)
J("()=>ortoAbrir('o1')"); b.esp(500); J("()=>ortoCita('oc4')"); J("()=>{onPon('costo.de','nada')}"); J("()=>onGuarda()"); b.esp(800); ok(not J("ORTO.calc.tocaPagar") and J("ORTO.calc.total")==25700,'una cita sin costo no se queda como deuda',[J("ORTO.calc.tocaPagar"),J("ORTO.calc.total")]); cierra()
print('— Si no se ha corrido el SQL'); b=Banco(sem1(),esquema='esquema_sin.json'); J=b.js; J("()=>ortoAbrir('o1')"); b.esp(500); J("()=>ortoCita('oc3')"); J("()=>onGuarda(true)"); b.esp(800); ok(any('falta correr el SQL' in z for z in J('__AV')),'no dice que quedó sellada',J('__AV')); b.fin()
print('— Karina, y en el teléfono'); s=sem1(); s['perfiles_v2']=[dict(id='u-itzel',rol='ortodoncista',nombre='Dra. Karina Castro',colega='karina')]; b=Banco(s,w=390,h=844); J=b.js; J("()=>cerrarCita('cc1','p1')"); b.esp(1100); x=T(); ok('Cita 3' in x and 'Costo' not in x and '$' not in x,'llena su nota sin ver dinero',[x[:900],b.err]); J("()=>onSiNo('cayo',true)"); b.esp(150); b.foto('n5.png',True); ok(J("document.documentElement.scrollWidth")<=390,'cabe en el teléfono',J("document.documentElement.scrollWidth")); J("()=>ortoAbrir('o1')"); b.esp(500); b.foto('n6.png',True); ok(J("document.documentElement.scrollWidth")<=390,'y el caso también'); cierra()
print(f'\n   {bien}/{bien+mal}')
