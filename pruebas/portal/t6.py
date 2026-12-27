from banco import *
sem=semilla()
sem['planes_v2']=[dict(id='pl2',paciente_id='p2',titulo='Plan',estado='activo',moneda='MXN',es_seguro=True,created_at=f(-9)),dict(id='pl1',paciente_id='p1',titulo='Plan',estado='activo',moneda='MXN',es_seguro=False,created_at=f(-9))]
sem['tratamientos_v2']=[dict(id='t1',plan_id='pl1',nombre='Resina',precio=900,completado=False,orden=1,cita=1,catalogo_id='c2',pieza='16'),dict(id='t2',plan_id='pl2',nombre='Corona',precio=9000,completado=True,fecha_terminado=f(-3),orden=1,cita=1,catalogo_id='c3',codigo_cdt='D2740',claim_id='cl1',reclamo_estado='por_enviar')]
sem['claims_v2']=[dict(id='cl1',paciente_id='p2',aseguradora='MetLife',periodo=f(0)[:7],estado='borrador')]; sem['claim_lineas_v2']=[dict(id='li1',claim_id='cl1',tratamiento_id='t2',codigo_cdt='D2740',descripcion='Corona',fecha_servicio=f(-3),monto_cobrado=500,monto_estimado=250,estado='en_claim')]
sem['citas_v2']=[dict(id='cc1',paciente_id='p1',nombre='Rosa',fecha=f(1),hora='10:00',estado='pendiente',doctora='itzel',tratamiento='Resina',duracion_min=60)]
sem['ortodoncia_v2']=[dict(id='o1',paciente_id='p1',lo_hace='karina',estado='activo',ajuste_valor=900,meses=24,mes_inicio=f(-60),colocacion=5000,created_at=f(-60))]
sem['ortodoncia_citas_v2']=[dict(id='oc1',caso_id='o1',numero=1,fecha_prog=f(-30),estado='pendiente')]
sem['solicitudes_v2']=[dict(id='so1',nombre='Ana Sol',telefono='6640001111',estado='pendiente',motivo='dolor',created_at=f(0))]
sem['gastos_fijos_v2']=[dict(id='gf1',concepto='Renta',monto=500,moneda='USD',dia_del_mes=1,activo=True,frecuencia='mensual')]
sem['agenda_tipos_v2']=[dict(id='ty1',nombre='Consulta',duracion_min=45,orden=1,activo=True)]
sem['agenda_bloqueos_v2']=[dict(id='bl1',fecha=f(3),motivo='x',doctora='itzel',todo_el_dia=True)]
sem['consentimientos_v2']=[]; sem['paquetes_v2']=[dict(id='pq1',nombre='Paq',activo=True,tratamientos=[dict(catalogo_id='c1',nombre='Limpieza dental',precio=800)])]
sem['cheques_v2']=[dict(id='ch1',paciente_id='p1',monto_total=300,monto_usd=300,monto_mxn=5400,neto=4600,tramite_pct=14,tramite_monto=756,fecha=f(-2),se_reparte=True,colega='karina',para_colega=900,para_consultorio=3700)]
sem['campanas_v2']=[]; sem['crm_plantillas_v2']=[]
CASOS=[('p1','resumen','editaPlan()'),('p1','resumen','nuevoPlan()'),('p1','resumen','editaSeguro()'),('p2','resumen','editaSeguro()'),('p1','resumen','editarNotasPac()'),('p1','resumen','editaCompartido()'),('p1','orto','editaOrto()'),('p1','orto','nuevoCheque("p1")'),('p1','orto','nuevoGasto("p1")'),('p1','plan','abreTrat("t1")'),
 ('p1','docs','nuevaNotaImp()'),('','agenda','abreBloqueo("bl1")'),('','agenda','moverCita("cc1")'),('','agenda','nuevaCita()'),('','agenda','editaAlergias("p1","cc1")'),('','hoy','verSolicitud("so1")'),('','hoy','agendaSolicitud("so1")'),('','catalogo','editaCat()'),('','catalogo','editaCat("c1")'),('','catalogo','editaPaquete()'),
 ('','config','cfgFijoEdita()'),('','config','cfgFijoEdita("gf1")'),('','config','cfgTipo("ty1")'),('','config','cfgTipo()'),('','config','cfgEspNuevo()'),('','config','cfgEspEdita(0)'),('','dinero','gastoNuevo()'),('','dinero','fijoPalomea("gf1")'),('','declaracion','nuevoCorte()'),('','seguros','nuevaRegla()'),('','ortodoncia','ortoNuevo("p1")'),('','ortodoncia','verCheque("ch1")'),('','crm','crmPltForm()'),('','crm','crmCampForm()'),('','crm','crmEscribir("p1")'),('','crm','crmPosponer("p1")'),('','crm','crmBaja("p1")'),('','crm','crmFechaUno("p1")'),('','correo','1')]
