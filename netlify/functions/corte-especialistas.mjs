// El corte semanal de los especialistas: corre los domingos a las 8 pm
// y le manda a cada uno lo que le corresponde de la semana, más lo que
// quedó pendiente de pagarle. Nada de los ingresos de la casa.
//
// También se puede disparar a mano para probar:
//   https://bot-consultorio-itzel.netlify.app/api/corte-especialistas?clave=TU_CRON_SECRET
//   y con &solo=<id del especialista> para mandarle a uno nada más.

import { sb, mandaCorreo, correoDeCorte } from "./lib/correos.mjs";

// Una funcion programada NO puede llevar path propio: Netlify lo rechaza.
export const config = { schedule: "0 4 * * 1" }; // domingo 8 pm Tijuana

const json = (d, s = 200) =>
  new Response(JSON.stringify(d), { status: s, headers: { "Content-Type": "application/json" } });

/* La semana cierra el domingo: de lunes a domingo. */
function laSemana(hoy = new Date()) {
  const f = new Date(hoy);
  f.setDate(f.getDate() - ((f.getDay() + 6) % 7));   // el lunes de esta semana
  const iso = d => d.toISOString().slice(0, 10);
  const lun = new Date(f);
  const dom = new Date(f); dom.setDate(dom.getDate() + 6);
  return { desde: iso(lun), hasta: iso(dom) };
}

export default async (req) => {
  const url = new URL(req.url);
  if (process.env.CRON_SECRET && url.searchParams.get("clave") !== process.env.CRON_SECRET
      && req.headers.get("x-nf-event") !== "schedule") {
    return json({ error: "Clave incorrecta" }, 401);
  }

  const solo = url.searchParams.get("solo");
  const { desde, hasta } = laSemana();
  const salida = [];

  try {
    const esps = await sb("especialistas_v2",
      `activo=is.true&corte_semanal=is.true${solo ? `&id=eq.${solo}` : ""}`);

    for (const esp of esps) {
      if (!esp.email) { salida.push({ esp: esp.nombre, estado: "sin correo" }); continue; }

      const trats = await sb("tratamientos_v2",
        `especialista_id=eq.${esp.id}&completado=is.true&select=*&order=completado_en.desc&limit=300`);

      const hechos = trats.filter(t => (t.completado_en || "").slice(0, 10) >= desde
                                    && (t.completado_en || "").slice(0, 10) <= hasta);
      const pendientes = trats.filter(t => !t.pagado_especialista);

      if (!hechos.length && !pendientes.length) {
        salida.push({ esp: esp.nombre, estado: "nada que mandar" });
        continue;
      }

      /* el nombre del paciente, para que el corte se lea */
      const ids = [...new Set([...hechos, ...pendientes].map(t => t.paciente_id).filter(Boolean))];
      const pacs = ids.length
        ? await sb("pacientes_v2", `id=in.(${ids.join(",")})&select=id,nombre,apellidos`)
        : [];
      const nom = id => {
        const p = pacs.find(x => x.id === id);
        return p ? [p.nombre, p.apellidos].filter(Boolean).join(" ") : "Paciente";
      };
      const conNombre = l => l.map(t => ({ ...t, paciente: nom(t.paciente_id) }));

      try {
        const { asunto, html } = correoDeCorte(esp, {
          desde, hasta,
          hechos: conNombre(hechos),
          pendientes: conNombre(pendientes),
        });
        await mandaCorreo({ para: esp.email, asunto, html });
        salida.push({ esp: esp.nombre, estado: "enviado", hechos: hechos.length, pendientes: pendientes.length });
      } catch (e) {
        console.error("No salió el corte de", esp.nombre, e);
        salida.push({ esp: esp.nombre, estado: "no salió", error: e.message });
      }
    }

    return json({ ok: true, semana: { desde, hasta }, salida });
  } catch (e) {
    console.error(e);
    return json({ error: e.message }, 500);
  }
};
