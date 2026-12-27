import { SYSTEM_PROMPT } from "./conocimiento.mjs";
import { tiposDeCita, politicaDeCitas, config_ } from "./tipos.mjs";
import * as agenda from "./agenda.mjs";
import { TOOLS_DOCTORA, ejecutaDoctora, promptDoctora } from "./doctora.mjs";
import { listarChats, leerChat } from "./comun.mjs";
import { buscaTipo, cobroPendiente, enDinero, esDeAlta } from "./cobro.mjs";

const MODELO = process.env.CLAUDE_MODEL || "claude-sonnet-5-5";

const TOOLS = [
  {
    name: "registrar_aviso",
    description:
      "Registra algo que la doctora debe ver en su bandeja: datos de seguro, urgencia, la persona pide hablar con la doctora, queja, o una duda que no puedes resolver. Para citas usa las herramientas de agenda. " +
      "Cuando registres algo que necesita respuesta de la doctora, en 'pregunta' va LA PREGUNTA que ella tiene que contestarte, redactada para que la pueda resolver de un renglón: 'Rubi quiere agendar limpieza, ¿a qué hora la meto y cuánto le cobro?'. No un reporte de lo que pasó: una pregunta. Lo que ella conteste se lo mandas tú a la paciente, así que pregunta lo que de verdad te hace falta para poder contestarle. "
      + "Usa el tipo 'no_se' cuando NO estés segura de algo: le llega un WhatsApp a la doctora y la conversación queda en pausa. Vale más que la doctora conteste tarde a que tú inventes un dato. PERO AUN ASÍ LE CONTESTAS A LA PERSONA: una línea corta diciéndole que lo estás confirmando y que en un momento le contestas. Nunca la dejes sin respuesta: desde su lado, el silencio se siente igual que si la hubieran ignorado. Lo que no haces es inventar el dato. " +
      "Usa 'hoy_mismo' cuando pidan cita para hoy o para dentro de un rato: ahí SÍ le contestas 'déjame confirmarlo y te aviso en un momento', y ella decide si alcanza a atenderlos.",
    input_schema: {
      type: "object",
      properties: {
        tipo: {
          type: "string",
          enum: ["cita", "seguro", "urgente", "hablar_con_doctora", "queja", "duda", "no_se", "hoy_mismo"],
        },
        pregunta: {
          type: "string",
          description: "La pregunta concreta que la doctora tiene que contestar para que tú puedas seguir con la paciente. Una sola, de un renglón. Déjala vacía solo si de verdad no hay nada que preguntar.",
        },
        detalle: {
          type: "string",
          description:
            "Resumen corto con los datos que dio la persona. Solo lo que la persona dijo.",
        },
      },
      required: ["tipo", "detalle"],
    },
  },
  {
    name: "ver_mis_citas",
    description:
      "Consulta las próximas citas de la persona con la que estás hablando, con su fecha, hora, tratamiento, si ya está confirmada y hasta cuándo tiene para confirmar. Úsala cuando pregunte por su cita, cuando quiera confirmarla, moverla o cancelarla, y antes de ofrecerle horarios nuevos.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "confirmar_cita",
    description:
      "Confirma una cita de la persona. Úsala solo cuando diga claramente que SÍ va a asistir. Primero consulta ver_mis_citas para saber cuál es.",
    input_schema: {
      type: "object",
      properties: { cita_id: { type: "string", description: "El id que te dio ver_mis_citas" } },
      required: ["cita_id"],
    },
  },
  {
    name: "cancelar_cita",
    description:
      "Cancela una cita de la persona. Úsala solo cuando lo pida de forma clara. Antes de usarla, pregúntale si está segura.",
    input_schema: {
      type: "object",
      properties: {
        cita_id: { type: "string" },
        motivo: { type: "string", description: "Lo que dijo la persona, en pocas palabras" },
      },
      required: ["cita_id"],
    },
  },
  {
    name: "liga_de_pago",
    description:
      "Te da la liga para pagar el anticipo de una cita que ya existe. Úsala cuando la pida, cuando pregunte cómo pagar, o cuando ver_mis_citas diga que no está pagada y la persona te esté hablando de esa cita. Mándasela tal cual en tu mensaje.",
    input_schema: {
      type: "object",
      properties: { cita_id: { type: "string", description: "El id que te dio ver_mis_citas" } },
      required: ["cita_id"],
    },
  },
  {
    name: "horarios_disponibles",
    description:
      "Trae los horarios que la doctora puede ofrecer, ya ordenados por conveniencia. Úsala cuando la persona quiera una cita o quiera moverla. Ofrécele TAL CUAL los que te devuelva, sin inventar otros ni cambiar las horas.",
    input_schema: {
      type: "object",
      properties: {
        tipo: {
          type: "string",
          description: "Cuál de los tipos de cita de la lista es, con el nombre TAL CUAL. De ahí sale cuánto tiempo buscar: ponlo siempre que lo sepas.",
        },
        duracion_min: {
          type: "number",
          description: "Cuánto va a durar, en minutos. SI EL TRATAMIENTO VIENE EN LA LISTA DE TIPOS, DÉJALO VACÍO: la duración sale de ahí sola y es la buena. Sólo lo llenas para algo que no está en la lista: una revisión de primera vez son 45, un tratamiento 120 —el tiempo incluye consentimiento, acomodar, cobrar y limpiar— y una cirugía con especialista 180. Nunca pongas menos para que algo quepa, y nunca le digas a la paciente cuánto dura: eso es cosa de la agenda.",
        },
        franja: {
          type: "string",
          enum: ["cualquiera", "manana", "tarde"],
          description: "Solo si la persona pidió mañana o tarde.",
        },
      },
    },
  },
  {
    name: "apartar_cita",
    description:
      "Aparta uno de los horarios que te dio horarios_disponibles. Queda como solicitud y después se confirma. Úsala solo cuando la persona haya escogido un horario y te haya dado su nombre completo.",
    input_schema: {
      type: "object",
      properties: {
        fecha: { type: "string", description: "Tal como te la dio horarios_disponibles (2026-12-15)" },
        hora: { type: "string", description: "Tal como te la dio horarios_disponibles (13:00)" },
        duracion_min: { type: "number", description: "Minutos. DÉJALO VACÍO si pusiste el tipo: la duración sale del tipo, que es la buena. Sólo para algo que no esté en la lista." },
        nombre: { type: "string", description: "Nombre completo de la persona" },
        motivo: { type: "string", description: "Para qué viene, en pocas palabras" },
        tipo: {
          type: "string",
          description: "De cuál de los tipos de cita de la lista es, con el nombre TAL CUAL aparece ahí (por ejemplo 'Consulta y valoración' o 'Limpieza'). Sin esto la cita queda sin precio y sin anticipo, así que ponlo siempre que puedas saberlo.",
        },
      },
      required: ["fecha", "hora", "nombre"],
    },
  },
];

