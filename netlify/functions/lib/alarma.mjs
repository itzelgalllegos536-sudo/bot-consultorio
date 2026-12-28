/* Lo que no puede esperar despues de una extraccion o una cirugia. Se
   prefiere avisar de mas: ella lee el mensaje tal cual y decide. */
const MAL = /doli|duele|dolor|punz|sangr|hinch|inflam|fiebre|calentura|temperatura|\bpus\b|infec|mal olor|adormec|dormid[oa]|no puedo (abrir|tragar|respirar|dormir)|se me (sali[oó]|cay[oó]|abri[oó])|punto(s)? (se|suelt)|pain|hurt|bleed|swell|swollen|fever|numb|infect|can.?t (open|swallow|breathe)/i;
const BIEN = /^(?!.*\b(pero|aunque|but)\b).*\b(ya no|no (me|tengo|he tenido|siento|hay)|nada de|sin|no more|no)\b.{0,25}(doli|duele|dolor|sangr|hinch|inflam|molest|pain|bleed|swell)/i;
export function senalDeAlarma(texto, cuidado) {
  if (!cuidado?.que || Date.now() - Number(cuidado.ts || 0) > 6 * 864e5) return false;
  const t = String(texto || "");
  return MAL.test(t) && !BIEN.test(t);
}
