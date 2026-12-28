"""Los textos de los consentimientos viven en UN solo lugar: nuevo.html.
Esto los copia tal cual para el servidor. Si se corrige uno en el portal,
se corre de nuevo:  python3 herramientas/saca-textos.py ruta/nuevo.html"""
import re,sys,pathlib
h=pathlib.Path(sys.argv[1]).read_text()
def corte(a,b): i=h.index(a); return h[i:h.index(b,i)+len(b)]
def fn(n): return corte('function %s('%n,'\n}\n')
P=[corte('const CONSENT_TEMPLATES = [','\n];\n'),corte('const CONSENT_BODIES = {','\n};\n')]
P+=[re.search(r"const %s = .*\n"%c,h).group(0) for c in('DOCTORA_NOMBRE','DOCTORA_CEDULA')]
P+=[fn(n) for n in('aparatoDe','selloConsent','bloqueFirmas','camposDe','campoSugerido','cuerpoPropio','consentSugerido','consentFalta','ortoConsent')]
m=fn('membreteConsent').replace('S.config || {}','(d && d.cfg) || {}')
out='''/* ═══ NO SE EDITA A MANO ═══
   Copia exacta de los textos y las firmas del portal (nuevo.html).
   La hace herramientas/saca-textos.py y la prueba 15 revisa que sigan
   iguales. */
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
'''+''.join('\n'+re.sub(r'^(const|function) ',r'export \1 ',p,count=1) for p in P+[m])
pathlib.Path(__file__).parent.parent.joinpath('netlify/functions/lib/consent-textos.mjs').write_text(out); print('listo',len(out))