/* ─────────── ejecución de las herramientas ───────────
   Regla de seguridad: Isabella solo puede tocar citas de ESE número.
   Lo que escribe el paciente es texto, no órdenes: aunque mande un id
   ajeno o pida "cancela todas las citas", aquí se revisa el teléfono
   antes de mover nada.                                                */

async function ejecutar(nombre, args, chat, avisos) {
  if (nombre === "registrar_aviso") {
    avisos.push({ tipo: args.tipo, detalle: args.detalle, pregunta: args.pregunta || "" });
    return "Registrado. La doctora lo verá en su bandeja.";
  }

  if (!agenda.hayAgenda()) {
    return "La agenda no está disponible en este momento. Toma los datos y registra un aviso con registrar_aviso para que la doctora lo vea.";
  }

  const paciente = chat.paciente ?? (chat.paciente = await agenda.pacientePorWa(chat.wa_id));

  try {
    if (nombre === "ver_mis_citas") {
      const { reglas } = await agenda.cargar();
      const citas = await agenda.citasDe(chat.wa_id, paciente);
      if (!citas.length) {
        return JSON.stringify({
          citas: [],
          nota: "No tiene ninguna cita próxima a su nombre con este número.",
        });
      }
      return JSON.stringify({
        paciente_conocido: Boolean(paciente),
        citas: citas.map((c) => ({
          cita_id: c.id,
          cuando: `${agenda.fechaEnPalabras(c.fecha)} a las ${agenda.horaEnPalabras(c.hora)}`,
          fecha: c.fecha,
          hora: c.hora,
          tratamiento: c.tratamiento || "por definir",
          estado: c.estado,
          pagada: c.pago_estado === "pagado",
          confirmar_antes_de: agenda.limiteEnPalabras(c, reglas),
        })),
      });
    }

    if (nombre === "confirmar_cita" || nombre === "cancelar_cita" || nombre === "liga_de_pago") {
      const cita = await agenda.citaPorId(args.cita_id);
      if (!cita) return "No encontré esa cita.";
      const esSuya =
        agenda.diezDigitos(cita.telefono) === agenda.diezDigitos(chat.wa_id) ||
        (paciente && cita.paciente_id === paciente.id);
      if (!esSuya) {
        console.error("Intento de tocar una cita ajena", args.cita_id, chat.wa_id);
        return "Esa cita no está a nombre de este número, no la puedo mover. Ofrece registrar un aviso para que la doctora revise.";
      }
      /* La liga del anticipo, si debe algo. Si no se pudo hacer, la
         doctora se entera en el momento y a la paciente no se le
         inventa nada. */
      const laLiga = async () => {
        const cobro = await cobroPendiente(cita);
        if (!cobro) return null;
        if (cobro.liga) return `Falta su pago de ${enDinero(cobro.monto, cobro.moneda)}. Mándale esta liga TAL CUAL en tu mensaje: ${cobro.liga}`;
        avisos.push({
          tipo: "cita",
          detalle: `${cita.nombre || "La paciente"} necesita su liga de pago y no la pude hacer: ` +
            (cobro.falta === "monto" ? "la cita no dice de cuánto es." : "Clip no contestó.") + " Mándasela tú.",
        });
        return "Falta su pago, pero la liga no salió todavía. Dile que en un momento se la mandamos por aquí. No inventes una liga ni un monto.";
      };
      if (nombre === "liga_de_pago")
        return (await laLiga()) || "Esa cita no debe nada. No le cobres.";
      if (nombre === "confirmar_cita") {
        await agenda.confirmar(cita.id);
        const porPagar = await laLiga().catch((e) => { console.error("Liga:", e.message); return null; });
        avisos.push({
          tipo: "cita",
          detalle: `Confirmó su cita del ${agenda.fechaEnPalabras(cita.fecha)} a las ${agenda.horaEnPalabras(cita.hora)}.`,
          sinPendiente: true,
        });
        return `Confirmada la cita del ${agenda.fechaEnPalabras(cita.fecha)} a las ${agenda.horaEnPalabras(cita.hora)}. Dile que ahí la esperamos.${porPagar ? " " + porPagar : ""}`;
      }
      await agenda.cancelar(cita.id, args.motivo || "cancelada por el paciente por WhatsApp");
      avisos.push({
        tipo: "cita",
        detalle: `CANCELÓ su cita del ${agenda.fechaEnPalabras(cita.fecha)} a las ${agenda.horaEnPalabras(cita.hora)}. Motivo: ${args.motivo || "no lo dijo"}.`,
      });
      return "Cancelada. Pregúntale si quiere que le busques otro día.";
    }

    if (nombre === "horarios_disponibles") {
      /* La misma fuente que la autoagenda de la página: porDia reparte
         mañana y tarde y va variando la hora de un día a otro.

         Antes esto llamaba a sugerir(), que da UNA opción por día y
         siempre la mejor puntuada —y la mejor puntuada es siempre la
         más temprana—. Resultado: Isabella ofrecía 10:00, 10:00 y
         10:00 tres días seguidos, y a quien solo puede después de las
         4 le parecía que nunca hay espacio. La página ya estaba
         arreglada; esto se había quedado atrás. */
      const dias = await agenda.porDia({
        duracion: Number(args.duracion_min) || Number(
          args.tipo ? (await buscaTipo({ nombre: args.tipo }).catch(() => null))?.duracion_min : 0
        ) || null,
        franja: args.franja || "cualquiera",
        porDia: 2,
        maxDias: 5,
      });
      const opciones = dias.flatMap((d) => d.horas);
      if (!opciones.length) {
        return "No hay horarios libres en las próximas dos semanas. Registra un aviso para que la doctora le acomode algo.";
      }
      return JSON.stringify({
        opciones,
        nota:
          "Ofrécele estos horarios con las mismas palabras, y NO inventes otros. " +
          "No se los eches todos encima: menciona dos o tres, y si le pide " +
          "mañana o tarde, escoge de esta misma lista los que le queden.",
      });
    }

    if (nombre === "apartar_cita") {
      /* Cual de las tres es, y con ella su costo. Entre primera vez y
         seguimiento no decide el modelo: decide si ya es paciente. */
      const en = paciente?.idioma === "en";
      const deAlta = await esDeAlta(paciente?.id);
      const tipo = (await buscaTipo({ nombre: args.tipo, deAlta, en })) ||
        (await buscaTipo({ nombre: args.motivo, deAlta, en })) ||
        (deAlta ? null : await buscaTipo({ nombre: "primera vez", deAlta: false, en }));
      if (!tipo)
        return "NO la aparté: ya es paciente y lo que pide no es seguimiento ni limpieza. " +
          "Dile que en un momento le confirmas su cita, y registra un aviso preguntándole a la doctora qué cita le pone y cuánto se le cobra.";

      const { cita, pagaAnticipo, aprobar, anticipo, moneda, liga } = await agenda.apartar({
        tipoId: tipo.clave,
        en,
        origen: "whatsapp",
        fecha: args.fecha,
        hora: args.hora,
        /* Sin duracion se pasa null a proposito: apartar() le pone los
           120 de la doctora. Aqui iba 60 fijo, o sea que una cita que
           el paciente pidio por WhatsApp se apartaba a la mitad de lo
           que de verdad dura y la siguiente quedaba encimada. */
        duracion: Number(args.duracion_min) || tipo.duracion_min || null,
        nombre: args.nombre,
        telefono: chat.wa_id,
        pacienteId: paciente ? paciente.id : null,
        tratamiento: tipo.nombre,
        motivo: args.motivo || "",
        conocido: Boolean(paciente),
      });
      avisos.push({
        tipo: "cita",
        detalle: `Apartó cita por WhatsApp: ${args.nombre} · ${agenda.fechaEnPalabras(cita.fecha)} a las ${agenda.horaEnPalabras(cita.hora)} · ` +
          `${tipo.nombre}${args.motivo ? ` (${args.motivo})` : ""}. ` +
          (liga ? `Ya le di su liga de ${enDinero(anticipo, moneda)}.`
                : `\u26A0\uFE0F NO salió su liga de ${enDinero(anticipo, moneda)}: mándasela tú.`),
      });
      const dinero = anticipo
        ? `$${Number(anticipo).toLocaleString("es-MX")} ${moneda || "MXN"}` : null;
      return JSON.stringify({
        apartada: true,
        cuando: `${agenda.fechaEnPalabras(cita.fecha)} a las ${agenda.horaEnPalabras(cita.hora)}`,
        duracion_min: cita.duracion_min,
        paga_anticipo: pagaAnticipo,
        anticipo: dinero,
        liga_de_pago: liga || null,
        la_doctora_confirma: aprobar,
        /* La liga se le manda AQUI MISMO. Antes se le prometia que
           la doctora se la mandaba y nadie se la mandaba nunca. */
        nota: !pagaAnticipo
          ? "Dile que queda apartada y que se la confirman por aquí. En plural, sin nombrar a la doctora."
          : liga
            ? `Queda apartada. Dale la liga TAL CUAL viene en liga_de_pago, en el mismo mensaje, y dile que al pagar ${dinero} queda fija. Nada de "la doctora te la manda": la liga ya la tienes.`
            : `Queda apartada. NO hay liga todavía: dile que después le mandan la liga por aquí para dejarla fija. Así, "le mandamos", nunca "la doctora te la manda". Y no inventes una liga.`,
      });
    }
  } catch (e) {
    if (e.ocupado) {
      return "Ese horario ya se ocupó. Vuelve a pedir horarios_disponibles y ofrécele los nuevos.";
    }
    console.error("Herramienta", nombre, "falló:", e.message);
    return "No pude hacerlo en este momento. Toma los datos y registra un aviso para la doctora.";
  }

  return "Esa herramienta no existe.";
}

