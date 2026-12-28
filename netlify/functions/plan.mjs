// Proponer un plan de tratamiento desde el portal.
//
// El portal manda lo que ya sabe del paciente: los hallazgos del
// odontograma, las fotos y radiografías que subió, lo que la doctora
// dictó, si tiene aseguranza y con qué cobertura, y el catálogo con
// SUS precios y sus códigos. Aquí se arma una propuesta pensada como
// dentista y se regresa en forma de lista.
//
// La propuesta es eso: una propuesta. El portal la enseña editable y
// la última palabra es de la doctora. Aquí no se guarda nada.
//
// Variables en Netlify: ANTHROPIC_API_KEY, CLAUDE_MODEL, SB_URL, SB_KEY

import { piensa, textoDe, criterios, aFondo } from "./lib/cerebro.mjs";
import { sesionDe } from "./lib/sesion.mjs";
import * as agenda from "./lib/agenda.mjs";

export const config = { path: "/api/plan" };


const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });

const COMO_DENTISTA = `Eres la asistente clínica de la Dra. Itzel Gallegos, cirujana dentista en Tijuana.
Te paso lo que encontró en la revisión y armas una PROPUESTA de plan de tratamiento.

Cómo piensas:
· Primero lo urgente y lo que duele, luego lo que conserva el diente, al final lo estético.
· Una caries se restaura con resina; si ya perdió mucha estructura o tiene endodoncia, va corona.
· Un diente ausente se repone con implante o puente, y el implante lleva sus etapas:
  extracción si sigue ahí, injerto si hace falta, implante, pilar y corona. Cada etapa es su
  propio código y su propia cita.
· Si un hallazgo no alcanza para decidir (una caries que podría ser endodoncia), lo propones
  como está y lo marcas para revisar, en vez de inventar.
· Nunca propones nada que no esté en el catálogo que te paso. Si falta el tratamiento adecuado,
  lo dices en "falta_en_catalogo" y no inventas precio.

Si el paciente TIENE aseguranza:
· Agrupas por lo que la aseguranza entiende: preventivo (D0xxx-D1xxx), básico (D2xxx),
  mayor (D6xxx, D7xxx), ortodoncia (D8xxx).
· Ordenas aprovechando el máximo anual: lo que más cubre primero, y lo que se pueda esperar
  al siguiente año calendario lo señalas en la nota.
· Señalas lo que la aseguranza suele pedir (radiografía antes y después, fecha de extracción).

Si NO tiene aseguranza:
· Ordenas por urgencia y por lo que cuesta, en etapas que se puedan ir pagando.
· Propones lo que resuelve, no lo más caro.

Usa todo lo que te paso:
· "le_queda" es lo que le queda del máximo anual y "se_renueva" cuándo vuelve a tenerlo completo: reparte el
  plan entre los dos años si así le conviene al paciente, y dilo en la nota.
· "no_le_toca_todavia" es lo que su póliza no le cubre aún: si es necesario se propone igual, con la nota.
· "antecedentes": si algo cambia el tratamiento (alergia al látex o a la anestesia, embarazo, anticoagulantes,
  diabetes sin control), va en una nota al principio.
· "periodonto": con bolsas de 4 mm o más, primero se trata la encía y después lo restaurativo. En un cuadrante,
  4 dientes o más van con D4341 y de 1 a 3 con D4342.

Contestas SOLO con un objeto JSON, sin texto alrededor, así:
{"plan":[{"pieza":"16","caras":"O","catalogo_id":"<id del catálogo>","codigo_cdt":"D2391",
"nombre":"Resina compuesta sencilla","orden":1,"grupo":"basico","porque":"caries oclusal",
"revisar":false}],"notas":["..."],"falta_en_catalogo":["..."]}
"pieza" en FDI. "caras" con las iniciales O M D V L, o "" si no aplica.
"catalogo_id" tiene que ser uno de los que te paso. "revisar":true cuando quieras que ella
lo confirme antes. "notas" son frases cortas para ella, no para el paciente.`;

/* se piensa en una funcion de fondo (plan-fondo.mjs) y la respuesta se
   deja en cerebro_v2: aqui solo se recibe y se contesta que ya va */
export default async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  if (!process.env.ANTHROPIC_API_KEY) return json({ error: "Falta ANTHROPIC_API_KEY" }, 500);
  /* con perfil dado de alta: con solo sesion cualquiera que se registrara gastaba el saldo */
  const quien = await sesionDe(req);
  if (!quien) return json({ error: "Sesión no válida" }, 401);
  let b;
  try { b = await req.json(); } catch (e) { return json({ error: "Falta el cuerpo" }, 400); }
  try {
    if (/^[0-9a-f-]{36}$/i.test(b.trabajo || "")) {
      await agenda.sbPost("cerebro_v2", { id: b.trabajo, tipo: "plan", pregunta: "Propuesta de plan", estado: "pensando", de: quien.id });
      await aFondo(req, "/api/plan-fondo", JSON.stringify(b));
      return json({ ok: true, trabajo: b.trabajo }, 202);
    }
    return json({ ok: true, ...(await propon(b)) });
  } catch (e) {
    console.error(e);
    return json({ error: e.message }, 500);
  }
};

export async function propon(b) {
  const caso = {
    paciente: { edad: b.edad || null, idioma: b.idioma || "es" },
    antecedentes: b.antecedentes || null,
    aseguranza: b.seguro || null,
    periodonto: b.periodonto || null,
    hallazgos: b.hallazgos || {},          // {"16":{estado:"caries",caras:["O"]}}
    fotos: b.fotos || [],                  // [{titulo, fecha}]
    dictado: b.dictado || "",              // lo que ella dictó
    ya_hecho: b.yaHecho || [],             // tratamientos que ya tiene
    catalogo: (b.catalogo || []).slice(0, 220),
  };
  const data = await piensa({ system: COMO_DENTISTA + (await criterios("interno")), messages: [{ role: "user", content: JSON.stringify(caso) }], max: 24000 });
  const limpio = textoDe(data).replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  let prop;
  try { prop = JSON.parse(limpio); }
  catch (e) { const m = limpio.match(/\{[\s\S]*\}/); try { prop = JSON.parse(m[0]); } catch (e2) { throw new Error("No entendí la propuesta. Vuelve a pedirla."); } }
  const ids = new Set((b.catalogo || []).map((c) => c.id));
  return {
    plan: (Array.isArray(prop.plan) ? prop.plan : [])
      .filter((p) => p && ids.has(p.catalogo_id))      // nada fuera del catálogo de ella
      .slice(0, 40)
      .map((p, i) => ({ ...p, orden: Number(p.orden) || i + 1 })),
    notas: Array.isArray(prop.notas) ? prop.notas.slice(0, 8) : [],
    falta: Array.isArray(prop.falta_en_catalogo) ? prop.falta_en_catalogo.slice(0, 8) : [],
  };
}
