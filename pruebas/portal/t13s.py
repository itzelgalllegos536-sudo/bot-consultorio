from banco import *
s=semilla(); d=0
while (hoy+datetime.timedelta(days=d)).weekday()!=0: d+=1
D=f(d); C=lambda i,n,h,**k: dict(dict(id=i,nombre=n,telefono='6641110000',fecha=D,hora=h,estado='pendiente',doctora='itzel',duracion_min=60,tratamiento='Resina',creada_por='portal'),**k)
s['citas_v2']=[C('1','Ana Ruiz','09:00',estado='confirmada',paciente_id='p1'),C('2','Luis Mora','10:00',creada_por='whatsapp',duracion_min=120),C('3','Eva Soto','12:00',doctora='karina',llego_en='x',tratamiento='Ajuste de ortodoncia'),C('4','Iris Paz','13:00',creada_por='pagina',tratamiento='Limpieza'),C('5','Rosa Gil','14:30',doctora='karina',estado='confirmada',creada_por='pagina',tratamiento='Ajuste'),C('6','Saúl Vega','16:00',estado='no_asistio'),C('7','Mar Luna','17:00',cerrada_en='x',duracion_min=30),C('8','Tomás Ríos','11:00',fecha=f(d+1)),C('9','Juan Sol','11:00',fecha=f(d+2),doctora='karina',creada_por='whatsapp'),C('10','Pía Mar','15:00',fecha=f(d+3),estado='confirmada',creada_por='pagina')]
s['pacientes_v2'].append(dict(id='p3',nombre='Edu',apellidos='Escuela',telefono='6640000003',tipo_paciente=3,created_at=f(-3)))
s['planes_v2']=[dict(id='pl3',paciente_id='p3',titulo='Plan',estado='activo',moneda='MXN',es_seguro=False)]
s['catalogo_tratamientos']+=[dict(id='c5',nombre='Incrustación',categoria='Restauración',precio=4250,codigo_cdt='D2610',activo=True,moneda='MXN'),dict(id='c6',nombre='Consulta',precio=300,codigo_cdt='D0140',activo=True,moneda='MXN'),dict(id='c7',nombre='Carilla',precio=5000,costo_lab=2600,codigo_cdt='D2962',activo=True,moneda='MXN')]
s['grupos_v2']=[dict(id='g1',nombre='Pacientes de la especialidad',reconocer='Dicen que vieron la publicación',explica='El tratamiento se hace en IVORI',tipo_paciente=3,citas=[dict(nombre='Valoración',minutos=45)],precios=[],reglas='Lugares limitados',activo=False,creado_en=f(-1))]

A=int(datetime.datetime.now().timestamp()*1000)
s['pacientes_v2']+=[dict(id=f'x{i}',nombre=n.split()[0],apellidos=n.split()[1],telefono=f'66400000{i:02d}',tipo_paciente=1,created_at=f(-300),ultima_visita=f(-200-i)) for i,n in enumerate(['Adriana González','Bruno Salas','Carmen Díaz','Diego Ortiz','Elena Cruz','Fer Ríos','Gema Luna','Hugo Mora'])]
t0=datetime.datetime.now(datetime.timezone.utc)
s['mensajes_v2']=[]
for k,(n,tel) in enumerate([('Adriana González','5216640000000'),('Bruno Salas','5216640000001'),('Carmen Díaz','5216640000002'),('Diego Ortiz','5216640000003'),('Elena Cruz','5216640000004'),('Fer Ríos','5216640000005'),('Gema Luna','5216640000006')]):
    for i,(q,t) in enumerate([('entrada','Hola, buenas tardes. Quiero información de una limpieza, por favor.'),('salida','¡Hola! Con gusto. Estos son los horarios disponibles. ¿Cuál prefieres?\n\n[ Lun 28 · 10:00 am ]\n[ Mar 29 · 3:00 pm ]\n[ Mié 30 · 12:00 pm ]'),('entrada','El martes a las 3'),('salida','Perfecto, martes 29 a las 3:00 pm. La limpieza cuesta $599 MXN y se agenda pagando la mitad por adelantado. ¿Me compartes tu nombre completo?'),('entrada','Adriana González, gracias')]*3):
        s['mensajes_v2'].append(dict(id=f'm{k}{i}',telefono=tel,nombre=n,direccion=q,cuerpo=t,autor='isabella' if q=='salida' else 'paciente',created_at=(t0-datetime.timedelta(minutes=600*k+90-i*5)).isoformat()))