// Convierte el historial guardado al formato que pide Claude (roles alternados)
function historialParaClaude(mensajes) {
  const out = [];
  for (const m of mensajes.slice(-30)) {
    const role = m.de === "paciente" ? "user" : "assistant";
    const text =
      m.de === "doctora" ? `(La doctora respondió personalmente:) ${m.texto}` : m.texto;
    const last = out[out.length - 1];
    if (last && last.role === role) last.content += `\n${text}`;
    else out.push({ role, content: text });
  }
  // Claude necesita que el primer mensaje sea del usuario
  while (out.length && out[0].role !== "user") out.shift();
  /* ...y que el ULTIMO tambien lo sea. Sin esto salia el error
     "This model does not support assistant message prefill. The
     conversation must end with a user message": pasa cuando lo ultimo
     guardado es algo que dijo Isabella -un aviso que se mando solo, o
     dos webhooks que entraron encimados-, y entonces la conversacion
     se le queda colgada a la doctora a media peticion. */
  while (out.length && out[out.length - 1].role !== "user") out.pop();
  return out;
}

/* ══════════════════════════════════════════════════════════════════
   LA VUELTA CON CLAUDE
   La misma para las pacientes y para la doctora; lo que cambia es el
   prompt, las herramientas y quién las ejecuta.
   ══════════════════════════════════════════════════════════════════ */
