import json,sys,pathlib
from playwright.sync_api import sync_playwright
from PIL import Image,ImageDraw
A=pathlib.Path('/home/claude/audit/px'); D=json.load(open('px.json')); ok=n=0; ENV=[]
def j(c,q,d=None):
    global ok,n; n+=1; ok+=bool(c); print('   ok  ' if c else '   MAL ',q,'' if c else str(d)[:400])
def ruta(r):
    u=r.request.url; p=u.split('/',3)[3].split('?')[0] if u.count('/')>=3 else ''
    if not u.startswith('https://px.test/'): return r.abort()
    if 'functions/portal-paciente' in p:
        if r.request.method=='POST': ENV.append(json.loads(r.request.post_data)); return r.fulfill(json=dict(ok=True))
        return r.fulfill(json=D)
    if 'functions/isabella' in p: return r.fulfill(json=dict(ok=True,respuesta='Se pone anestesia, así que no debes sentir dolor durante la cita.'))
    if p.startswith('p/'): p='paciente.html'
    f=A/(p or 'index.html'); return r.fulfill(path=str(f)) if f.is_file() else r.fulfill(status=404,body='')
def pon(W,k): pass
with sync_playwright() as pw:
    b=pw.chromium.launch()
    for tema,w,h in (('dark',390,844),('light',390,844),('light',1180,820),('light',1440,900)):
        c=b.new_context(viewport=dict(width=w,height=h),device_scale_factor=2 if w<500 else 1.5,has_touch=w<1200,color_scheme=tema); g=c.new_page(); err=[]; g.on('pageerror',lambda e:err.append(str(e)[:300])); g.on('console',lambda m:m.type=='error' and err.append(m.text[:200])); g.route('**/*',ruta)
        g.goto('https://px.test/p/11111111-2222-3333-4444-555555555555'); g.wait_for_timeout(700); I=[]
        for k,f in (('inicio','home()'),('plan','vistaPlan()'),('cuida','vistaCuidados()'),('isa','vistaIsabella()'),('mas','vistaMas()'),('anim',"vistaAnim('corona')"),('leer','vistaLeer()'),('serv','vistaServicios()'),('docs','vistaConsents()'),('ind','vistaIndicaciones()')):
            g.evaluate('()=>{'+f+'}'); g.wait_for_timeout(650); o=g.evaluate('document.documentElement.scrollWidth-innerWidth'); g.screenshot(path=f'/tmp/q-{tema}-{w}-{k}.png'); I.append(o)
        j(max(I)<=0 and not err,f'{tema} {w}: las diez pantallas, sin errores ni desborde',[I,err])
        if w==390 and tema=='light':
            g.evaluate('()=>vistaPlan()'); g.wait_for_timeout(300); j(g.locator('.vi').count()==4 and g.locator('.vi.ab').count()==1 and 'Corona' in g.locator('.vi.ab').inner_text(),'abre la cita que sigue')
            g.locator('.vi-h').nth(3).click(); j(g.locator('.vi.ab').count()==2,'y las demas se abren de un toque'); g.get_by_text('Aceptar y firmar').click(); g.wait_for_timeout(200); q=g.locator('canvas.pad').bounding_box(); j(g.locator('#fmL').is_disabled(),'sin firma no se puede aceptar')
            g.mouse.move(q['x']+40,q['y']+90); g.mouse.down(); [g.mouse.move(q['x']+40+i*16,q['y']+90+(-1)**i*25) for i in range(14)]; g.mouse.up(); g.screenshot(path='/tmp/q-firma.png'); g.locator('#fmL').click(); g.wait_for_timeout(500)
            e=ENV[-1] if ENV else {}; j(e.get('accion')=='firma' and e.get('plan')==D['plan_id'] and e.get('img','').startswith('data:image/png;base64,') and 'Ya lo aceptaste' in g.inner_text('#app'),'firma y queda aceptado',[k for k in e])
            g.locator('.lang').click(); g.wait_for_timeout(300); x=g.inner_text('#app'); j('Your plan' in x and 'Zirconia crown' in x and 'Root canal' not in x.split('Visit 1')[0],'todo en ingles',x[:300]); g.locator('.lang').click()
            g.locator('.bar button').nth(3).click(); g.fill('#isaIn','¿Me va a doler?'); g.locator('#isaGo').click(); g.wait_for_timeout(500); j('anestesia' in g.inner_text('#isaLog'),'Isabella contesta')
            g.locator('.theme').click(); j(g.evaluate("document.documentElement.dataset.theme")=='dark','claro y oscuro')
        c.close()
    b.close()
for t in('dark','light'):
    K=['inicio','plan','cuida','isa','mas','anim','leer','serv','docs','ind']; W=Image.new('RGB',(5*400,2*860),(90,20,60))
    for i,k in enumerate(K): a=Image.open(f'/tmp/q-{t}-390-{k}.png').convert('RGB').resize((390,844)); W.paste(a,(i%5*400,i//5*860))
    W.save(f'/tmp/Q-{t}.png')
print(f'   {ok}/{n}')