CLAIM=[('verClaim("cl1")','agregaLinea()'),('verClaim("cl1")','abreLinea("li1")'),('verClaim("cl1")','notasClaim("cl1")'),('verClaim("cl1")','mandaClaim("cl1")')]
LLENA="""()=>{const c=document.querySelector('#caja')||document; let n=0; c.querySelectorAll('input,textarea').forEach(i=>{ if(i.type==='file'||i.disabled)return; if(i.type==='checkbox'){ if(!i.checked) i.click(); return;} if(i.value&&i.type!=='number')return; const t=i.type; i.value= t==='date'?hoyISO(): t==='time'?'10:00': t==='email'?'a@b.co': t==='number'?(i.value||'12'):'prueba'; i.dispatchEvent(new Event('input',{bubbles:true})); i.dispatchEvent(new Event('change',{bubbles:true})); n++;}); return n}"""
tot=0
def prueba(b,abre,previo=None,sel=None):
    global tot
    b.js("()=>{window.CHOCA=[];window.SOBRAN={};window.MALCONSULTA={};window.NOTABLA={}}"); e=len(b.err); a=b.js("__AV.length"); lg=b.js("LOG.length")
    if previo: b.js("()=>{%s}"%previo); b.esp(450)
    b.js("()=>{%s}"%abre); b.esp(350)
    if not b.js("()=>!!document.querySelector('#caja')?.innerText"): return print('  ·',abre,'sin ventana',b.err[e:])
    ops=b.js("()=>[...document.querySelectorAll('#caja select')].map(s=>s.options.length)")
    if sel is not None:
        i,k=sel; b.js("([i,k])=>{const s=document.querySelectorAll('#caja select')[i];if(s){s.selectedIndex=k;s.dispatchEvent(new Event('change',{bubbles:true}))}}",[i,k])
    b.js(LLENA); b.esp(60)
    t=b.js("()=>{const x=[...document.querySelectorAll('#caja .btn.p, #caja .acc.p')].find(b=>!b.disabled&&!/Isabella|WhatsApp|Imprimir|Dictar/.test(b.innerText)); if(!x) return null; const t=x.innerText; x.click(); return t}"); b.esp(420); tot+=1
    ch=b.choques(); av=b.js("n=>__AV.slice(n)",a); mal=[x for x in av if x.startswith('err')]
    if ch['choca'] or ch['sobran'] or ch['malconsulta'] or ch['notabla'] or b.err[e:] or mal: print('  ✗',abre,sel or '','|',t,'|',mal,ch['choca'],ch['sobran'],ch['malconsulta'],ch['notabla'],b.err[e:])
    return ops
for pid,p,abre in CASOS:
    b=Banco(sem); b.js("()=>{window.FUERA=(u,o,R)=>R({ok:true,whatsapp:'texto',threads:[],mensajes:[]},200);window.prompt=()=>'x'}")
    pv=(f"abrePaciente('{pid}','{p}')" if pid else f"ir('{p}')"); ops=prueba(b,abre,pv)
    for i,n in enumerate(ops or []):
        if n>8: continue
        for k in range(n):
            b.js("()=>cerrarModal()"); prueba(b,abre,pv,(i,k))
    b.fin()
for v,abre in CLAIM:
    b=Banco(sem); prueba(b,abre,"irAClaim('cl1')"); b.fin()
b=Banco(sem); b.js("()=>verAlta()"); b.esp(400); b.js("()=>{$('al-n')&&($('al-n').value='Nuevo');[...document.querySelectorAll('#hoja input')].forEach(i=>{if(!i.value&&i.type=='text')i.value='x'})}"); b.js("()=>guardaAltaFull(false)"); b.esp(500); print('alta',b.js("__AV"),b.choques(),b.err); b.fin()
print('formularios probados',tot)