/* ── LA TRAZA ──────────────────────────────────────────────────
   La doctora no podia ver QUE estaba contestando Isabella ni por
   que: solo quedaba guardado el texto final, asi que cuando algo
   salia raro no habia manera de saber si fue el prompt, una
   herramienta que trono o una consulta vacia. Aqui se va anotando
   cada herramienta que uso, con que la llamo y que le contesto, y
   eso se guarda junto al mensaje. Es lo mismo que ella veria si
   pudiera asomarse por encima del hombro de Isabella. */
async function vuelta({ system, tools, messages, ejecuta, maxTokens = 700, traza }) {
  for (let i = 0; i < 8; i++) {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      /* ── EL MISMO TEXTO, OCHO VECES ───────────────────────
         Las instrucciones y las herramientas son identicas en cada
         vuelta, y un solo mensaje puede dar hasta ocho: son ~6,600
         tokens del lado de la paciente y ~7,700 del lado de la
         doctora que se mandaban completos cada vez. Marcandolos
         para cache, la primera vuelta los guarda y las siguientes
         los leen a una fraccion del precio.

         El corte va en las instrucciones, que van despues de las
         herramientas: asi las dos cosas entran al cache. Lo que
         cambia en cada vuelta -la conversacion- se queda fuera, que
         es justo como debe ser. */
      body: JSON.stringify({
        model: MODELO,
        max_tokens: maxTokens,
        system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
        tools,
        messages,
      }),
    });
    const data = await r.json();
    if (!r.ok) {
      console.error("Error de Claude", r.status, JSON.stringify(data));
      throw new Error(data?.error?.message || `Claude ${r.status}`);
    }
    const usos = data.content.filter((c) => c.type === "tool_use");
    if (data.stop_reason !== "tool_use" || usos.length === 0) {
      const dicho = data.content.filter((c) => c.type === "text").map((c) => c.text).join("\n").trim();
      /* por que se callo, cuando se callo: es el caso que mas duele */
      if (traza && !dicho) traza.push({ paso: "sin texto", razon: data.stop_reason || "" });
      return dicho;
    }
    messages.push({ role: "assistant", content: data.content });
    const resultados = [];
    for (const t of usos) {
      const salida = await ejecuta(t.name, t.input || {});
      if (traza) traza.push({
        paso: t.name,
        con: t.input || {},
        resultado: String(salida == null ? "" : salida).slice(0, 500),
      });
      resultados.push({ type: "tool_result", tool_use_id: t.id, content: salida });
    }
    messages.push({ role: "user", content: resultados });
  }
  return "";
}

