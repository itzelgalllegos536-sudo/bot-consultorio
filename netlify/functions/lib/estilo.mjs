/* COMO NO HABLA ISABELLA.
   La lista sale de lo que la doctora corrigio leyendo una platica de
   verdad. Pedirselo al modelo en las instrucciones no basta: aqui se
   revisa el mensaje ANTES de mandarlo y, si trae una de estas, se
   reescribe. */
import { piensa, textoDe } from "./cerebro.mjs";
const VETADAS = [
  /hola,?\s+buenas\s*(?=[!.,¡¿?]|$)/i,
  /^¡?buenas!/i,
  /algo en particular/i,
  /acomod/i,
  /te busc(o|amos)/i,
  /\bapart(ar|o\b|amos|ad[oa]|ando|árte|é\b|as\b)/i,
  /se te guarda|te (lo|la) guard/i,
  /te sirve/i,
  /qued(a|ó|ar|arí?a) fij[oa]|dejarl[oa] fij[oa]/i,
  /horarios? equivocad|me equivoqué (con|en)( los)? horario|antes te di/i,
  /personas interesadas/i,
  /te late|checar|ándale|\boye\b/i,
];

export const malDicho = (t) => VETADAS.filter((r) => r.test(String(t || ""))).map((r) => String(r));

const ligas = (t) => String(t || "").match(/https?:\/\/\S+/g) || [];
/* horas, fechas y precios: tienen que quedar identicos */
const numeros = (t) => (String(t || "").replace(/https?:\/\/\S+/g, "").match(/\d+(?:[:.,]\d+)*/g) || []).sort().join("|");

export async function pule(texto) {
  if (!texto || !malDicho(texto).length) return texto;
  try {
    /* corregir una palabra no necesita pensarle mucho */
    const d = await piensa({ esfuerzo: "low", max: 4000,
        system:
          "CORRECCION DE ESTILO. Reescribe el mensaje de WhatsApp de una recepcionista dental: amable, educada, vocabulario cuidado, de tú, igual de corto. " +
          "No cambies ningún dato, hora, precio ni liga, y no agregues nada. Sustituye así: " +
          "'buenas' → 'buenos días/buenas tardes/buenas noches'; 'algo en particular' → 'algún tratamiento o tienes alguna duda'; " +
          "'te busco un horario' → '¿te gustaría agendar una cita?'; 'cuál te acomoda / te sirve' → 'cuál prefieres'; " +
          "'apartar / apartártelo / apartada' → 'agendar tu cita / agendada'; 'se te guarda' → 'tu horario queda reservado'; " +
          "'queda fija' → 'queda confirmada'. No pidas perdón por horarios anteriores. Devuelve SOLO el mensaje.",
        messages: [{ role: "user", content: texto }],
    });
    const nuevo = textoDe(d);
    /* si se perdio una liga o cambio un numero, vale mas la frase fea
       que una cita a otra hora o un pago perdido */
    if (!nuevo || ligas(texto).some((l) => !nuevo.includes(l)) || numeros(nuevo) !== numeros(texto)) return texto;
    return nuevo;
  } catch (e) {
    console.error("No pude pulir el mensaje:", e.message);
    return texto;
  }
}
