# ortodoncia: los que llevan tiempo sin venir a su ajuste
import sys
from banco import *
CEL=len(sys.argv)>1
bien=mal=0
def ok(c,q,d=''):
    global bien,mal
    bien+=bool(c); mal+=not c; print('   ok  ' if c else '   MAL ',q,'' if c else d)
T=lambda: J("$('hoja').innerText")
s=semilla(); P=[('a','Ana Atrasada'),('b','Beto Grave'),('c','Carla Puntual'),('d','Dani Concita'),('e','Eva Seisemanas'),('g','Gabi Sinnota'),('h','Hugo Retiro'),('i','Iris Archivada'),('j','Juan Urgencia')]
s['pacientes_v2']+=[dict(id=i,nombre=n.split()[0],apellidos=n.split()[1],telefono='6641110000',tipo_paciente=1,created_at=f(-300),**({'crm_estado':'archivado'} if i=='i' else {}),**({'idioma':'en'} if i=='b' else {})) for i,n in P]
O=lambda i,ini=-240,**k: dict(id='o'+i,paciente_id=i,lo_hace='karina',estado=k.pop('estado','activo'),ajuste_valor=900,meses=24,mes_inicio=f(ini),colocacion=5000,frecuencia_semanas=4,citas_estimadas=12,**k)
s['ortodoncia_v2']=[O('a'),O('b'),O('c'),O('d'),O('e'),O('g',-40),O('h',estado='terminado'),O('i'),O('j')]
V=lambda i,n,d,e='asistio',**k: dict(id=f'v{i}{n}',caso_id='o'+i,numero=n,estado=e,**({'fecha_prog':f(d)} if e in('pendiente','falto') else {'fecha_real':f(d)}),**k)
s['ortodoncia_citas_v2']=[V('a',1,-38),V('a',2,-10,'falto'),V('a',3,18,'pendiente'),V('b',1,-90),V('b',2,-62,'pendiente'),V('c',1,-31),V('d',1,-50),V('d',2,5,'pendiente',cita_id='z1'),V('e',1,-40,datos=dict(sem=6,hizo=['Limpieza'])),V('i',1,-99),V('h',1,-99),V('j',1,-45),dict(id='vju',caso_id='oj',numero=None,estado='urgencia',fecha_real=f(-3))]
s['citas_v2']=[dict(id='z1',paciente_id='d',nombre='Dani',fecha=f(5),hora='10:00',estado='confirmada',doctora='karina',tratamiento='Ajuste de ortodoncia')]
b=Banco(s,**(dict(w=390,h=844) if CEL else dict(h=1000))); J=b.js; J("()=>ir('hoy')"); b.esp(900)
ok(J("$('av-aj-n')?.textContent")=='4','Hoy dice cuántos van atrasados',J("$('hoja').innerText")[:500]); b.foto('y0.png')
J("()=>crmIr('ajustes')"); b.esp(900); x=T(); up=x.split('pero ya tienen cita')[0]; b.foto('y1.png')
ok(up.index('Beto')<up.index('Juan')<up.index('Gabi')<up.index('Ana'),'el que lleva más tiempo sale arriba',up)
for n,q in (('Carla','quien apenas se pasó 3 días'),('Dani','quien ya tiene cita'),('Eva','a quien le dijeron que volviera en 6 semanas'),('Hugo','quien ya terminó'),('Iris','quien está dado de baja')): ok(n not in up,'no sale '+q,up)
ok('Dani' in x.split('pero ya tienen cita')[-1],'el atrasado con cita sale aparte'); ok('faltó el' in up,'dice que faltó'); ok('Sin ajustes anotados' in up,'y cuando no hay ajuste anotado'); ok('Juan' in up,'una urgencia no cuenta como ajuste'); ok('5 semanas sin venir' in up and '12 semanas' not in up,'cuánto tiempo lleva',up)
J("()=>ajusteEscribe('a')"); b.esp(400); m=J("$('ms-t').value"); print('      ',m); ok('ya le toca el siguiente' in m and 'limpieza' in m,'mensaje con su limpieza en el mismo'); J("()=>mandaMensaje()"); b.esp(1000); ok('le escribiste el' in T(),'queda anotado que ya le escribiste',T())
o=json.loads(next(c['value'] for c in b.db('config_v2') if c['key']=='limpiezas')); ok(o['a'].get('av') and o['a'].get('ajAv'),'en las dos listas',o)
J("()=>ajusteEscribe('b')"); b.esp(400); m=J("$('ms-t').value"); print('      ',m); ok('next one is due' in m,'en inglés'); J("()=>cerrarModal()")
J("()=>limpiezaGuarda('j',{ajL:crmMasSemanas(1)})"); b.esp(900); ok('Juan' not in T(),'"En una semana" lo quita',T())
J("()=>ajusteAgenda('ob')"); b.esp(900); ok(J("[S.nc.pacs[0].nombre,S.nc.trats[0].nombre,S.nc.dra||S.nc.doctora].join()").startswith('Beto,Ajuste de ortodoncia'),'agendar abre su ajuste',J("JSON.stringify(S.nc).slice(0,400)")); J("d=>{S.nc.fecha=d;S.nc.hora='13:00';return guardaCita()}",f(8)); b.esp(900)
J("()=>crmIr('ajustes')"); b.esp(900); ok('Beto' not in T().split('pero ya tienen cita')[0],'y ya agendado deja de avisar',T())
J("()=>ortoAbrir('oa')"); b.esp(800); ok('sin venir a su ajuste' in T(),'su caso lo avisa',T()[:500]); b.foto('y2.png'); J("()=>abrePaciente('a','resumen')"); b.esp(700); ok('sin venir a su ajuste' in T(),'y su expediente'); J("()=>ir('ortodoncia')"); b.esp(900); ok('atrasado en su ajuste' in T(),'y la lista de casos')
J("()=>ortoAnota('oa')"); b.esp(900); ok(J("!!document.querySelector('.on-sec')"),'"Ya vino" abre su nota')
ch=b.choques(); ok(not ch['choca'] and not b.err and not ch['malconsulta'] and not ch['sobran'],'la base no rechazó nada y nada tronó',[ch,b.err,J('__AV')]); b.fin(); print(f'\n   {bien}/{bien+mal}')