/**
 * Isabella cuando le escribe la doctora (o alguien del consultorio).
 * `enviar(telefono, texto) -> boolean` lo pone quien la llama (el webhook),
 * para que este archivo no dependa de WhatsApp ni de los blobs.
 * Devuelve { texto }.
 */
/* ── QUIEN ESTA ESPERANDO AHORITA ─────────────────────────────
   Isabella le pregunta algo a la doctora y la conversacion con la
   paciente se queda en pausa. Antes el lado de la doctora no sabia
   que eso existia: ella contestaba y la respuesta se quedaba ahi,
   mientras la paciente seguia esperando. Rubi espero tres horas.

   Esto le pone enfrente, en cada mensaje, quien esta esperando y
   desde hace cuanto, para que al contestarle Isabella sepa a quien
   le toca esa respuesta y se la lleve. */
async function quienEspera() {
  let chats = [];
  try { chats = await listarChats(); } catch { return ""; }
  const esperando = chats
    .filter((c) => c?.esperando?.pregunta && c.pausado)
    .sort((a, b) => Number(a.esperando.desde || 0) - Number(b.esperando.desde || 0));
  if (!esperando.length) return "";

  const rato = (ts) => {
    const min = Math.round((Date.now() - Number(ts || 0)) / 60000);
    if (!Number.isFinite(min) || min < 1) return "hace nada";
    if (min < 60) return `hace ${min} min`;
    const h = Math.floor(min / 60);
    return `hace ${h} h${min % 60 ? ` ${min % 60} min` : ""}`;
  };
  return `\n\n# Quién está esperando una respuesta tuya\n` +
    esperando.map((c) =>
      `- **${c.nombre || "+" + c.wa_id}** (${c.wa_id}), ${rato(c.esperando.desde)}. ` +
      `Dijo: "${String(c.esperando.dijo || "").slice(0, 150)}". ` +
      `Te pregunté: ${c.esperando.pregunta}`
    ).join("\n") +
    `\n\nSi su mensaje contesta alguna de éstas, aunque sea de pasada y sin decir a quién: ` +
    `usa contestar_al_que_espera con el número de esa paciente. Tú le redactas el mensaje como le hablas ` +
    `a las pacientes —corto y cálido, no le reenvíes las palabras de la doctora tal cual, y no le cuentes ` +
    `que se le preguntó a nadie—. Esa herramienta manda y quita la pausa de una vez. No le preguntes a la ` +
    `doctora si lo mandas: ya te contestó, y la paciente lleva rato esperando. Eso es lo único que importa aquí.` +
    `\n\nSi su mensaje NO contesta ninguna de éstas, no las menciones: esto es para que entiendas de quién habla, no para recordárselo.`;
}

