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

export const config = { path: "/api/plan" };

const MODELO = process.env.CLAUDE_MODEL || "claude-sonnet-5-5";
const SB_URL = process.env.SB_URL || process.env.SUPABASE_URL;
const SB_KEY = process.env.SB_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;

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

async function quienEs(req) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token || !SB_URL || !SB_KEY) return null;
  try {
    const r = await fetch(`${SB_URL}/auth/v1/user`, {
      headers: { apikey: SB_KEY, Authorization: `Bearer ${token}` },
    });
    if (!r.ok) return null;
    const u = await r.json();
    return u?.id ? u : null;
  } catch (e) {
    return null;
  }
}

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

Contestas SOLO con un objeto JSON, sin texto alrededor, así:
{"plan":[{"pieza":"16","caras":"O","catalogo_id":"<id del catálogo>","codigo_cdt":"D2391",
"nombre":"Resina compuesta sencilla","orden":1,"grupo":"basico","porque":"caries oclusal",
"revisar":false}],"notas":["..."],"falta_en_catalogo":["..."]}
"pieza" en FDI. "caras" con las iniciales O M D V L, o "" si no aplica.
"catalogo_id" tiene que ser uno de los que te paso. "revisar":true cuando quieras que ella
lo confirme antes. "notas" son frases cortas para ella, no para el paciente.`;

export default async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  if (!process.env.ANTHROPIC_API_KEY) return json({ error: "Falta ANTHROPIC_API_KEY" }, 500);

  const quien = await quienEs(req);
  if (!quien) return json({ error: "Sesión no válida" }, 401);

  let b;
  try { b = await req.json(); } catch (e) { return json({ error: "Falta el cuerpo" }, 400); }

  const caso = {
    paciente: { edad: b.edad || null, idioma: b.idioma || "es" },
    aseguranza: b.seguro || null,          // {aseguradora, prev, basico, mayor, maximo, deducible, usado}
    hallazgos: b.hallazgos || {},          // {"16":{estado:"caries",caras:["O"]}}
    fotos: b.fotos || [],                  // [{titulo, fecha}]
    dictado: b.dictado || "",              // lo que ella dictó
    ya_hecho: b.yaHecho || [],             // tratamientos que ya tiene
    catalogo: (b.catalogo || []).slice(0, 220),
  };

  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: MODELO,
        max_tokens: 2200,
        system: COMO_DENTISTA,
        messages: [{ role: "user", content: JSON.stringify(caso) }],
      }),
    });
    const data = await r.json();
    if (!r.ok) {
      console.error("Error de Claude", r.status, JSON.stringify(data));
      return json({ error: data?.error?.message || `Claude ${r.status}` }, 502);
    }
    const txt = (data.content || []).filter((c) => c.type === "text").map((c) => c.text).join("").trim();
    const limpio = txt.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
    let prop;
    try { prop = JSON.parse(limpio); }
    catch (e) { return json({ error: "No entendí la propuesta", crudo: limpio.slice(0, 600) }, 502); }

    const ids = new Set((b.catalogo || []).map((c) => c.id));
    const plan = (Array.isArray(prop.plan) ? prop.plan : [])
      .filter((p) => p && ids.has(p.catalogo_id))      // nada fuera del catálogo de ella
      .slice(0, 40)
      .map((p, i) => ({ ...p, orden: Number(p.orden) || i + 1 }));

    return json({
      ok: true,
      plan,
      notas: Array.isArray(prop.notas) ? prop.notas.slice(0, 8) : [],
      falta: Array.isArray(prop.falta_en_catalogo) ? prop.falta_en_catalogo.slice(0, 8) : [],
    });
  } catch (e) {
    console.error(e);
    return json({ error: e.message }, 500);
  }
};
