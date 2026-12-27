/* ═══════════════════════════════════════════════════════════════════
   LA AUTOAGENDA

   La página agendar.html pedía fecha y hora a mano y mandaba una
   solicitud. No sabía nada de la agenda: el paciente podía escoger un
   domingo, o una hora en la que ya hay alguien en el sillón.

   Esto le abre a la página el MISMO cerebro que ya usa Isabella por
   WhatsApp: sugerir, sigueLibre y apartar, que leen las reglas, los
   bloqueos y las citas de la base. Una sola agenda, no dos.

   Acciones (GET con ?accion=, o POST con {accion}):
     tipos     · para qué se puede agendar, cuánto dura y cuánto cuesta
     horarios  · los horarios que de verdad se pueden dar
     quien     · si ese teléfono ya es paciente (decide el anticipo)
     apartar   · aparta la cita y dice si hay que pagar

   Variables en Netlify: SB_URL, SB_KEY y, para las ligas de pago,
   CLIP_API_KEY.
   ═══════════════════════════════════════════════════════════════════ */

import * as agenda from "./lib/agenda.mjs";
import { ligaDeClip } from "./lib/clip.mjs";
import { buscaTipo, esDeAlta } from "./lib/cobro.mjs";
import {
  confirmaAlPaciente,
  correoAlPaciente,
  avisaCitaNueva,
  avisaALaDoctora,
} from "./lib/avisos-cita.mjs";

export const config = { path: "/api/agendar" };

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });

import { tiposDeCita, politicaDeCitas, r2, config_ } from "./lib/tipos.mjs";


/* ── ¿ya es paciente? ─────────────────────────────────────────────
   De esto depende el anticipo: los conocidos no pagan, los de primera
   vez y los que mueven su cita sí. No se adivina: se busca. */
async function quienEs(telefono) {
  const diez = agenda.diezDigitos(telefono);
  if (!diez || diez.length < 10) return { conocido: false };
  try {
    const l = await agenda.sbGet(
      "pacientes_v2",
      `telefono=ilike.*${diez}*&select=id,nombre,apellidos,idioma,ultima_visita&limit=2`
    );
    if (!l.length) return { conocido: false };
    const p = l[0];
    return {
      conocido: true,
      paciente_id: p.id,
      nombre: agenda.nombreDe(p),
      idioma: p.idioma || null,
      ultima_visita: p.ultima_visita || null,
    };
  } catch (e) {
    console.error("No pude revisar si ya es paciente:", e.message);
    return { conocido: false, incierto: true };
  }
}

/* ═══════════════════════════════════════════════════════════════════ */