export async function responderDoctora(chat, quien, enviar) {
  const messages = historialParaClaude(chat.mensajes);
  let reglas = null, tipos = [];
  try { ({ reglas, tipos } = await agenda.cargar()); } catch { /* sin reglas se sigue */ }
  const texto = await vuelta({
    system: promptDoctora(quien, reglas, tipos) + (await quienEspera()),
    tools: TOOLS_DOCTORA,
    messages,
    maxTokens: 900,
    ejecuta: (nombre, args) =>
      ejecutaDoctora(nombre, args, quien, { chat, enviar: enviar || (async () => false) }),
  });
  return { texto, avisos: [] };
}

/**
 * Genera la respuesta de Isabella.
 * Devuelve { texto, avisos: [{tipo, detalle}] }
 */

/* Lo que el anuncio trajo. El webhook lo guarda en el primer mensaje;
   aquí se le dice a Isabella, en palabras, para que abra la plática
   sabiendo a qué viene la persona en vez de preguntar "¿en qué te
   puedo ayudar?" a alguien que acaba de picarle a una promoción. */
function deDondeLlego(chat) {
  const v = chat.vinoDe;
  if (!v || !(v.titulo || v.texto)) return "";
  const cuando = v.ts ? Math.round((Date.now() - v.ts) / 60000) : null;
  const fresco =
    cuando == null ? "" :
    cuando < 60 ? " (le picó hace un rato, en esta misma plática)" :
    ` (le picó hace ${Math.round(cuando / 60)} h; si ya pasó rato, no lo traigas de la nada)`;
  return (
    `\nEsta persona NO llegó sola: llegó por ${v.tipo === "post" ? "una publicación" : "un anuncio"}` +
    ` de Instagram o Facebook${fresco}.` +
    (v.titulo ? ` El anuncio decía: "${v.titulo}".` : "") +
    (v.texto ? ` Y abajo: "${v.texto}".` : "") +
    ` Sigue las reglas de "Cuando la persona llega por un anuncio".`
  );
}

