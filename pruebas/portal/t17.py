# el plan: arrastrar, escoger varios, agregar de un toque
from ve import *
import sys
ok=n=0
def j(c,q,d=None):
    global ok,n; n+=1; ok+=bool(c); print('   ok  ' if c else '   MAL ',q,'' if c else str(d)[:500])
b=abre('claro'); J=b.js; g=b.pg
def citas(): return {t['id']:(t.get('cita'),t.get('orden')) for t in b.db('tratamientos_v2')}
def ve(): J("p=>abrePaciente(p,'plan')",'p3'); b.esp(900); J("()=>document.querySelector('#pl-b').scrollIntoView({block:'center'})"); b.esp(200)
def caja(sel): r=g.locator(sel).first.bounding_box(); return r['x']+r['width']/2,r['y']+r['height']/2
def arrastra(a,z,dy=0):
    x,y=caja(a); g.mouse.move(x-40,y); g.mouse.down(); g.mouse.move(x-30,y+8,steps=3); X,Y=caja(z); g.mouse.move(X,Y+dy,steps=9); b.esp(80); f=J("()=>[!!document.querySelector('.pl-f'),!!document.querySelector('.pl-k.cae')]"); g.mouse.up(); b.esp(350); return f
ve(); j(J("()=>document.querySelectorAll('.pl-k:not(.pl-n)').length")==4,'salen sus cuatro citas')
f=arrastra('.pl-r[data-t=t5]','.pl-k[data-c="3"] .pl-z'); c=citas(); j(f==[True,True] and c['t5'][0]==3 and c['t6'][0]==4,'se arrastra de la cita 4 a la 3',[f,c]); b.foto('p1.png')
arrastra('.pl-r[data-t=t6]','.pl-r[data-t=t4]',-14); c=citas(); j(c['t6'][0]==3 and c['t6'][1]<c['t4'][1]<c['t5'][1],'y cae en el lugar donde la sueltas',c)
j(J("()=>document.querySelectorAll('.pl-k:not(.pl-n)').length")==3,'la cita que se quedo vacia desaparece')
arrastra('.pl-r[data-t=t4]','.pl-n'); c=citas(); j(c['t4'][0]==4,'soltarlo en Nueva cita hace otra',c)
arrastra('.pl-r[data-t=t3]','.pl-r[data-t=t4]',14); c=citas(); j(c['t3'][0]==3 and c['t4'][0]==3 and c['t5'][0]==2,'si una de en medio se vacia, las demas se recorren',c)
J("()=>{planMarca('t5');planMarca('t6')}"); b.esp(150); j('2 escogidos' in J("()=>$('pl-c').innerText"),'se escogen varios'); f=arrastra('.pl-r[data-t=t5]','.pl-k[data-c="3"] .pl-z',30); c=citas(); j(c['t5'][0]==c['t6'][0]==2 and c['t4'][0]==2,'y se mueven juntos',c)
g.locator('.pl-r[data-t=t4] select').select_option('0'); b.esp(350); c=citas(); j(c['t4'][0] is None and J("()=>[...document.querySelectorAll('.pl-k h3')].some(x=>x.textContent=='Sin cita')"),'el menu sigue y deja sin cita',c)
g.locator('.pl-r[data-t=t4] > span').click(); b.esp(300); j('Corona de zirconia' in J("()=>$('caja').innerText") and J("()=>$('capa').classList.contains('on')"),'un toque lo abre, no lo arrastra'); J("()=>cerrarModal()")
J("()=>{$('centro').scrollTop=0}"); g.locator('.dt[data-d="46"]').click(); b.esp(200); j('46' in J("()=>$('pl-d').innerText") and 'Primer molar' in J("()=>$('pl-d').innerText"),'tocar un diente lo abre a un lado',J("()=>$('pl-d').innerText"))
g.locator('.pl-ca button',has_text='O').first.click(); g.fill('#pl-q','carilla'); b.esp(150); x=J("()=>$('pl-l').innerText"); j('Carilla' in x and 'Corona' not in x,'buscar en el catalogo',x); g.fill('#pl-q','coro'); b.esp(120); m=len(b.db('tratamientos_v2')); g.locator('#pl-l .pl-t').first.click(); b.esp(900); l=b.db('tratamientos_v2'); t=l[-1]
if J("()=>$('capa').classList.contains('on')"): print('      etapas:',J("()=>$('caja').innerText")[:200].replace('\n',' ')); J("()=>guardaDiente()"); b.esp(900); l=b.db('tratamientos_v2'); t=l[-1]
j(len(l)>m and str(t['pieza'])=='46' and t['nombre'].startswith('Corona') and t.get('superficies')=='O','un toque lo agrega con su diente, sus caras y su precio',t); b.foto('p2.png')
J("()=>planMas()"); b.esp(150); x=J("()=>$('caja').innerText"); j(all(k in x for k in('Editar el plan','Imprimir','Paquete','Otro plan','Lo ve en su portal')),'todo lo de antes sigue en Mas',x); J("()=>cerrarModal()")
J("()=>{window.ES=[];const e=escribirA;escribirA=(...a)=>ES.push(a)}"); J("()=>planManda()"); b.esp(400); e=J("window.ES"); tk=[p for p in b.db('pacientes_v2') if p['id']=='p3'][0].get('portal_token'); j(e and tk and f'pacientesconsultorioitzel.netlify.app/p/{tk}' in e[0][2],'mandarselo lleva su liga buena',e)
J("()=>planVe('inicial')"); b.esp(150); b.foto('p3.png'); J("()=>planVe('plan')")
h=b.choques(); j(not b.err and not h['choca'] and not h['malconsulta'] and not h['sobran'],'nada truena y la base acepta todo',[b.err,h]); b.fin(); print(f'   {ok}/{n}')
