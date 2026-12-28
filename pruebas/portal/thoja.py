from ve import *
s['config_v2']+=[dict(key='clinica_tel',value='663 118 0376'),dict(key='clinica_dir',value='Calz. Defensores de Baja California 40, Buena Vista, Tijuana')]
b=abre('claro'); J=b.js; J("p=>abrePaciente(p,'plan')",'p3'); b.esp(900)
for i in('es','bi'):
    J("()=>{window.__h='';window.open=()=>({document:{write:x=>__h+=x,close(){},getElementById(){}},focus(){},print(){},close(){}})}"); J("i=>hojaParaPaciente(i,i=='bi')",i); b.esp(500); h=J("__h")
    g=b.b.new_page(); g.set_viewport_size(dict(width=816,height=1056)); g.route('**/*',b.ruta); open('hojap.html','w').write(h); g.goto('https://portal.test/hojap.html'); g.wait_for_timeout(700); g.screenshot(path=f'/tmp/hp-{i}.png'); g.close()
print(b.err); b.fin()