/* Los precios, de la misma fuente que la página de citas.
   Antes vivían escritos en el prompt y se quedaron viejos: Isabella
   decía 28 dólares donde la página cobraba 17. Si la consulta falla,
   NO se inventa una lista: se le dice que no la tiene, y por su regla
   de "si no sabes, no contestes" eso la manda con la doctora. */
/* Ya le salio la plantilla de su cita, que no lleva liga. En cuanto
   contesta -lo que sea, no solo el boton- se le puede mandar. */
async function ligaPorMandar(chat) {
  try {
    let a = chat.citaDelAviso;
    if (!a?.id && /^52/.test(String(chat.wa_id))) {
      const d = agenda.diezDigitos(chat.wa_id);
      a = (await leerChat(String(chat.wa_id).startsWith("521") ? "52" + d : "521" + d)).citaDelAviso;
    }
    if (!a?.id || Date.now() - Number(a.ts || 0) > 72 * 36e5) return "";
    const cita = await agenda.citaPorId(a.id);
    const cobro = cita && await cobroPendiente(cita);
    if (!cobro?.liga) return "";
    if ((chat.mensajes || []).some((m) => String(m.texto || "").includes(cobro.liga))) return "";
    return `\n\n# Falta mandarle su liga\nHace poco le avisamos de su cita del ${agenda.fechaEnPalabras(cita.fecha)} a las ${agenda.horaEnPalabras(cita.hora)} ` +
      `(${cita.tratamiento}), que no está pagada. Contéstale lo que te dijo y, en ese mismo mensaje, dale su liga TAL CUAL para dejarla fija: ` +
      `${enDinero(cobro.monto, cobro.moneda)} ${cobro.liga}. Si quiere cancelarla o cambiarla, no se la mandes: atiende eso primero.`;
  } catch (e) { console.error("Liga por mandar:", e.message); return ""; }
}

