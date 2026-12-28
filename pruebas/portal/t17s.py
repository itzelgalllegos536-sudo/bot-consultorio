from ve import *
for w,h in((820,1180),(390,844)):
    b=Banco(s,w=w,h=h,dedo=True); J=b.js; g=b.pg
    J("p=>abrePaciente(p,'plan')",'p3'); b.esp(900); J("()=>{$('centro').scrollTop=0;scrollTo(0,0)}"); b.esp(200)
    m=J("()=>{const c=$('centro');return [c.scrollTop,c.scrollHeight,c.clientHeight,scrollY,document.documentElement.scrollHeight,innerHeight,getComputedStyle(c).overflowY]}"); print(w,m)
    cd=g.context.new_cdp_session(g)
    # donde esta un renglon visible
    J("()=>document.querySelector('.pl-r').scrollIntoView({block:'center'})"); b.esp(200)
    P=lambda:J("()=>[$('centro').scrollTop,scrollY]")
    for et,sel in(('renglon','.pl-r'),('fondo','.pl-k')):
        r=J("q=>{const L=[...document.querySelectorAll(q)].map(e=>e.getBoundingClientRect()).find(r=>r.top>120&&r.bottom<innerHeight-120);return L&&[L.left+L.width*.4,L.top+(q=='.pl-k'?8:L.height/2)]}",sel)
        for d in(1,-1):
            a=P()
            cd.send('Input.synthesizeScrollGesture',dict(x=r[0],y=r[1],yDistance=d*160,gestureSourceType='touch',speed=900)); b.esp(300); print('  ',et,d,a,'->',P(),'arr',J("()=>!!_plArr"))
    b.fin()
