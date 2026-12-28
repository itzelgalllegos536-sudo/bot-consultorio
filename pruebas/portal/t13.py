# colores de la agenda, precios de especialidad y tipos de paciente
import sys
from banco import *
CEL=len(sys.argv)>1; X='m' if CEL else ''
bien=mal=0
def ok(c,q,d=''):
    global bien,mal
    bien+=bool(c); mal+=not c; print('   ok  ' if c else '   MAL ',q,'' if c else str(d)[:700])
s=semilla(); d=0
while (hoy+datetime.timedelta(days=d)).weekday()!=0: d+=1
D=f(d); C=lambda i,n,h,**k: dict(dict(id=i,nombre=n,telefono='6641110000',fecha=D,hora=h,estado='pendiente',doctora='itzel',duracion_min=60,tratamiento='Resina',creada_por='portal'),**k)
s['citas_v2']=[C('1','Ana Ruiz','09:00',estado='confirmada',paciente_id='p1'),C('2','Luis Mora','10:00',creada_por='whatsapp',duracion_min=120),C('3','Eva Soto','12:00',doctora='karina',llego_en='x',tratamiento='Ajuste de ortodoncia'),C('4','Iris Paz','13:00',creada_por='pagina',tratamiento='Limpieza'),C('5','Rosa Gil','14:30',doctora='karina',estado='confirmada',creada_por='pagina',tratamiento='Ajuste'),C('6','Saúl Vega','16:00',estado='no_asistio'),C('7','Mar Luna','17:00',cerrada_en='x',duracion_min=30),C('8','Tomás Ríos','11:00',fecha=f(d+1)),C('9','Juan Sol','11:00',fecha=f(d+2),doctora='karina',creada_por='whatsapp'),C('10','Pía Mar','15:00',fecha=f(d+3),estado='confirmada',creada_por='pagina')]
s['pacientes_v2'].append(dict(id='p3',nombre='Edu',apellidos='Escuela',telefono='6640000003',tipo_paciente=3,created_at=f(-3)))
s['planes_v2']=[dict(id='pl3',paciente_id='p3',titulo='Plan',estado='activo',moneda='MXN',es_seguro=False)]
s['catalogo_tratamientos']+=[dict(id='c5',nombre='Incrustación',categoria='Restauración',precio=4250,codigo_cdt='D2610',activo=True,moneda='MXN'),dict(id='c6',nombre='Consulta',precio=300,codigo_cdt='D0140',activo=True,moneda='MXN'),dict(id='c7',nombre='Carilla',precio=5000,costo_lab=2600,codigo_cdt='D2962',activo=True,moneda='MXN')]
s['grupos_v2']=[dict(id='g1',nombre='Pacientes de la especialidad',reconocer='Dicen que vieron la publicación',explica='El tratamiento se hace en IVORI',tipo_paciente=3,citas=[dict(nombre='Valoración',minutos=45)],precios=[],reglas='Lugares limitados',activo=False,creado_en=f(-1))]
b=Banco(s,**(dict(w=390,h=844) if CEL else dict(w=1360,h=1000))); J=b.js; T=lambda: J("$('hoja').innerText"); M=lambda: J("$('caja').innerText")
J(f"()=>{{S.agendaFecha='{D}';S.agendaVista='dia';ir('agenda')}}"); b.esp(1300); b.foto(f'c1{X}.png',True); x=T()
ok('WhatsApp' in x and 'Página' in x and 'Karina' in x and 'Sin confirmar' in x,'dice quién, cómo va y por dónde agendó',x)
est="i=>{const e=[...document.querySelectorAll('.ct')].find(x=>x.innerText.includes(i)),c=getComputedStyle(e);return [c.borderTopWidth,c.borderTopStyle,c.borderTopColor,c.backgroundImage]}"
a,l,p,e=[b.pg.evaluate(est,n) for n in ('Ana','Luis','Iris','Eva')]
ok(l[0]=='3px' and l[1]=='solid' and p[1]=='dashed' and p[0]=='3px' and a[0]=='1px','contorno solo a quien agendó solo',[a,l,p]); ok(l[2]!=p[2],'distinto WhatsApp y página'); ok(a[3]!=e[3] and a[3]!=l[3],'la doctora y el estado se distinguen',[a,e])
J("()=>{document.documentElement.dataset.tema='oscuro'}"); b.esp(300); b.foto(f'c2{X}.png',True); J("()=>{document.documentElement.dataset.tema='claro'}")
J("()=>{S.agendaVista='semana';verAgenda()}"); b.esp(900); b.foto(f'c3{X}.png',True); ok(J("document.querySelectorAll('.sem-c.ct-solo').length")==5,'semana',J("document.querySelectorAll('.sem-c.ct-solo').length"))
J("()=>{S.agendaVista='mes';verAgenda()}"); b.esp(900); b.foto(f'c4{X}.png',True); ok(J("document.querySelectorAll('.mes-dia .ct-solo').length")>=3,'mes')
J("()=>{S.agendaVista='dia';verAgenda()}"); b.esp(800); J("()=>editaColores()"); b.esp(400); b.foto(f'c5{X}.png'); J("()=>{colorPon('itzel','#112233')}"); ok(J("getComputedStyle(document.documentElement).getPropertyValue('--c-itzel').trim()")=='#112233','se ve al momento'); J("()=>colorCancela()"); ok(J("getComputedStyle(document.documentElement).getPropertyValue('--c-itzel').trim()")=='#8B6CCB','cancelar regresa')
J("()=>{editaColores();colorJuego('Joya');colorPon('acento','#0055AA');return colorGuarda()}"); b.esp(900); v=json.loads([q for q in b.db('config_v2') if q['key']=='colores'][0]['value']); ok(v['itzel']=='#7A3E9D' and v['acento']=='#0055AA','se guarda',v); ok(J("getComputedStyle(document.documentElement).getPropertyValue('--rose').trim()")=='#0055AA','cambia el acento'); b.foto(f'c6{X}.png')
J("()=>{editaColores();colorJuego('Original');return colorGuarda()}"); b.esp(700)
J("()=>verCita('2')"); b.esp(700); ok('Agendó por WhatsApp' in M(),'en la cita dice por dónde',M()); b.foto(f'c7{X}.png'); J("()=>cerrarModal()")
# especialidad
ok(J("[300,599,1250,1500,8500,90].map(x=>cerrado(x/2)).join()")=='150,300,650,750,4300,50','números cerrados'); J("()=>ir('catalogo')"); b.esp(700); J("()=>catPest('espe')"); b.esp(500); b.foto(f'c8{X}.png',True); vals=J("[...document.querySelectorAll('.es-r')].map(r=>r.innerText.split('\\n')[0].trim()+'='+r.querySelector('input').value)"); ok('Corona=4000' in vals and 'Incrustación=2100' in vals and 'Consulta=150' in vals,'a la mitad y cerrados',vals); ok('te cuesta $2,600' in T(),'avisa si le sale perdiendo',T())
J("()=>espePon('c3',{value:'3500'})"); b.esp(500); ok([c for c in b.db('catalogo_tratamientos') if c['id']=='c3'][0]['precio_especialidad']==3500,'uno a mano manda')
J("()=>abrePaciente('p3','plan')"); b.esp(900); ok(J("[precioAlCotizar(S.catalogo.find(c=>c.id=='c3'),S.ficha.plan,S.ficha.paciente),precioAlCotizar(S.catalogo.find(c=>c.id=='c5'),S.ficha.plan,S.ficha.paciente),precioAlCotizar(S.catalogo.find(c=>c.id=='c5'),S.ficha.plan,{tipo_paciente:1}),precioAlCotizar(S.catalogo.find(c=>c.id=='c5'),{moneda:'MXN',es_seguro:false},{tipo_paciente:2})].join()")=='3500,2100,4250,5100','su plan sale con ese precio y los demás igual',J("precioAlCotizar(S.catalogo.find(c=>c.id=='c3'),S.ficha.plan,S.ficha.paciente)"))
J("()=>{ir('catalogo');catPest('espe')}"); b.esp(500); J("()=>espePon('c3',null)"); b.esp(400); ok([c for c in b.db('catalogo_tratamientos') if c['id']=='c3'][0]['precio_especialidad'] is None,'y regresa al automático'); J("()=>{const e=$('es-pct');e.value=40;return espePonPct(e)}"); b.esp(500); ok(J("espeDe(S.catalogo.find(c=>c.id=='c3'))")==4800,'cambia el porcentaje y se mueven todos')
J("()=>verGrupos()"); b.esp(600); b.foto(f'c9{X}.png'); ok('Encender' in M(),'tipos de paciente',M()); J("()=>gruEdita('g1')"); b.esp(400); b.foto(f'c10{X}.png'); J("()=>{$('gr-precios').insertAdjacentHTML('beforeend',gruFila('precios',{nombre:'Implante',precio:9000}));return gruGuarda('g1')}"); b.esp(600); g=b.db('grupos_v2')[0]; ok(g['precios']==[dict(nombre='Implante',precio=9000)] and g['citas'][0]['precio'] is None and g['tipo_paciente']==3,'se guarda',g); J("()=>gruPon('g1',true)"); b.esp(500); ok(b.db('grupos_v2')[0]['activo'] is True,'se enciende')
z=b.choques(); ok(not b.err and not z['choca'] and not z['sobran'] and not z['malconsulta'],'sin errores ni rechazos',[b.err,z]); print(f'\n   {bien}/{bien+mal}'); b.fin(); sys.exit(mal>0)