async function listaDePrecios(en) {
  let tipos = [];
  try {
    tipos = await tiposDeCita(Boolean(en));
  } catch (e) {
    console.error("No pude leer los tipos de cita:", e.message);
  }
  if (!tipos.length)
    return `\n\n# Para qué se puede agendar\nNo pude consultar la lista de citas en este momento, así que NO tienes precios. Si te preguntan uno, no lo inventes: avísale a la doctora.`;

  const money = (n, m) => (m === "USD" ? `US$${n}` : `$${n} MXN`);
  const renglones = tipos.map((t) => {
    const nom = en ? t.nombre_en || t.nombre : t.nombre;
    const total = money(t.precio, t.moneda);
    const paga = t.anticipo >= t.precio
      ? `se paga completo (${total}) al apartar`
      : `cuesta ${total} y se aparta con ${money(t.anticipo, t.moneda)}; el resto en el consultorio`;
    return `- ${nom}: ${paga}. Dura ${t.duracion_min} minutos.${t.etiqueta ? ` (${t.etiqueta})` : ""}`;
  });
  const politica = await politicaDeCitas(en).catch(() => "");
  /* Cuanto tiempo se le guarda el horario a quien aparta y todavia no
     paga. Isabella lo tiene que saber: si manda una liga de pago sin
     decir que el lugar no espera para siempre, el paciente se confia,
     paga al otro dia y llega a un horario que ya no es suyo. */
  const minutos = Number(await config_("minutos_apartado", 30)) || 30;
  return `\n\n# Para qué se puede agendar (precios de hoy)\n${renglones.join("\n")}\nEstos son los precios buenos. No los conviertas ni los redondees: dilos como vienen.` +
    `\n\n# El horario se guarda ${minutos} minutos\nCuando alguien aparta y todavía no paga, su horario se le guarda ${minutos} minutos y después vuelve a quedar libre. Dilo siempre que mandes una liga de pago, sin presionar: es para que no paguen al otro día y se encuentren con que ya no está. Si se les pasó, no es regaño: se les vuelve a buscar lugar.` +
    (politica ? `\n\n# Cambios y faltas\n${politica}\nSi preguntan qué pasa si no pueden venir o si les devuelven su dinero, contesta esto tal cual, sin suavizarlo ni endurecerlo.` : "");
}

export async function responder(chat) {
  const messages = historialParaClaude(chat.mensajes);
  const avisos = [];
  const traza = [];

  const quien = chat.paciente ? `Es paciente del consultorio: ${agenda.nombreDe(chat.paciente)}.` : "";
  const contexto =
    `\n\n# Contexto\n` +
    (chat.nombre ? `Nombre de perfil de WhatsApp: ${chat.nombre}. ` : "") +
    `Número: +${chat.wa_id}. ${quien}\n` +
    `Hoy es ${agenda.fechaEnPalabras(agenda.hoyISO())} de ${new Date().getFullYear()}.` +
    deDondeLlego(chat) +
    (await listaDePrecios(chat.paciente?.idioma === "en")) +
    (await ligaPorMandar(chat)) +
    ((await esDeAlta(chat.paciente?.id))
      ? "\n\nYa es paciente dado de alta: su consulta es la de seguimiento (revisión), no la de primera vez."
      : "\n\nNo ha venido antes: su consulta es la de primera vez, no la de seguimiento.");

  /* si la lista de citas vino vacia, Isabella se queda sin precios y
     por su propia regla manda a la doctora: que quede dicho aqui, que
     es justo lo que paso con el "si, quiero agendar una cita" que
     nadie contesto */
  if (/No pude consultar la lista de citas/.test(contexto))
    traza.push({ paso: "sin lista de citas",
                 razon: "agenda_tipos_v2 vino vacía: Isabella se quedó sin precios ni tipos que ofrecer" });

  const texto = await vuelta({
    system: SYSTEM_PROMPT + contexto,
    tools: TOOLS,
    messages,
    ejecuta: (nombre, args) => ejecutar(nombre, args, chat, avisos),
    traza,
  });
  return { texto, avisos, traza };
}
