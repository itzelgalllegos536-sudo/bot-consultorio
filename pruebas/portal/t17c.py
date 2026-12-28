from ve import *
from playwright.sync_api import sync_playwright
G=dict(x=400,y=600,yDistance=-200,gestureSourceType='touch',speed=900)
with sync_playwright() as p:
    br=p.chromium.launch()
    for touch,mob in((1,1),(1,0)):
        c=br.new_context(viewport=dict(width=820,height=1180),has_touch=bool(touch),is_mobile=bool(mob)); g=c.new_page(); g.set_content('<div id=c style="height:100vh;overflow:auto"><div style="height:3000px">x</div></div>'); cd=c.new_cdp_session(g)
        cd.send('Input.synthesizeScrollGesture',G); g.wait_for_timeout(500); print('simple',touch,mob,g.evaluate("c.scrollTop"))
    br.close()
for port in('anterior.html','nuevo.html'):
    b=Banco(s,w=820,h=1180,dedo=True,portal=port); J=b.js; g=b.pg; cd=g.context.new_cdp_session(g); J("()=>ir('hoy')"); b.esp(900)
    cd.send('Input.synthesizeScrollGesture',G); b.esp(500); print(port,'touch',J("()=>$('centro').scrollTop"))
    cd.send('Input.synthesizeScrollGesture',{**G,'gestureSourceType':'mouse'}); b.esp(500); print(port,'mouse',J("()=>$('centro').scrollTop")); 
    g.mouse.move(400,600); g.mouse.wheel(0,200); b.esp(400); print(port,'wheel',J("()=>$('centro').scrollTop")); b.fin()
