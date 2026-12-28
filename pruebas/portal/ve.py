import sys
from banco import *
from t13s import s
T=lambda i,n,p,z,c,h=False:dict(id=i,plan_id='pl3',nombre=n,precio=p,pieza=z,cita=c,completado=h,orden=int(i[1:]),catalogo_id=None,fecha_terminado=f(-9) if h else None)
s['tratamientos_v2']=[T('t1','Limpieza dental',800,None,1,True),T('t2','Resina',1100,'26',1,True),T('t3','Endodoncia',4200,'16',2,True),T('t4','Corona de zirconia',7500,'16',3),T('t5','Resina',1100,'36',4),T('t6','Resina',1100,'46',4)]
s['pagos_v2']=[dict(id=f'pg{i}',monto=m,moneda='MXN',fecha=f(d),metodo='efectivo') for i,(m,d) in enumerate([(5200,0),(3100,0),(1400,-1),(6100,-3)])]
def abre(tema='oscuro',w=1440,h=1000):
    b=Banco(s,w=w,h=h); b.js("t=>{document.documentElement.dataset.tema=t}",tema); return b
if __name__=='__main__':
    tema=sys.argv[1]; cel=len(sys.argv)>2 and sys.argv[2]=='cel'; que=sys.argv[3:] or ['hoy','agenda','pacientes','plan']
    b=abre(tema,390 if cel else 1440,844 if cel else 1000)
    for q in que:
        if q in('plan','resumen','revision','finanzas','citas','docs'): b.js("([p,q])=>abrePaciente(p,q)",['p3',q])
        elif q.startswith('js:'): b.js('()=>{'+q[3:]+'}')
        else: b.js("q=>ir(q)",q)
        b.esp(1300); b.pg.screenshot(path=f"/tmp/s-{tema[:3]}-{'cel-' if cel else ''}{q.split(':')[0]}.png")
    print(b.err,b.con[:4]); b.fin()