export default async (req) => {
  if (req.method === "OPTIONS") return new Response("", { status: 204, headers: CORS });
  if (!agenda.hayAgenda())
    return json({ error: "La agenda no está conectada." }, 503);

  const url = new URL(req.url);
  let a = Object.fromEntries(url.searchParams);
  if (req.method === "POST") {
    try {
      a = { ...a, ...(await req.json()) };
    } catch {
      return json({ error: "No entendí lo que mandaste." }, 400);
    }
  }
  const accion = String(a.accion || "").trim();

  try {
    /* ── qué se puede agendar ── */
    if (accion === "tipos") {
      const en = a.en === true || a.en === "true";
      /* La política viaja junto con los precios: la página la enseña
         antes de cobrar, que es cuando legalmente importa. */
      const [tipos, politica] = await Promise.all([tiposDeCita(en), politicaDeCitas(en)]);
      return json({ tipos, politica });
    }

    /* ── cómo va una cita ──────────────────────────────────────
       Para cuando el paciente vuelve de Clip. La página NO le cree a
       la URL: pregunta aquí si el dinero de verdad entró, porque
       "?pago=ok" lo puede teclear cualquiera y decirle "ya quedó
       pagado" a alguien que no pagó es peor que no decirle nada.

       Devuelve lo mínimo para armar la pantalla. Nada del paciente
       —ni teléfono, ni correo, ni el motivo de su visita— porque el
       id de una cita acaba en el historial del navegador y en la
       barra de direcciones. */
    if (accion === "estado") {
      const id = String(a.cita || a.c || "").trim();
      if (!/^[0-9a-f-]{20,}$/i.test(id)) return json({ error: "Cita no válida." }, 400);
      const filas = await agenda
        .sbGet("citas_v2", `id=eq.${id}&select=*`)
        .catch(() => []);
      let c = filas[0];
      if (!c) return json({ error: "No encuentro esa cita." }, 404);

      /* Modo de revision: dice que contesto Clip sobre ese cobro, sin
         sacar ni un dato del paciente ni de las llaves. Existe porque
         desde afuera "no se marco" se ve igual que "Clip dice que no
         entro", y eso no se puede depurar a ciegas. */
      if (a.diag) {
        if (!c.pago_ref) return json({ diag: true, sin_referencia: true });
        const { estadoDeClip } = await import("./lib/clip.mjs");
        const real = await estadoDeClip(c.pago_ref);
        return json({
          diag: true,
          pago_estado_en_base: c.pago_estado || null,
          clip: real
            ? {
                http: real.http ?? null,
                sin_clave: Boolean(real.sinClave),
                estado: real.estado || null,
                pagado: real.pagado,
                monto: real.monto,
                error: real.error ? String(real.error).slice(0, 200) : null,
                campos: real.crudo ? Object.keys(real.crudo).slice(0, 25) : null,
              }
            : null,
        });
      }

      /* ── preguntarle a Clip, no al link de regreso ──────────────
         El paciente vuelve de pagar con un "?pago=ok" en la URL que
         cualquiera podria teclear, y el aviso de Clip puede tardar o
         no llegar. Asi que si la cita sigue debiendo y tiene su
         referencia de cobro, aqui se le pregunta a Clip directamente
         y, si dice que entro, se marca en este momento.

         Esto es lo que hace que el sistema no dependa del aviso: las
         dos puertas llevan al mismo lugar y la primera que llegue
         gana. marcaPagada no duplica nada si la otra ya paso. */
      if (
        Boolean(c.pago_requerido) &&
        String(c.pago_estado || "") !== "pagado" &&
        c.pago_ref
      ) {
        try {
          const { estadoDeClip } = await import("./lib/clip.mjs");
          const real = await estadoDeClip(c.pago_ref);
          if (real?.pagado) {
            const { marcaPagada } = await import("./lib/pagos.mjs");
            await marcaPagada(c, {
              monto: real.monto,
              moneda: real.moneda,
              ref: c.pago_ref,
              de: "regreso",
            });
            const otra = await agenda
              .sbGet("citas_v2", `id=eq.${id}&select=*`)
              .catch(() => []);
            if (otra[0]) c = otra[0];
          }
        } catch (e) {
          /* Si Clip no contesta, no se inventa nada: la pantalla va a
             decir que no se pudo confirmar, que es la verdad. */
          console.error("No pude verificar el pago con Clip:", e.message);
        }
      }
      const en = a.en === true || a.en === "true";
      const tipos = await tiposDeCita(en);
      const t = tipos.find((x) => x.nombre === c.tratamiento || x.nombre_en === c.tratamiento) || null;
      return json({
        cita_id: c.id,
        cuando: `${agenda.fechaEnPalabras(c.fecha)} a las ${agenda.horaEnPalabras(c.hora)}`,
        fecha: c.fecha,
        hora: c.hora,
        /* Si la cita no trae tipo -las de antes no lo guardaban- al
           menos va el nombre del tratamiento que quedo apuntado. Mas
           vale eso que "Por definir" en la pantalla de alguien que
           acaba de pagar. */
        tipo: t ? (en ? t.nombre_en || t.nombre : t.nombre) : (c.tratamiento || null),
        duracion_min: Number(c.duracion_min) || t?.duracion_min || null,
        pagado: String(c.pago_estado || "") === "pagado",
        paga_anticipo: Boolean(c.pago_requerido),
        monto: c.pago_monto ?? null,
        moneda: c.pago_moneda || "MXN",
        /* Si volvió sin pagar, la misma liga sirve para reintentar.
           Dejarlo sin botón lo obliga a volver a agendar y acabaría
           con dos citas. */
        liga_pago: String(c.pago_estado || "") === "pagado" ? null : c.pago_liga || null,
        /* Si vuelve a abrir la pagina, el reloj sigue donde iba. */
        apartada_hasta:
          String(c.pago_estado || "") === "pagado" ? null : c.apartada_hasta || null,
      });
    }

    /* ── si ya es paciente ── */
    if (accion === "quien") return json(await quienEs(a.telefono));

    /* ── el mes, día por día, con unos cuantos horarios de cada uno ── */
    if (accion === "calendario") {
      const tipos = await tiposDeCita(a.en === true || a.en === "true");
      const t = tipos.find((x) => x.clave === String(a.tipo)) || null;
      const dias = await agenda.porDia({
        duracion: Number(a.duracion) || t?.duracion_min || null,
        franja: ["manana", "tarde"].includes(a.franja) ? a.franja : "cualquiera",
        /* Pocos por día a propósito: el paciente escoge de verdad, pero
           no se le enseña la agenda completa ni se le deja armarla a su
           gusto. */
        porDia: Math.min(4, Math.max(1, Number(a.por_dia) || 2)),
        /* Al menos cinco días en pantalla cuando los haya: con dos o
           tres, quien no puede esos días se va sin agendar. */
        maxDias: Math.min(14, Math.max(5, Number(a.max_dias) || 8)),
      });
      return json({ dias, nota: dias.length ? null : "sin_lugar" });
    }

    /* ── los horarios que de verdad hay ── */
    if (accion === "horarios") {
      const tipos = await tiposDeCita(a.en === true || a.en === "true");
      const t = tipos.find((x) => x.clave === String(a.tipo)) || null;
      const opciones = await agenda.sugerir({
        duracion: Number(a.duracion) || t?.duracion_min || null,
        franja: ["manana", "tarde"].includes(a.franja) ? a.franja : "cualquiera",
      });
      return json({
        opciones,
        /* Si no hay nada, no es error: es que no hay lugar en la ventana. */
        nota: opciones.length ? null : "sin_lugar",
      });
    }

    /* ── apartar ── */
    if (accion === "apartar") {
      const nombre = String(a.nombre || "").trim();
      const telefono = String(a.telefono || "").trim();
      if (!nombre || !telefono)
        return json({ error: "Faltan el nombre y el teléfono." }, 400);
      if (!a.fecha || !a.hora)
        return json({ error: "Falta escoger el horario." }, 400);

      const en = a.en === true || a.en === "true";
      const tipos = await tiposDeCita(en);
      const yo = await quienEs(telefono);
      /* primera vez o seguimiento lo decide su expediente, no el boton */
      const t = (await buscaTipo({
        id: a.tipo || tipos[0]?.clave, en,
        deAlta: yo.incierto ? null : await esDeAlta(yo.paciente_id),
      })) || tipos[0] || null;
      const duracion = t?.duracion_min || Number(a.duracion) || 60;

      /* ── el expediente ────────────────────────────────────
         Quien mete su propia cita desde la pagina no tenia expediente:
         la cita se guardaba con paciente_id vacio y, cuando entraba el
         pago, el renglon de pagos_v2 heredaba ese vacio. El dinero no
         aparecia en el expediente de nadie y ella lo tenia que juntar
         a mano.

         Asi que se le abre aqui, con lo que el mismo escribio. Si ya
         tenia, se usa el suyo: no se abre un segundo expediente al
         mismo telefono. */
      let pacienteId = yo.paciente_id || null;
      /* "incierto" es que la busqueda trono, no que no exista. Abrir
         expediente a ciegas ahi duplicaria el de un paciente que si
         tiene, y un expediente repetido parte su historia en dos. */
      if (!pacienteId && yo.incierto) {
        console.error(
          "No supe si ya tenia expediente, asi que no le abri uno nuevo:",
          telefono
        );
      } else if (!pacienteId) {
        /* La pagina pide el nombre en un solo campo. Primera palabra
           nombre, el resto apellidos: cualquier cosa mas lista que eso
           es adivinar, y ella lo corrige en el portal en un segundo. */
        const partes = nombre.split(/\s+/).filter(Boolean);
        try {
          const nuevo = await agenda.sbPost("pacientes_v2", {
            nombre: partes[0] || nombre,
            apellidos: partes.length > 1 ? partes.slice(1).join(" ") : null,
            telefono,
            correo: a.email ? String(a.email).slice(0, 120) : null,
            /* El idioma sale de en que idioma estaba la pagina cuando
               la lleno: es el unico dato de idioma que hay de el. */
            idioma: en ? "en" : "es",
            /* "origen" y no "creado_por": es el campo que el portal ya
               escribe en pacientes_v2 cuando abre un expediente desde
               una solicitud. Una columna que no existe tumba el alta
               entera, y preferimos copiar lo que se sabe que funciona
               antes que estrenar un nombre. */
            origen: "pagina",
          });
          pacienteId = nuevo?.id || null;
        } catch (e) {
          /* Una cita sin expediente se arregla despues; una cita que
             no se aparto, no: el horario se le va a alguien mas. Por
             eso esto no la tumba, nada mas se queja en el log. */
          console.error("No pude abrirle expediente al paciente:", e.message);
        }
      }

      let r;
      try {
        r = await agenda.apartar({
          fecha: a.fecha,
          hora: a.hora,
          duracion,
          nombre,
          telefono,
          pacienteId,
          tratamiento: t?.nombre || a.motivo || "Por definir",
          tipoId: t?.clave || null,
          en,
          motivo: a.motivo || "",
          conocido: yo.conocido,
        });
      } catch (e) {
        if (e.ocupado)
          return json(
            { error: "ocupado", mensaje: "Ese horario se acaba de ocupar. Escoge otro." },
            409
          );
        throw e;
      }

      const cita = Array.isArray(r.cita) ? r.cita[0] : r.cita;
      const anticipo = r.pagaAnticipo ? r2(t?.anticipo) : 0;

      /* Lo que la doctora pidió: motivo, si le duele y cuánto lleva sin
         ir al dentista. Si no lo contestaron, no pasa nada. */
      const extra = {};
      if (a.motivo) extra.notas = String(a.motivo).slice(0, 400);
      /* el correo vive en el expediente: citas_v2 no tiene esa columna, y
         mandarlo aqui tiraba el guardado completo del cobro */
      if (a.email && yo.paciente_id)
        await agenda.sbPatch("pacientes_v2", `id=eq.${yo.paciente_id}&correo=is.null`, { correo: String(a.email).slice(0, 120) })
          .catch((e) => console.error("No pude guardar el correo:", e.message));
      /* La aseguranza solo la pregunta la página en inglés: son los que
         cruzan de San Diego con PPO. Se pega a las notas en vez de
         inventar una columna, para que ella la vea al abrir la cita y
         pueda checar cobertura ANTES de que el paciente se traslade. */
      if (a.seguro) {
        const segText = `Aseguranza: ${String(a.seguro).slice(0, 80)}`;
        extra.notas = extra.notas ? `${extra.notas}\n${segText}` : segText;
      }

      /* primero la liga fija que ella hizo a mano; la API solo si no hay.
         La de la API es mejor cuando existe: trae la cita adentro, así
         que cuando Clip avise del pago se sabe de quién fue. */
      let liga = r.pagaAnticipo && anticipo > 0 ? t?.liga || null : null;
      let pagoRef = null;
      if (r.pagaAnticipo && anticipo > 0 && !liga) {
        const hecha = await ligaDeClip({
          monto: anticipo,
          moneda: t?.moneda || "MXN",
          concepto: `${t?.nombre || "Cita"} · ${nombre}`.slice(0, 250),
          citaId: cita?.id,
        });
        liga = hecha?.url || null;
        pagoRef = hecha?.id || null;
      }

      /* La cita se aparta con su anticipo apuntado. Si hubo liga, se
         guarda; si no, queda pendiente y la doctora la manda. */
      let apartadaHasta = null;
      let minutosApartado = 0;

      if (cita?.id) {
        const d = { ...extra };
        if (r.pagaAnticipo) {
          d.pago_requerido = true;
          d.pago_monto = anticipo;
          d.pago_moneda = t?.moneda || "MXN";
          d.pago_estado = liga ? "pendiente" : "por_enviar";
          if (liga) d.pago_liga = liga;
          if (pagoRef) d.pago_ref = pagoRef;
          /* El lugar se le guarda un rato mientras paga. Pasado ese
             rato, seguimiento.mjs lo suelta y el horario vuelve a
             estar libre. Sin esta hora, la cita se queda ocupando el
             horario para siempre aunque nunca paguen. */
          minutosApartado = Number(await config_("minutos_apartado", 30)) || 30;
          apartadaHasta = new Date(Date.now() + minutosApartado * 60000).toISOString();
          d.apartada_hasta = apartadaHasta;
          d.estado = "apartada";
        }

        const guarda = (campos) =>
          agenda
            .sbPatch("citas_v2", `id=eq.${cita.id}`, campos)
            .then(() => null)
            .catch((e) => e);

        /* Aqui se guarda cuanto debe el paciente, su liga y hasta
           cuando se le aparta el lugar. Si esto falla y nadie se
           entera, la cita se ve como si no debiera nada: ya paso una
           vez por una columna que no existia y el error se quedo en el
           log, callado.

           Por eso se intenta en tres pasos, de lo completo a lo
           indispensable, y si algo se queda fuera ella se entera en el
           momento y sabe exactamente que le falta a esa cita. */
        if (Object.keys(d).length) {
          let fallo = await guarda(d);

          /* El estado "apartada" es lo mas probable de que la base no
             acepte, y lo menos importante de todo esto. */
          if (fallo && d.estado) {
            const { estado, ...sinEstado } = d;
            if (!(await guarda(sinEstado))) fallo = null;
          }

          if (fallo) {
            console.error("No pude completar la cita:", fallo.message);

            /* Ultimo recurso: que al menos quede apuntado el cobro.
               Sin esto la cita se veria gratis. */
            const minimo = {};
            for (const k of ["pago_requerido", "pago_monto", "pago_estado", "pago_liga", "pago_ref"])
              if (d[k] !== undefined) minimo[k] = d[k];
            const ultimo = Object.keys(minimo).length ? await guarda(minimo) : fallo;

            /* No se guardo la hora del apartado, asi que la pagina no
               debe prometerle al paciente un reloj que no existe. */
            apartadaHasta = null;
            minutosApartado = 0;

            const quien =
              `${nombre} \u00b7 ${agenda.fechaEnPalabras(a.fecha)} a las ${agenda.horaEnPalabras(a.hora)}`;

            await avisaALaDoctora(
              ultimo
                ? `No pude guardar el cobro de una cita\n\n` +
                    `${quien}\n` +
                    `Cobro: $${anticipo} ${t?.moneda || "MXN"}\n\n` +
                    `La base no lo acept\u00f3: ${String(ultimo.message).slice(0, 200)}\n\n` +
                    `Esa cita qued\u00f3 sin su cobro apuntado. C\u00f3brale a mano.`
                : `Una cita se apart\u00f3 pero no se libera sola\n\n` +
                    `${quien}\n` +
                    `Cobro: $${anticipo} ${t?.moneda || "MXN"} \u00b7 pendiente\n\n` +
                    `La cita y su cobro quedaron bien. Lo que no se guard\u00f3 es la hora ` +
                    `en que se suelta el lugar si no paga, as\u00ed que ese horario se queda ` +
                    `ocupado hasta que t\u00fa lo muevas.`
            ).catch(() => {});
          }
        }
      }

      /* ── avisar que entró ────────────────────────────────────
         A la doctora siempre: es una cita que apareció en su agenda
         sin que ella la pusiera, y necesita enterarse en el momento.

         Al paciente, solo si NO hay nada que pagar; si falta pagar,
         la confirmación sale cuando Clip avise del pago, para no
         decirle "ya quedó" a alguien que todavía no paga. */
      const paraAvisar = {
        nombre, telefono: a.telefono, fecha: a.fecha, hora: a.hora,
        tratamiento: t?.nombre || null, email: a.email || null,
      };
      let via = null;
      if (!(r.pagaAnticipo && anticipo > 0)) {
        via = await confirmaAlPaciente(paraAvisar).catch(() => "no_se_pudo");
        await correoAlPaciente(paraAvisar).catch(() => {});
      }
      await avisaCitaNueva(paraAvisar, {
        pagado: false, monto: anticipo, moneda: t?.moneda || "MXN", via,
      }).catch(() => {});

      return json({
        hecho: true,
        cita_id: cita?.id || null,
        cuando: `${agenda.fechaEnPalabras(a.fecha)} a las ${agenda.horaEnPalabras(a.hora)}`,
        fecha: a.fecha,
        hora: a.hora,
        conocido: yo.conocido,
        paga_anticipo: Boolean(r.pagaAnticipo && anticipo > 0),
        anticipo,
        /* El total va junto con lo que se cobra, para que la pantalla
           pueda decir "se aparta con $300 de $599" cuando es una parte,
           en vez de enseñar un número suelto que el paciente puede
           confundir con el costo completo de la cita. */
        precio: t?.precio ?? null,
        moneda: t?.moneda || "MXN",
        liga_pago: liga,
        /* Hasta cuando se le guarda el horario, para que la pagina se
           lo diga al paciente con el reloj corriendo en vez de dejarlo
           creer que su lugar lo espera para siempre. Va vacio cuando
           no hay nada que pagar o cuando no se pudo guardar. */
        apartada_hasta: apartadaHasta,
        minutos_apartado: minutosApartado || null,
        /* true cuando hay que pagar pero todavía no hay liga: la
           doctora la manda por WhatsApp */
        liga_pendiente: Boolean(r.pagaAnticipo && anticipo > 0 && !liga),
        aprobar: r.aprobar,
      });
    }

    return json({ error: "No sé qué me estás pidiendo." }, 400);
  } catch (e) {
    console.error("Autoagenda falló:", e);
    return json({ error: "No se pudo. Inténtalo otra vez en un momento." }, 500);
  }
};
