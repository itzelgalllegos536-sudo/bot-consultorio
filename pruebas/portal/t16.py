import json
from banco import *
from t13s import s
ok=n=0
def j(c,q,d=None):
    global ok,n; n+=1; ok+=bool(c); print('   ok  ' if c else '   MAL ',q,'' if c else str(d)[:600])
s['pacientes_v2'][1].update(nombre='Bree',apellidos='Hall',telefono='+1 3125550147',tel_pais='1')
p=s['pacientes_v2'][1]['id']; b=Banco(s,w=1360,h=900); J=b.js
J("()=>{window.FUERA_SMS=u=>window.SMSU=u;window.open=u=>{window.ABRE=u}}"); b.esp(500)
J("()=>whats('+1 3125550147',null,'Hi')"); j('wa.me/13125550147' in J("window.ABRE"),'antes: WhatsApp',J("window.ABRE"))
f=J("()=>[...document.scripts].map(x=>x.textContent).join('').match(/(?:async )?function (\\w+)\\([^)]*\\)\\{[^]{0,400}?S\\.altaEdit = p/)?.[1]||''"); print('   form',f)
J("p=>abrePaciente(p)",p); b.esp(700); J("()=>{const e=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Editar');e.click()}"); b.esp(700); j(J("()=>!!document.querySelector('#al-canal')"),'en su expediente se escoge por dónde'); b.pg.locator('#al-canal').scroll_into_view_if_needed(); J("()=>{document.querySelector('#al-canal').value='sms'}"); b.foto('n1.png'); J("()=>guardaAltaFull(false,true)"); b.esp(1200)
q=[x for x in b.db('pacientes_v2') if x['id']==p][0]; j(q.get('canal')=='sms' and q['telefono']=='+1 3125550147','queda guardado',q)
J("()=>{ABRE='';whats('+1 3125550147',null,'Hi Bree')}"); j(J("window.SMSU")=='sms:+13125550147&body=Hi%20Bree' and not J("window.ABRE"),'ya no abre WhatsApp: abre Mensajes',J("window.SMSU"))
J("()=>escribirA('+1 3125550147','Bree Hall','Hi')"); b.esp(200); j('mensaje de texto' in J("()=>document.querySelector('#caja').innerText"),'y al escribirle lo dice')
j(J("()=>CONSENT_TEMPLATES.length")==13 and J("()=>['implante','carilla','incrustacion','injerto','periodoncia','ortodoncia'].every(k=>armaDocumento(k,{pacienteNombre:'A B'}).includes('Aceptación.')&&!/undefined|null/.test(armaDocumento(k,{pacienteNombre:'A B'})))"),'los trece formatos arman bien')
j(not b.err and not any(b.choques().values()),'sin errores',[b.err,b.choques()]); print(f'   {ok}/{n}'); b.fin()
