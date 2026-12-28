from ve import *
import sys
b=Banco(s,w=int(sys.argv[1]),h=int(sys.argv[2]),dedo=True); J=b.js; J("()=>{document.documentElement.dataset.tema='oscuro'}"); g=b.pg
J("p=>abrePaciente(p,'plan')",'p3'); b.esp(900); b.foto(f'/tmp/d{sys.argv[1]}.png'); J("()=>document.querySelector('.pl-k[data-c=\"4\"]').scrollIntoView({block:'center'})"); b.esp(300)
cd=g.context.new_cdp_session(g); T=lambda t,p: cd.send('Input.dispatchTouchEvent',dict(type=t,touchPoints=[dict(x=x,y=y) for x,y in p]))
c=lambda q:(lambda r:(r['x']+r['width']*.45,r['y']+r['height']/2))(g.locator(q).first.bounding_box())
a=c('.pl-r[data-t=t5]'); z=c('.pl-k[data-c="3"] .pl-z'); T('touchStart',[a]); b.esp(330); al=J("()=>!!_plArr")
for i in range(1,11): T('touchMove',[(a[0]+(z[0]-a[0])*i/10,a[1]+(z[1]-a[1])*i/10)]); b.esp(16)
b.foto(f'/tmp/da{sys.argv[1]}.png'); T('touchEnd',[]); b.esp(400); print('dedo: alza',al,'cita',[t.get('cita') for t in b.db('tratamientos_v2') if t['id']=='t5'])
# deslizar normal no arrastra
a=c('.pl-r[data-t=t4]'); y0=J("()=>$('centro').scrollTop"); T('touchStart',[a])
for i in range(1,9): T('touchMove',[(a[0],a[1]-i*22)]); b.esp(12)
r=J("()=>!!_plArr"); T('touchEnd',[]); b.esp(300); print('deslizar: arrastra',r,'se movio',J("()=>$('centro').scrollTop")-y0, 'ancho', J("()=>[document.documentElement.scrollWidth,innerWidth]"), b.err); b.fin()
