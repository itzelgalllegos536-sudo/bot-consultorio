from ve import *
import sys
cel='cel' in sys.argv; n=[0,0]
def ok(c,t,x=''):
    n[1]+=1; n[0]+=bool(c); print('  ok  ' if c else '  MAL ',t,'' if c else str(x)[:400])
s['agenda_tipos_v2']=[dict(id='t1',nombre='Valoración (primera vez)',duracion_min=45,limpiar_min=15,activo=True,orden=1),dict(id='t2',nombre='Consulta de revisión',duracion_min=45,activo=True,orden=2)]
s['catalogo_tratamientos'].append(dict(id='cpv',nombre='Consulta de primera vez',precio=300,minutos=45,activo=True))
s['citas_v2']+=[dict(id='fa',paciente_id='p1',nombre='Rosa Local',fecha=f(0),hora='10:00',estado='confirmada',doctora='itzel',tratamiento='Limpieza',pago_estado='pagado',pago_monto=599,pago_moneda='MXN'),dict(id='fb',paciente_id='p1',nombre='Rosa Local',fecha=f(0),hora='13:00',estado='confirmada',doctora='itzel',tratamiento='Consulta',pago_estado='pendiente',pago_monto=300)]
b=Banco(s,**(dict(w=390,h=844) if cel else dict(w=1440,h=1000))); J=b.js; M=lambda:J("()=>document.querySelector('#modal,.modal,dialog')?.innerText||document.body.innerText")
ok(J("()=>minutosDeTrat(S.catalogo.find(c=>c.id=='cpv'))")==60,'la valoración aparta 60')
ok(J("()=>minutosDeTrat({nombre:'Consulta de revisión'})")==45 and J("()=>minutosDeTrat({nombre:'Consulta con especialista'})")!=60,'lo demás no cambia')
J("()=>cfgTipo('t1')"); b.esp(400); b.foto('t18a.png'); ok(J("()=>$('tp-l').value")=='15','se ve y se edita en Configuración')
J("()=>{$('tp-l').value=10;guardaTipo('t1')}"); b.esp(700); ok(b.db('agenda_tipos_v2')[0]['limpiar_min']==10,'se guarda',b.db('agenda_tipos_v2'))
ok(J("()=>minutosDeTrat(S.catalogo.find(c=>c.id=='cpv'))")==55,'y la agenda lo toma')
J("()=>noAsistio('fa')"); b.esp(600); b.foto('t18b.png'); t=J("()=>document.body.innerText"); ok('Pierde lo que pagó' in t and '599' in t and J("()=>$('fa-m').value")=='0','falta con promo pagada: la pierde completa, sin cargo',t[-400:])
k=len(b.db('tratamientos_v2')); J("()=>guardaFalta('fa','p1')"); b.esp(700); ok([c for c in b.db('citas_v2') if c['id']=='fa'][0]['estado']=='no_asistio' and len(b.db('tratamientos_v2'))==k,'queda marcada y no se crea ningún cobro')
J("()=>noAsistio('fb')"); b.esp(600); t=J("()=>document.body.innerText"); ok('No había pagado nada' in t and J("()=>$('fa-m').value")=='0','si no había pagado: tampoco se le cobra')
J("()=>{$('fa-m').value=100;guardaFalta('fb','p1')}"); b.esp(800); ok(any(x.get('precio')==100 for x in b.db('tratamientos_v2')),'y si tú pones un cargo, entra')
ok('no se devuelve' in J("()=>NOTA_PIE_DEF") and 'se cobra el 50%' not in J("()=>NOTA_PIE_DEF"),'las condiciones dicen lo mismo')
J("()=>ir('config')"); b.esp(900); ok(not b.err,'sin errores',b.err); print(f'   {n[0]}/{n[1]}'); b.fin()
