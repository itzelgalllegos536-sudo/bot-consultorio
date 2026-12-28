import json, pathlib, datetime, sys
from playwright.sync_api import sync_playwright
AQUI=pathlib.Path(__file__).parent
hoy=datetime.date.today()
f=lambda n:(hoy+datetime.timedelta(days=n)).isoformat()
def semilla():
    cat=[dict(id='c1',nombre='Limpieza dental',nombre_en='Cleaning',categoria='Preventivo',precio=800,codigo_cdt='D1110',activo=True,minutos=60,moneda='MXN'),
      dict(id='c2',nombre='Resina',nombre_en='Composite',categoria='Restaurativa',precio=1200,precio_seguro=1500,codigo_cdt='D2392',activo=True,minutos=120,moneda='MXN'),
      dict(id='c3',nombre='Corona',nombre_en='Crown',categoria='Corona',precio=8000,codigo_cdt='D2740',activo=True,minutos=120,moneda='MXN',costo_lab=1500,lab_nombre='Zera'),
      dict(id='c4',nombre='Endodoncia',nombre_en='Root canal',categoria='Endodoncia',precio=6000,codigo_cdt='D3330',activo=True,minutos=120,moneda='MXN')]
    return {'perfiles_v2':[dict(id='u-itzel',rol='dueña',nombre='Dra. Itzel Gallegos',email='itzel@x')],
      'catalogo_tratamientos':cat,'config_v2':[dict(key='tipo_cambio',value='18'),dict(key='comision_debito',value='0.85'),dict(key='comision_credito',value='2.95')],
      'agenda_reglas_v2':[dict(id=1)],'agenda_tipos_v2':[],
      'especialistas_v2':[dict(id='e1',nombre='Dra. Karina Castro',area='Ortodoncia',email='k@x',activo=True)],
      'pacientes_v2':[dict(id='p1',nombre='Rosa',apellidos='Local',telefono='6641112233',tipo_paciente=1,created_at=f(-3)),
                      dict(id='p2',nombre='John',apellidos='Seguro',telefono='6195551234',tipo_paciente=2,tiene_seguro=True,idioma='en',created_at=f(-3))],
      'seguros_v2':[dict(id='s2',paciente_id='p2',aseguradora='MetLife',grupo='MTS',pct_preventivo=100,pct_basico=80,pct_mayor=50,max_anual=1500,max_anual_restante=1500,deducible=50,deducible_usado=0,quien_paga='al consultorio',created_at=f(-3))]}
class Banco:
    def __init__(s, sem=None, w=1280, h=900, portal='nuevo.html', esquema=True, fecha=None, dedo=False):
        s.pw=sync_playwright().start(); s.b=s.pw.chromium.launch(); s.pg=s.b.new_page(viewport=dict(width=w,height=h),**(dict(has_touch=True,is_mobile=True) if dedo else {}))
        s.err=[]; s.con=[]; s.dial=[]
        s.pg.on('pageerror',lambda e:s.err.append(str(e)[:400])); s.pg.on('console',lambda m:m.type=='error' and 'net::' not in m.text and s.con.append(m.text[:300]))
        def d(x): s.dial.append(x.message); x.accept()
        s.pg.on('dialog',d)
        s.pg.add_init_script('window.__SEMILLA='+json.dumps(sem or semilla())+';'+('window.ESQ='+(AQUI/(esquema if isinstance(esquema,str) else 'esquema2.json')).read_text()+';' if esquema else ''))
        s.pg.add_init_script((AQUI/'falso.js').read_text())
        s.pg.route('**/*',s.ruta)
        s.pg.add_init_script("document.addEventListener('DOMContentLoaded',()=>{window.__AV=[];const a=window.aviso;window.aviso=(t,k)=>{__AV.push((k||'')+':'+t);return a(t,k)};window.FUERA=(u,o,R)=>R({ok:true,whatsapp:'texto'},200)})"); s.pg.goto('https://portal.test/'+str(portal)); s.pg.wait_for_timeout(900)
    def ruta(s,r):
        u=r.request.url
        if u.startswith('https://portal.test/'):
            q=AQUI/u.split('/',3)[3].split('?')[0]
            return r.fulfill(path=str(q)) if q.is_file() else r.fulfill(status=404,body='')
        return r.continue_() if u.startswith(('file:','data:','blob:')) else r.abort()
    def js(s,c,a=None): return s.pg.evaluate(c,a) if a is not None else s.pg.evaluate(c)
    def db(s,t): return s.js('t=>JSON.parse(JSON.stringify(DB[t]||[]))',t)
    def esp(s,ms=350): s.pg.wait_for_timeout(ms)
    def foto(s,n,full=False): s.pg.screenshot(path=str(AQUI/n),full_page=full)
    def choques(s): return s.js('({choca:window.CHOCA||[],sobran:Object.fromEntries(Object.entries(window.SOBRAN||{}).map(([k,v])=>[k,Object.keys(v)])),malconsulta:window.MALCONSULTA||{},notabla:window.NOTABLA||{}})')
    def fin(s): s.b.close(); s.pw.stop()

    def paso(b,n,c,a=None,ms=450):
        J=b.js; e=len(b.err); k=len(b.con); ch=len(J("window.CHOCA||[]")); av=J("window.__AV.length"); dl=len(b.dial)
        try: r=J(c,a)
        except Exception as x: r='EXC '+str(x)[:300]
        b.esp(ms); r=r if isinstance(r,str) or r is None else json.dumps(r,ensure_ascii=False)
        m=[J("window.__AV.slice(%d)"%av),J("(window.CHOCA||[]).slice(%d)"%ch),b.err[e:],[x for x in b.con[k:] if 'dientes' not in x][:3],b.dial[dl:]]
        print('▸',n,'→',(r or '')[:1500]); [print('     ',l,x) for l,x in zip(('avisos','CHOCA','ERROR','consola','pregunta'),m) if x]
