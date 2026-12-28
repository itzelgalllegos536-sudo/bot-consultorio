from banco import *
from t2x import SUMA
import sys
R="document.getElementById('hoja').innerText"
def nuevo(sem=None): 
    b=Banco(sem); return b,b.paso
AG="async()=>{nuevaLinea();S.nl.sel={c1:{id:'c1',nombre:'Limpieza dental',piezas:[''],cant:1,cita:1},c3:{id:'c3',nombre:'Corona',piezas:['26'],cant:1,cita:2}};await guardaNuevaLineaPlan();}"
b,P=nuevo(); print('#### DOLARES: plan en pesos, paga en dolares'); P('abre',"()=>abrePaciente('p1','plan')"); P('plan',AG)
P('paga corona en usd',"async()=>{const t=S.ficha.trats.find(x=>x.nombre=='Corona').id;finalizarCita(t);FZ.mon='USD';FZ.dio='450';fzCobro();const e=$('fz-aviso').innerText;await guardaFinalizar();return e}"); P('suma',SUMA)
print('#### MIXTO INCOMPLETO'); P('mixto corto',"async()=>{const t=S.ficha.trats.find(x=>/Limp/.test(x.nombre)).id;finalizarCita(t);FZ.mixto=true;fzCobro();FZ.efe=300;FZ.tar=200;fzSuma();const e=$('fz-aviso').innerText;await guardaFinalizar();return e}"); P('suma',SUMA)
P('corrige pago',"async()=>{const p=DB.pagos_v2[0];editaPago(p.id);$('pg-m').value=400;await guardaPagoEditado(p.id)}"); P('suma',SUMA)
P('borra pago',"async()=>{await borraPago(DB.pagos_v2[1].id)}"); P('suma',SUMA); b.fin()
b,P=nuevo(); print('#### SIN INTERNET con mixto'); P('abre',"()=>abrePaciente('p1','plan')"); P('plan',AG)
P('se cae',"async()=>{window.FALLA=(m,t)=>m==='POST'&&t==='pagos_v2';const t=S.ficha.trats.find(x=>x.nombre=='Corona').id;finalizarCita(t);FZ.mixto=true;fzCobro();FZ.efe=5000;FZ.tar=3000;await guardaFinalizar();const a=JSON.parse(localStorage.cobros_sin_mandar||'[]').map(x=>x.filas.map(f=>f.metodo+f.monto));await guardaFinalizar();window.FALLA=null;await mandaPendientes();return JSON.stringify([a,DB.pagos_v2.map(p=>p.metodo+p.monto),document.querySelector('#fz-ok')?.innerText])}"); b.fin()
sem=semilla(); sem['pagos_v2']=[dict(id='pg1',paciente_id='p1',monto=599,moneda='MXN',metodo='Clip',origen='paciente',concepto='Anticipo de cita',fecha=hoy.isoformat())]; sem['ortodoncia_v2']=[dict(id='o1',paciente_id='p1',lo_hace='karina',estado='activo',ajuste_valor=900,meses=24,mes_inicio=f(-60),colocacion=5000,created_at=f(-60))]
b,P=nuevo(sem); print('#### ANTICIPO DEL BOT + ORTODONCIA'); P('abre',"()=>abrePaciente('p1','plan')"); P('plan',AG)
P('cobra ajuste orto',"async()=>{await cobraAjuste();return JSON.stringify(DB.pagos_v2.slice(1))}")
P('termina limpieza: anticipo?',"async()=>{const t=S.ficha.trats.find(x=>/Limp/.test(x.nombre)).id;finalizarCita(t);const s=anticipoSuelto();fzUsaAnticipo();const e=$('fz-p-'+t).value;await guardaFinalizar();return 'suelto '+s+' queda '+e}"); P('suma',SUMA)
P('orto',"()=>{S.pestana='orto';verFicha();return document.getElementById('cuerpo').innerText.slice(0,600)}")
P('segundo plan',"async()=>{nuevoPlan();$('pl-t').value='Otro';await guardaPlan();}"); P('suma plan 2',SUMA)
P('orto sección',"()=>ir('ortodoncia')",None,700); print(b.js(R)[:300]); P('hoy',"()=>ir('hoy')",None,700); print(b.js(R)[:260]); b.fin()
b,P=nuevo(); print('#### LO DEMAS'); P('abre',"()=>abrePaciente('p1','docs')")
P('nota',"async()=>{nuevaNotaImp();$('ni-t').value='Ojo';$('ni-x').value='x';await guardaNotaImp();}")
P('editar nota',"async()=>{const i=DB.notas_clinicas_v2[0].id;nuevaNotaImp(i);$('ni-x').value='y';await guardaNotaImp(i);}")
P('quitar nota',"async()=>{await quitaNotaImp(DB.notas_clinicas_v2[0].id)}")
P('plan',AG)
P('plan de pagos',"async()=>{await planDePagos(S.ficha.plan.id);S.fin.modo='pagos-iguales';pintaPlanPagos();await guardaPlanPagos();const l=DB.planes_v2[0].esquema.lineas[0];await toggleParcialidad(S.ficha.plan.id,l.id);return JSON.stringify([DB.pagos_v2,DB.planes_v2[0].esquema.lineas])}")
P('pagare',"async()=>{window.open=()=>({document:{write(){},close(){}},focus(){}});await abrePagare(S.ficha.plan.id);await new Promise(r=>setTimeout(r,200));return (DB.pagares_v2||[]).length}")
P('gasto',"async()=>{ir('dinero');await new Promise(r=>setTimeout(r,500));gastoNuevo();$('g-c').value='Resinas';$('g-m').value=500;await guardaGastoSuelto(null);return DB.gastos_v2.length}")
P('corte',"async()=>{nuevoCorte();$('co-br').value=800;await guardaCorte();return JSON.stringify(DB.cortes_terminal_v2)}")
P('fijo',"async()=>{ir('config');await new Promise(r=>setTimeout(r,500));cfgFijoEdita(null);return [...document.querySelectorAll('.modal input,#caja input')].map(i=>i.id).join()}")
P('bloqueo',"async()=>{ir('agenda');abreBloqueo();return [...document.querySelectorAll('#caja input,#caja select')].map(i=>i.id+'='+i.value).join()}")
P('no asistio',"async()=>{DB.citas_v2=[{id:'cc1',paciente_id:'p1',nombre:'Rosa',fecha:hoyISO(),hora:'12:00',estado:'confirmada',doctora:'itzel',tratamiento:'Corona',duracion_min:120}];await noAsistio('cc1');const m=$('fa-m').value;await guardaFalta('cc1','p1');return m+' '+DB.citas_v2[0].estado+' '+JSON.stringify(DB.tratamientos_v2.slice(-1))}")
P('cancelar',"async()=>{DB.citas_v2[0].estado='confirmada';window.prompt=()=>null;await accionCita('cc1','cancelar');return 'le di Cancelar al motivo y quedó: '+DB.citas_v2[0].estado}")
P('confirmar desde expediente',"async()=>{DB.citas_v2[0].estado='pendiente';abrePaciente('p1');await new Promise(r=>setTimeout(r,400));await accionCita('cc1','confirmar');await new Promise(r=>setTimeout(r,400));return S.pantalla+' / '+document.querySelector('#hoja h1')?.innerText}")
print(json.dumps(b.choques(),ensure_ascii=False)); b.fin()
