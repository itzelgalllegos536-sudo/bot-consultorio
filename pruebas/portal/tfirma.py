from playwright.sync_api import sync_playwright
import json; D=json.load(open('doc.json')); env=[]; ok=n=0
def j(c,q,d=None):
    global ok,n; n+=1; ok+=bool(c); print(' ok ' if c else ' MAL',q,'' if c else d)
with sync_playwright() as p:
    b=p.chromium.launch(); g=b.new_page(viewport=dict(width=390,height=844),device_scale_factor=2,has_touch=True); er=[]; g.on('pageerror',lambda e:er.append(str(e)))
    resp={'v':{'estado':'firmada'}}
    def api(r):
        if r.request.method=='POST': env.append(json.loads(r.request.post_data)); return r.fulfill(json=resp['v'],status=200)
        r.fulfill(json=D)
    g.route('**/api/firma*',api); g.goto('file:///home/claude/audit/firma.html?c='+'A'*18); g.wait_for_selector('#cv'); g.screenshot(path='f1.png')
    j(g.is_disabled('#ok'),'sin firmar no deja'); g.click('#idi'); j('Composite' in g.inner_text('h2') and 'I have read it' in g.inner_text('.marca'),'cambia a inglés'); g.screenshot(path='f2.png'); g.click('#idi')
    g.check('.marca input'); g.locator('#cv').scroll_into_view_if_needed(); g.evaluate("scrollTo(0,document.body.scrollHeight)"); x=g.locator('#cv').bounding_box()
    import math
    g.mouse.move(x['x']+50,x['y']+100); g.mouse.down()
    for i in range(60): g.mouse.move(x['x']+50+i*4,x['y']+95+38*math.sin(i/4)*(1-i/80))
    g.mouse.up(); j(not g.is_disabled('#ok'),'con todo, ya deja'); g.wait_for_timeout(200); g.screenshot(path='f3.png')
    g.click('text=Firmo por el paciente'); j(g.is_disabled('#ok'),'por otro: pide nombre y parentesco'); g.fill('input[autocomplete=name]','Ana Local'); g.fill('input[placeholder^=Madre]','Madre'); j(not g.is_disabled('#ok') ,'y conserva la firma'); 
    resp['v']={'error':'menor'}; g.click('#ok'); g.wait_for_timeout(400); j('menor de edad' in g.inner_text('#er'),'dice por qué no'); g.fill('input[autocomplete=name]','Ana Local'); resp['v']={'estado':'firmada'}; g.click('#ok'); g.wait_for_timeout(500)
    j('Quedó firmado' in g.inner_text('h1') and env[-1]['firma'].startswith('data:image/png;base64,') and 1000<len(env[-1]['firma'])<120000 and env[-1]['parentesco']=='Madre' and env[-1]['leidos']==[True],'se guarda',env[-1:] and {k:str(v)[:60] for k,v in env[-1].items()}); g.screenshot(path='f4.png')
    for e in('no','vencida'):
        D={'estado':e}; g.reload(); g.wait_for_timeout(300); j('liga' in g.inner_text('h1'),e)
    j(g.evaluate("document.documentElement.scrollWidth<=innerWidth"),'nada se sale'); j(not er,'sin errores',er); print(f'   {ok}/{n}'); b.close()
