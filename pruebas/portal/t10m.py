# limpiezas: aviso a los 5 meses, sobre todo ortodoncia
from banco import *
bien=mal=0
def ok(c,q,d=''):
    global bien,mal
    bien+=bool(c); mal+=not c; print('   ok  ' if c else '   MAL ',q,'' if c else d)
def mm(n,dias=0):
    y=hoy.year; m=hoy.month-n
    while m<1: m+=12; y-=1
    return (datetime.date(y,m,min(hoy.day,28))+datetime.timedelta(days=dias)).isoformat()
T=lambda: J("$('hoja').innerText")
s=semilla(); P=[('a','Ana Orto'),('b','Beto Orto'),('c','Carla Limpia'),('d','Dani Reciente'),('e','Eva Agendada'),('g','Gabi Nunca'),('h','Hugo Orto Nuevo'),('i','Iris Archivada'),('j','Juan Nota')]
s['pacientes_v2']+=[dict(id=i,nombre=n.split()[0],apellidos=' '.join(n.split()[1:]),telefono='6641110000',tipo_paciente=1,created_at=f(-300),**({'crm_estado':'archivado'} if i=='i' else {}),**({'idioma':'en'} if i=='c' else {})) for i,n in P]
s['planes_v2']=[dict(id='pl'+i,paciente_id=i,titulo='Plan',estado='activo',moneda='MXN',es_seguro=False,created_at=f(-300)) for i,_ in P]
L=lambda i,fe,**k: dict(id='t'+i,plan_id='pl'+i,nombre='Limpieza dental',catalogo_id='c1',precio=800,completado=True,fecha_terminado=fe,**k)
s['tratamientos_v2']=[L('a',mm(5,-3)),L('c',mm(7)),L('d',mm(3)),L('e',mm(6)),L('i',mm(8)),L('j',mm(9)),dict(id='tz',plan_id='plg',nombre='Resina',precio=900,completado=True,fecha_terminado=mm(8))]
O=lambda i,ini: dict(id='o'+i,paciente_id=i,lo_hace='karina',estado='activo',ajuste_valor=900,meses=24,mes_inicio=ini,colocacion=5000,frecuencia_semanas=4,citas_estimadas=3)
s['ortodoncia_v2']=[O('a',mm(8)),O('b',mm(7)),O('h',mm(2)),O('j',mm(12))]
s['ortodoncia_citas_v2']=[dict(id='q1',caso_id='oa',numero=1,estado='pendiente',fecha_prog=f(9)),dict(id='q2',caso_id='oj',numero=1,estado='asistio',fecha_real=mm(1),datos=dict(hizo=['Limpieza']))]
s['citas_v2']=[dict(id='z1',paciente_id='a',nombre='Ana',fecha=f(9),hora='10:00',estado='confirmada',doctora='karina',tratamiento='Ajuste de ortodoncia'),dict(id='z2',paciente_id='e',nombre='Eva',fecha=f(12),hora='10:00',estado='pendiente',doctora='itzel',tratamiento='Limpieza dental')]
b=Banco(s,w=390,h=844); J=b.js; J("()=>ir('hoy')"); b.esp(900); x=T(); ok(J("$('av-limp-n').textContent")=='3' and '2 de ortodoncia' in J("$('av-limp-t').textContent"),'Hoy avisa a cuántos y cuántos son de ortodoncia',[J("$('av-limp-n')?.textContent"),J("$('av-limp-t')?.textContent")]); b.foto('zm0.png')
J("()=>crmIr('limpieza')"); b.esp(900); x=T(); ok(x.index('Beto')<x.index('Ana')<x.index('Carla') and x.index('Ortodoncia')<x.index('Los demás'),'primero los de ortodoncia y el más atrasado arriba',x); [ok(n not in x.split('Ya la tienen')[0],'no sale '+q,x) for n,q in (('Dani','quien se la hizo hace 3 meses'),('Gabi','quien nunca se ha hecho una aquí'),('Hugo','quien lleva 2 meses con brackets'),('Iris','quien está dado de baja'),('Juan','a quien se la anotaron en su nota de ortodoncia'),('Eva','quien ya la tiene agendada'))]
ok('Eva' in x.split('Ya la tienen')[-1],'esa sale aparte, como ya agendada'); ok('Sin limpieza anotada desde que tiene brackets' in x,'dice cuando no hay dato'); ok('viene el' in x,'y cuándo viene a su ajuste'); b.foto('zm1.png')
J("()=>limpiezaEscribe('a')"); b.esp(400); m=J("$('ms-t').value"); print('      ',m); ok('brackets' in m and 'ya se acerca la suya' in m and 'Ana' in m,'mensaje para ortodoncia'); J("()=>mandaMensaje()"); b.esp(900); 
ok('le escribiste el' in T(),'y queda anotado que ya le escribiste',T()); J("()=>limpiezaEscribe('c')"); b.esp(400); m=J("$('ms-t').value"); print('      ',m); ok('over 6 months since your last cleaning' in m,'en inglés a quien habla inglés'); J("()=>cerrarModal()")
J("()=>limpiezaLuego('c')"); b.esp(900); ok('Carla' not in T(),'"En un mes" lo quita de la lista',T()); J("()=>limpiezaFecha('b')"); J("()=>limpiezaGuarda('b',{f:$('lz-f').value,luego:null})"); b.esp(900); ok('Beto' not in T(),'"Ya se la hizo" también'); 
J("()=>limpiezaAgenda('a')"); b.esp(700); ok(J("[S.nc.pacs[0].nombre,S.nc.trats.length,S.nc.trats[0].nombre,S.nc.min].join()")=='Ana,1,Limpieza dental,60','agendar abre su cita con la limpieza ya puesta',J("[S.nc.trats,S.nc.min]")); J("d=>{S.nc.fecha=d;S.nc.hora='13:00';return guardaCita()}",f(9)); b.esp(800); J("()=>crmIr('limpieza')"); b.esp(800); ok('Ana' not in T().split('Ya la tienen')[0],'y ya agendada deja de avisar',T())
J("()=>abrePaciente('d','resumen')"); b.esp(700); ok('Última limpieza' in T() and 'su limpieza.' not in T(),'el expediente enseña su última limpieza'); 
J("()=>{const o=limpiezaNotas();delete o.b;S.config.limpiezas=JSON.stringify(o);DB.config_v2.find(x=>x.key=='limpiezas').value=S.config.limpiezas;ortoAbrir('ob')}"); b.esp(900); ok('su limpieza.' in T(),'y su caso de ortodoncia lo avisa',T()[:600]); b.foto('zm2.png'); J("()=>ir('ortodoncia')"); b.esp(900); ok('su limpieza' in T(),'también en la lista de casos',T()[:800])
ch=b.choques(); ok(not ch['choca'] and not b.err and not ch['malconsulta'] and not ch['sobran'],'la base no rechazó nada y nada tronó',[ch,b.err,J('__AV')]); b.fin(); print(f'\n   {bien}/{bien+mal}')
