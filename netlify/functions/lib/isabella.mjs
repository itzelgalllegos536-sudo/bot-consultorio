import { SYSTEM_PROMPT } from "./conocimiento.mjs";
import { tiposDeCita, politicaDeCitas, config_, minutosQueAparta } from "./tipos.mjs";
import * as agenda from "./agenda.mjs";
import { TOOLS_DOCTORA, ejecutaDoctora, promptDoctora } from "./doctora.mjs";
import { listarChats, leerChat } from "./comun.mjs";
import { horariosPara, anotaOfrecidos, hoyNoSePuede, horarioEnPalabras } from "./horarios.mjs";
import { pule } from "./estilo.mjs";
import { piensa, criterios } from "./cerebro.mjs";
import { anotaEspera, quienLoQuiere } from "./listas.mjs";
import { contexto as borradoresPendientes } from "./borrador.mjs";
import { bloqueGrupos, citaDeGrupo, grupos, correPrecios, TOOL_PRECIOS } from "./grupos.mjs";
import { buscaTipo, cobroPendiente, enDinero, esDeAlta } from "./cobro.mjs";


const TOOLS = [
  {
    name: "registrar_aviso",
    description:
      "Registra algo que la doctora debe ver en su bandeja: datos de seguro, urgencia, la persona pide hablar con la doctora, queja, o una duda que no puedes resolver. Para citas usa las herramientas de agenda. " +
      "Cuando registres algo que necesita respuesta de la doctora, en 'pregunta' va LA PREGUNTA que ella tiene que contestarte, redactada para que la pueda resolver de un renglón: 'Rubi quiere agendar limpieza, ¿a qué hora la meto y cuánto le cobro?'. No un reporte de lo que pasó: una pregunta. Lo que ella conteste se lo mandas tú a la paciente, así que pregunta lo que de verdad te hace falta para poder contestarle. "
      + "Usa el tipo 'no_se' cuando NO estés segura de algo: le llega un WhatsApp a la doctora y, mientras contesta, tú sigues atendiendo lo demás. Vale más que la doctora conteste tarde a que tú inventes un dato. PERO AUN ASÍ LE CONTESTAS A LA PERSONA: una línea corta diciéndole que lo estás confirmando y que en un momento le contestas. Nunca la dejes sin respuesta: desde su lado, el silencio se siente igual que si la hubieran ignorado. Lo que no haces es inventar el dato. " +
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
        hora: { type: "string", description: "Sólo con 'hoy_mismo': la hora que pidió, en 24 horas (medianoche es 00:00, 5:30 pm es 17:30)." },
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
      "Le ofrece horarios libres al paciente. LOS HORARIOS LE SALEN SOLOS, COMO BOTONES, DEBAJO DE TU MENSAJE: tú NO los escribes. Úsala en cuanto diga qué quiere (una limpieza, una consulta, agendar), cuando pida otro día u hora, o cuando pida más opciones.",
    input_schema: {
      type: "object",
      properties: {
        tipo: { type: "string", description: "Cuál de las tres citas de la lista es, con su nombre TAL CUAL. Si no sabes cuál, la de consulta que le toca." },
        franja: { type: "string", enum: ["cualquiera", "manana", "tarde"], description: "Sólo si pidió mañana o tarde." },
        fecha: { type: "string", description: "Sólo si pidió un día en particular: 2026-12-28. Sácala del calendario del Contexto." },
        hora: { type: "string", description: "Sólo si además pidió una hora: 17:00, en 24 horas." },
        mas_opciones: { type: "boolean", description: "true si pide más horarios o ninguno le gustó." },
        en_ingles: { type: "boolean", description: "true si la plática va en inglés." },
      },
      required: ["tipo"],
    },
  },
  {
    name: "avisarle_si_se_abre",
    description:
      "Lo anota en la lista de espera: quien quiere venir antes si se desocupa un lugar, o a quien no le quedó ningún horario. Úsala cuando lo pida o cuando te diga que sí quiere que le avisen. No le prometas que se va a abrir uno.",
    input_schema: {
      type: "object",
      properties: {
        para: { type: "string", description: "Para qué es la cita" },
        dias: { type: "array", items: { type: "integer" }, description: "Días que puede: 1 lunes … 6 sábado. Vacío si cualquiera." },
        turno: { type: "string", enum: ["cualquiera", "manana", "tarde"] },
        nombre: { type: "string", description: "Su nombre, si ya te lo dio" },
      },
      required: ["para"],
    },
  },
  {
    name: "apartar_cita",
    description:
      "Agenda uno de los horarios que ya se le ofrecieron. Queda como solicitud y después se confirma. Úsala solo cuando la persona haya escogido un horario y te haya dado su nombre completo.",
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

/* ¿Ya se le dijo que se paga por adelantado? La doctora lo pidio: nunca
   soltarle la liga a alguien que no sabia que habia que pagar. */
const yaSabeDelPago = (chat) => (chat.mensajes || []).slice(-14).some((m) =>
  m.de !== "paciente" && /por adelantad|anticipad|in advance|up ?front|prepaid/i.test(String(m.texto || "")));

async function ejecutar(nombre, args, chat, avisos, salida = {}) {
  if (nombre === "registrar_aviso") {
    if (args.tipo === "hoy_mismo" && (await hoyNoSePuede(args.hora).catch(() => false)))
      return `NO lo registré: hoy a esa hora no se atiende, y eso no hay que confirmarlo con nadie. Díselo directo y con amabilidad: ` +
        `"A esa hora no tenemos servicio. Nuestro horario es ${await horarioEnPalabras()}." En este mismo turno usa horarios_disponibles para ofrecerle otros. ` +
        `No digas que lo vas a confirmar.`;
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
        detalle: `CANCELÓ su cita del ${agenda.fechaEnPalabras(cita.fecha)} a las ${agenda.horaEnPalabras(cita.hora)}. Motivo: ${args.motivo || "no lo dijo"}.` + (await quienLoQuiere(cita)),
      });
      return "Cancelada. Pregúntale si quiere que le busques otro día.";
    }

    if (nombre === "avisarle_si_se_abre") {
      const [cita] = await agenda.citasDe(chat.wa_id, paciente);
      await anotaEspera({ paciente_id: paciente?.id || null, nombre: (paciente && agenda.nombreDe(paciente)) || args.nombre || chat.nombre || "+" + chat.wa_id,
        telefono: chat.wa_id, tratamiento: args.para, dias: args.dias, turno: args.turno, antes_de: cita?.fecha || null, cita_id: cita?.id || null });
      avisos.push({ tipo: "cita", detalle: `Quiere que le avises si se abre un lugar para ${args.para}. Ya está en la lista de espera.` });
      return "Anotado. Dile que si se desocupa un lugar le avisamos por aquí. No le prometas que va a pasar.";
    }

    /* de que tipo de paciente es: se queda anotado en la platica, para
       que no cambie de costo a la mitad */
    if (nombre === "precios_del_tipo") return correPrecios(chat, args.grupo);
    if ((nombre === "horarios_disponibles" || nombre === "apartar_cita") && args.grupo && !chat.grupo) await correPrecios(chat, args.grupo);
    const delGrupo = (nombre === "horarios_disponibles" || nombre === "apartar_cita") && chat.grupo
      ? await citaDeGrupo(chat.grupo, `${args.tipo || ""} ${args.motivo || ""}`, paciente?.idioma === "en" || Boolean(args.en_ingles)) : null;

    if (nombre === "horarios_disponibles") {
      const h = await horariosPara({
        chat, tipo: args.tipo || "primera vez", duracion: delGrupo?.duracion_min || null, franja: args.franja || "cualquiera",
        fecha: args.fecha || null, hora: args.hora ? String(args.hora).slice(0, 5) : null,
        mas: Boolean(args.mas_opciones), en: Boolean(args.en_ingles),
      });
      if (h.exacta) {
        salida.opciones = [];
        return JSON.stringify({ disponible: true, fecha: h.exacta.fecha, hora: h.exacta.hora, cuando: h.exacta.cuando,
          nota: "Ese horario SÍ está libre. Dile que sí contamos con ese horario, repíteselo y sigue con el paso 2 (costo, pago por adelantado y su nombre)." });
      }
      if (h.consulta || !h.opciones.length)
        return "Ese horario no lo puedes confirmar tú. NO digas que está ocupado ni ofrezcas otro. Registra un aviso 'no_se' con la pregunta para la doctora " +
          `(quién es, qué cita quiere y qué día y hora pide${h.consulta && args.mas_opciones ? ", y que ya se le ofrecieron varias opciones" : ""}) y contéstale: "Permíteme revisarlo, en un momento te confirmo."`;
      salida.opciones = h.opciones;
      salida.duracion = h.duracion;
      salida.en = Boolean(args.en_ingles);
      return JSON.stringify({
        opciones: h.opciones.map(({ fecha, hora, cuando }) => ({ fecha, hora, cuando })),
        nota:
          (h.fuera ? "A esa hora no se atiende: díselo con amabilidad y en media frase. " : "") +
          (h.sinDia ? "Para ese día no hay espacio: díselo en media frase, sin explicar por qué. Éstas son de otros días. " : "") +
          "Van como BOTONES debajo de tu mensaje. NO escribas ninguna hora ni fecha. Escribe UNA línea: " +
          "'¡Con gusto! Estos son los horarios disponibles. ¿Cuál prefieres?'. No digas todavía costo ni forma de pago, salvo que lo haya preguntado. " +
          "Nunca digas que hay muchos espacios, ni que el día está libre.",
      });
    }

    if (nombre === "apartar_cita") {
      if (!yaSabeDelPago(chat))
        return "TODAVÍA NO la agendé: no le has dicho que se paga por adelantado. Primero el paso 2, en un solo mensaje: repítele su horario, " +
          "dile el costo y que se paga por adelantado para confirmar su cita, y pídele su nombre completo (si ya te lo dio, pregúntale si continúan). Nada de liga todavía.";
      /* Cual de las tres es, y con ella su costo. Entre primera vez y
         seguimiento no decide el modelo: decide si ya es paciente. */
      const en = paciente?.idioma === "en";
      const deAlta = await esDeAlta(paciente?.id);
      const tipo = delGrupo || (await buscaTipo({ nombre: args.tipo, deAlta, en })) ||
        (await buscaTipo({ nombre: args.motivo, deAlta, en })) ||
        (deAlta ? null : await buscaTipo({ nombre: "primera vez", deAlta: false, en }));
      if (!tipo)
        return "NO la aparté: ya es paciente y lo que pide no es seguimiento ni limpieza. " +
          "Dile que en un momento le confirmas su cita, y registra un aviso preguntándole a la doctora qué cita le pone y cuánto se le cobra.";

      const { cita, pagaAnticipo, anticipo, moneda, liga, reservaMin } = await agenda.apartar({
        tipoId: tipo.clave,
        en,
        origen: "whatsapp",
        fecha: args.fecha,
        hora: args.hora,
        /* Sin duracion se pasa null a proposito: apartar() le pone los
           120 de la doctora. Aqui iba 60 fijo, o sea que una cita que
           el paciente pidio por WhatsApp se apartaba a la mitad de lo
           que de verdad dura y la siguiente quedaba encimada. */
        duracion: minutosQueAparta(tipo) || Number(args.duracion_min) || null,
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
      /* su expediente nuevo queda del tipo que le toca, para que su plan
         salga con esos precios en el portal */
      if (delGrupo && !paciente && cita?.paciente_id) {
        const g = (await grupos()).find((x) => String(x.id) === String(chat.grupo));
        if (Number(g?.tipo_paciente) === 3) await agenda.sbPatch("pacientes_v2", `id=eq.${cita.paciente_id}`, { tipo_paciente: 3 }).catch((e) => console.error("Tipo de paciente:", e.message));
      }
      const dinero = anticipo
        ? `$${Number(anticipo).toLocaleString("es-MX")} ${moneda || "MXN"}` : null;
      /* pedia hoy y ya escogio otro dia: esa pregunta ya no va */
      if (chat.esperando?.tipo === "hoy_mismo") chat.esperando = null;
      salida.opciones = [];
      const suNombre = String(args.nombre || "").trim().split(/\s+/)[0];
      return JSON.stringify({
        agendada: true,
        cuando: `${agenda.fechaEnPalabras(cita.fecha)} a las ${agenda.horaEnPalabras(cita.hora)}`,
        costo: dinero,
        liga_de_pago: liga || null,
        nota: liga
          ? `Escríbele sólo esto, en su idioma: "Gracias, ${suNombre}. Aquí puedes realizar tu pago de ${dinero}: ${liga}" y en otro renglón ` +
            `"Tu horario queda reservado ${reservaMin} minutos mientras realizas tu pago." La liga TAL CUAL. Nada más: ni seguro, ni otra pregunta.`
          : `La liga no salió. Dile: "Gracias, ${suNombre}. En un momento te enviamos por aquí la liga para tu pago." No inventes una liga.`,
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

/* Lo que de verdad falta contestar. Isabella recibe la platica entera, y
   sin esto se regresaba a temas cerrados: volvio a hablar de una hora a
   la que ya se le habia dicho que no, cuando ya iban en otros horarios. */
export function loUltimo(mensajes) {
  const faltan = [];
  for (const m of [...(mensajes || [])].reverse()) {
    if (m.de === "paciente") { faltan.unshift(String(m.texto || "").trim().slice(0, 300)); continue; }
    if (m.de === "doctora" || !(m.inventado || m.pauso)) break;
  }
  const l = faltan.filter(Boolean);
  if (!l.length) return "";
  return `CONTESTA ESTO: ${l.slice(-4).map((x) => `"${x}"`).join(", ")}.` +
    (l.length > 1 ? ` Lo escribió en ese orden. Si a la mitad cambió de idea, vale sólo lo último: lo anterior ya no lo contestes.` : "") +
    ` Lo de antes es para que entiendas de qué hablan; ya está cerrado. No vuelvas a un horario al que ya se le dijo que no, ni a nada que ya se contestó, salvo que lo pregunte otra vez.\n`;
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
async function vuelta({ system, tools, messages, ejecuta, traza }) {
  const estado = {};
  for (let i = 0; i < 12; i++) {
    /* las instrucciones van marcadas para cache: son identicas en cada
       vuelta y asi las siguientes se leen a una fraccion del precio */
    const data = await piensa({ system, tools, messages, estado });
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
      resultados.push({ type: "tool_result", tool_use_id: t.id, content: typeof salida === "string" ? salida : JSON.stringify(salida ?? "") });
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
    .filter((c) => c?.esperando?.pregunta)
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
      `Te pregunté: ${c.esperando.pregunta}` +
      ((u) => u.length ? ` Después escribió: ${u.map((x) => `"${x}"`).join(", ")} — contéstale también eso.` : "")(
        (c.mensajes || []).filter((m) => m.de === "paciente" && Number(m.ts) > Number(c.esperando.desde || 0)).slice(-4).map((m) => String(m.texto || "").slice(0, 120)))
    ).join("\n") +
    `\n\nSi su mensaje contesta alguna de éstas, aunque sea de pasada y sin decir a quién: ` +
    `usa contestar_al_que_espera con el número de esa paciente. Tú le redactas el mensaje como le hablas ` +
    `a las pacientes —corto y cálido, no le reenvíes las palabras de la doctora tal cual, y no le cuentes ` +
    `que se le preguntó a nadie—. El sistema se lo enseña a ella antes de mandarlo.` +
    `\n\nSi su mensaje NO contesta ninguna de éstas, no las menciones: esto es para que entiendas de quién habla, no para recordárselo.`;
}

/* Las que sólo consultan, y las que sólo dejan un borrador: si entra otro
   mensaje suyo mientras tanto, esa respuesta se tira y se contesta junto. */
const SOLO_LEE = /^(ver_criterios|por_agendar|quien_viene|opciones_de_cita|buscar_paciente|quien_debe|corte_del_dia|aseguranza|claims|a_quien_le_escribo|plantillas|familia_de|catalogo|gastos_del_mes|ortodoncia|en_conjunto|leer_conversacion|contestar_al_que_espera|mandar_al_paciente)$/;

export async function responderDoctora(chat, quien, enviar) {
  const messages = historialParaClaude(chat.mensajes);
  let movio = false;
  let reglas = null, tipos = [];
  try { ({ reglas, tipos } = await agenda.cargar()); } catch { /* sin reglas se sigue */ }
  const texto = await vuelta({
    system: promptDoctora(quien, reglas, tipos) + (await criterios("interno")) + (await quienEspera()) + borradoresPendientes(chat),
    tools: TOOLS_DOCTORA,
    messages,
    ejecuta: (nombre, args) => {
      if (!SOLO_LEE.test(nombre)) movio = true;
      return ejecutaDoctora(nombre, args, quien, { chat, enviar: enviar || (async () => false) });
    },
  });
  return { texto: /^\s*-?\s*$/.test(texto || "") ? "" : texto, movio, avisos: [] };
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
      `(${cita.tratamiento}), que no está pagada. Contéstale lo que te dijo y, en ese mismo mensaje, dale su liga TAL CUAL para confirmar su cita: ` +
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
      ? `${total}, se paga completo por adelantado al agendar`
      : `cuesta ${total}; se agenda pagando ${money(t.anticipo, t.moneda)} por adelantado y el resto en el consultorio`;
    return `- ${nom}: ${paga}. Dura ${t.duracion_min} minutos.${t.etiqueta ? ` (${t.etiqueta})` : ""}`;
  });
  const politica = await politicaDeCitas(en).catch(() => "");
  /* Cuanto tiempo se le guarda el horario a quien aparta y todavia no
     paga. Isabella lo tiene que saber: si manda una liga de pago sin
     decir que el lugar no espera para siempre, el paciente se confia,
     paga al otro dia y llega a un horario que ya no es suyo. */
  const minutos = Number(await config_("minutos_apartado", 30)) || 30;
  return `\n\n# Para qué se puede agendar (precios de hoy)\n${renglones.join("\n")}\nEstos son los precios buenos. No los conviertas ni los redondees: dilos como vienen.` +
    `\n\n# El horario queda reservado ${minutos} minutos\nMientras el paciente realiza su pago. Pasado ese tiempo se libera. Se dice sólo al mandar la liga.` +
    (politica ? `\n\n# Cambios y faltas\n${politica}\nSi preguntan qué pasa si no pueden venir o si les devuelven su dinero, contesta esto tal cual, sin suavizarlo ni endurecerlo.` : "");
}

function momento() {
  const m = agenda.minutosDeAhora() % 1440, h = agenda.hhmmDeAhora();
  const saludo = m < 720 ? "buenos días" : m < 1140 ? "buenas tardes" : "buenas noches";
  return `Son las ${agenda.horaEnPalabras(h)}: el saludo que toca es "${saludo}".`;
}

/* Los horarios van en los botones. Si de todos modos escribio horas, se
   quitan esas frases: dos listas en un mensaje es justo lo que confunde. */
/* ── SOLO SALUDA ──
   La doctora no quiere que se presente. El texto de como habla ya lo
   dice; esto lo asegura aunque el modelo se confunda con platicas
   viejas donde si lo hacia. Si le preguntan quien es, contesta. */
const PREGUNTA_QUIEN = /qui[eé]n (eres|es|habla|contesta|me)|c[oó]mo te llamas|tu nombre|con qui[eé]n|eres (una? )?(bot|robot|persona|humana?|m[aá]quina|ia|real)|inteligencia artificial|who('s| is| are)|your name|are you (a |an )?(bot|robot|human|real|person|ai)/i;
export function sinPresentarse(texto, chat) {
  if (!texto) return texto;
  const suyos = [];
  for (const m of [...(chat?.mensajes || [])].reverse()) { if (m.de !== "paciente") break; suyos.push(String(m.texto || "")); }
  if (suyos.some((x) => PREGUNTA_QUIEN.test(x))) return texto;
  const quien = "(?:te (?:saluda|escribe|atiende)|(?:yo )?soy|habla|mi nombre es|i'm|i am|this is|my name is) isabella\\b(?:\\b(?:Dra?|Dras|Mrs?|Ms)\\.|[^.!?\\n])*[.!?]?\\s*";
  const sin = String(texto)
    .replace(new RegExp(`(^|[.!?¡]\\s*|\\n)${quien}`, "gi"), "$1")
    .replace(new RegExp(`,\\s*${quien}`, "gi"), ". ")
    .replace(/[ \t]{2,}/g, " ").trim();
  return /[a-záéíóúñ]{3}/i.test(sin) ? sin : texto;
}

async function sinHoras(texto, opciones, en) {
  if (!opciones?.length) return texto;
  const { reglas: r } = await agenda.cargar();
  const deAtencion = [r.hora_ini, r.hora_fin, r.sabado_hora_ini, r.sabado_hora_fin].map(agenda.horaEnPalabras);
  const cierre = en ? "These are our available times. Which one do you prefer?" : "Estos son los horarios disponibles. ¿Cuál prefieres?";
  const horas = (f) => (f.match(/\d{1,2}:\d{2}\s*[ap]\.?\s?m/gi) || []).map((x) => x.replace(/[.\s]/g, "").toLowerCase());
  const buenas = deAtencion.map((x) => x.replace(/\s/g, "").toLowerCase());
  const frases = String(texto || "").split(/(?<=[.!?])\s+/);
  const quedan = frases.filter((f) => horas(f).every((h) => buenas.includes(h)));
  if (quedan.length === frases.length && texto) return texto;
  const dicho = quedan.filter((f) => !/\?$/.test(f)).join(" ").trim();
  return dicho ? `${dicho} ${cierre}` : cierre;
}

/* si ayer le hicieron algo y le preguntamos como sigue, que lo sepa */
async function delCuidado(chat) {
  const c = chat.cuidado;
  if (!c?.que || Date.now() - Number(c.ts || 0) > 6 * 864e5) return "";
  return `\n\n# Viene de un tratamiento\nEl ${agenda.fechaEnPalabras(c.fecha)} se le hizo: ${c.que}. Le preguntamos cómo sigue. Si te cuenta que va bien, alégrate con él en una línea y ya. ` +
    `Si dice que tiene dolor fuerte, sangrado que no para, hinchazón, fiebre, pus, adormecimiento, o que no puede abrir la boca o tragar: registra un aviso 'urgente' con lo que dijo, y dile que ya se lo estás pasando a la doctora y que, si le cuesta respirar o tragar o el sangrado no para, vaya a urgencias de una vez. ` +
    `Tú no recetas, no cambias medicinas ni le dices que es normal.`;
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
    ` ${momento()}\n` +
    `Horario de atención: ${await horarioEnPalabras().catch(() => "")}.\n` +
    `Calendario: ${Array.from({ length: 14 }, (_, k) => agenda.sumaDias(agenda.hoyISO(), k)).map((f) => `${agenda.fechaEnPalabras(f)} = ${f}`).join("; ")}.\n` +
    (chat.elegido && Date.now() - Number(chat.elegido.ts || 0) < 60 * 60000
      ? `ACABA DE ESCOGER con el botón: ${agenda.fechaEnPalabras(chat.elegido.fecha)} a las ${agenda.horaEnPalabras(chat.elegido.hora)} (fecha ${chat.elegido.fecha}, hora ${chat.elegido.hora}). Sigue el paso 2 si aún no lo haces.\n` : "") +
    (chat.esperando?.pregunta && Date.now() - Number(chat.esperando.desde || 0) < 24 * 60 * 60000
      ? `PENDIENTE: ya le preguntaste a la doctora "${chat.esperando.pregunta}" y todavía no contesta. No lo vuelvas a registrar. Si la persona insiste en ESO, dile que en un momento se lo confirmas. ` +
        `Todo lo demás lo atiendes normal; si quiere agendar, agéndala.\n` : "") +
    loUltimo(chat.mensajes) +
    deDondeLlego(chat) +
    (await listaDePrecios(chat.paciente?.idioma === "en")) +
    (await bloqueGrupos(chat, chat.paciente?.idioma === "en")) +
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

  const salida = {};
  const hayGrupos = (await grupos()).map((g) => String(g.id));
  let texto = await vuelta({
    system: SYSTEM_PROMPT + (await criterios("pacientes")) + contexto + (await delCuidado(chat)),
    tools: !hayGrupos.length ? TOOLS : [...TOOLS, TOOL_PRECIOS(hayGrupos)].map((t) => !["horarios_disponibles", "apartar_cita"].includes(t.name) ? t
      : { ...t, input_schema: { ...t.input_schema, properties: { ...t.input_schema.properties, grupo: { type: "string", enum: hayGrupos, description: "Sólo si es de uno de los tipos de paciente con costos distintos: su id." } } } }),
    messages,
    ejecuta: (nombre, args) => ejecutar(nombre, args, chat, avisos, salida),
    traza,
  });
  const opciones = salida.opciones || [];
  /* se quedo sin nada que decir: al paciente no se le deja callado */
  if (!texto && !avisos.length) avisos.push({ tipo: "no_se", detalle: "Isabella no supo qué contestarle.",
    pregunta: `¿Qué le contesto a ${chat.nombre || "+" + chat.wa_id}?` });
  texto = sinPresentarse(await pule(await sinHoras(texto, opciones, salida.en)), chat);
  anotaOfrecidos(chat, opciones, salida.duracion, { en: salida.en });
  return { texto, avisos, traza, opciones, en: salida.en };
}
