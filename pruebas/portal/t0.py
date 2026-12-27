from banco import *
b=Banco()
print('hoja', b.js("document.getElementById('hoja').innerText.slice(0,500)"))
for p in b.js("MENU.map(m=>m[0])"):
    n=len(b.err); m=len(b.con); b.js("p=>ir(p)",p); b.esp(500)
    print('==',p, len(b.js("document.getElementById('hoja').innerText")), 'girando' if b.js("!!document.querySelector('#hoja>.giro')") else '', b.err[n:], b.con[m:][:3])
for pid in ('p1','p2'):
  for t in ('resumen','datos','plan','odontograma'):
    n=len(b.err); m=len(b.con); b.js("([i,t])=>abrePaciente(i,t)",[pid,t]); b.esp(500); print('--',pid,t,len(b.js("document.getElementById('hoja').innerText")),b.err[n:],b.con[m:][:3])
print(json.dumps(b.choques(),ensure_ascii=False,indent=1)); b.foto('f0.png'); print(b.js("Object.keys(S.fallas)")); b.fin()
