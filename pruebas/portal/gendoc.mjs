import * as X from "/home/claude/bot/netlify/functions/lib/consent-textos.mjs"; import * as E from "/home/claude/bot/netlify/functions/lib/consent-en.mjs"; import fs from "node:fs";
const d={pacienteNombre:"Rosa Local",fechaNac:"4 de mayo de 1990",nacEn:"May 4, 1990",diente:"16"};
const doc=(k)=>({titulo:X.CONSENT_TEMPLATES.find(t=>t.clave===k).titulo,titulo_en:E.TITULOS_EN[k],html:X.CONSENT_BODIES[k](d),html_en:E.CUERPOS_EN[k](d),faltan:[]});
fs.writeFileSync("doc.json",JSON.stringify({estado:"abierta",idioma:"es",nombre:"Rosa",completo:"Rosa Local",menor:false,docs:[doc("resina")]}));
const t=X.membreteConsent(d)+`<h2 class="cf-titulo">${doc("resina").titulo}</h2>`+doc("resina").html+X.bloqueFirmas(d)+X.selloConsent({lugar:"Firmado a distancia por el paciente",selloTexto:"27 de diciembre de 2026 · 5:10 pm · desde iPhone"}); fs.writeFileSync("texto.json",JSON.stringify(t));
