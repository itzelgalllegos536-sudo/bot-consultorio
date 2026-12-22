/* La liga de pago de Clip.
   Vivía dentro del endpoint de la página, así que Isabella no podía
   usarla. Aquí la comparten las dos: la autoagenda y la doctora
   cuando acepta a alguien el mismo día. */

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/* ── la liga de pago ──────────────────────────────────────────────
   Según la documentación de Clip (API de Checkout Redireccionado v2):
     POST https://api.payclip.com/v2/checkout
     Authorization: Basic <token>      ← Basic, no Bearer
     amount, currency, purchase_description
     redirection_url { success, error, default }
     webhook_url  ← aquí avisa cuando pagan
   La respuesta trae payment_request_id y la liga para mandar al
   paciente.

   Si no hay CLIP_API_KEY, o si algo falla, NO inventa una liga:
   devuelve null, la cita se aparta igual y la doctora manda la liga
   a mano. Más vale eso que mandar a alguien a una liga que no cobra. */
/* Clip entrega dos valores: clave API y clave secreta. La cabecera
   Basic es las dos juntas, separadas por dos puntos y codificadas en
   base64. Se arma aquí para que ella no tenga que codificar nada a
   mano: pega las dos tal como se las dio Clip.
   Si solo hay una variable, se usa tal cual (por si alguien pega el
   token ya armado). */
function claveDeClip() {
  /* Aguanta los dos nombres: CLIP_API_KEY y CLAVEAPIKEY, que es como
     quedó escrita en Netlify. Mejor que el código se adapte a que
     andar renombrando variables en producción. */
  const api = process.env.CLIP_API_KEY || process.env.CLAVEAPIKEY;
  const sec = process.env.CLIP_SECRET_KEY || process.env.CLAVESECRETA;
  if (!api) return null;
  if (!sec) return api.trim();
  return Buffer.from(`${api.trim()}:${sec.trim()}`).toString("base64");
}

async function ligaDeClip({ monto, moneda, concepto, citaId }) {
  const key = claveDeClip();
  if (!key) return null;
  const vuelve = process.env.URL_AGENDAR
    || "https://consultorio-ig.netlify.app/agendar.html";
  const avisa = process.env.URL_WEBHOOK_CLIP
    || "https://bot-consultorio-itzel.netlify.app/api/clip";
  const mon = (moneda || "MXN").toUpperCase();
  const esDolar = mon === "USD";
  try {
    const r = await fetch("https://api.payclip.com/v2/checkout", {
      method: "POST",
      headers: {
        Authorization: `Basic ${key}`,
        "Content-Type": "application/json",
        Accept: "application/vnd.com.payclip.v2+json",
      },
      body: JSON.stringify({
        amount: r2(monto),
        currency: mon,
        /* ── sin efectivo, a propósito ──────────────────────────
           Si se incluye "cash", Clip ofrece pagar en OXXO: le da al
           paciente una referencia y se va. El horario queda apartado
           sin dinero, el webhook no llega hasta que de verdad pague
           —si es que paga—, y mientras tanto ese lugar no se le
           puede dar a nadie más. Para apartar una cita el pago tiene
           que ser inmediato, así que solo tarjeta.

           En dólares además no hay de otra: Clip no permite efectivo
           con USD, no acepta tarjetas mexicanas y pide marcar la
           liga como internacional. Sin esto, al paciente de San
           Diego le fallaría el cobro. */
        custom_payment_options: {
          payment_method_types: ["debit", "credit"],
          ...(esDolar
            ? { international_enabled: true, payment_method_brands: ["visa", "mastercard"] }
            : {}),
        },
        purchase_description: String(concepto || "Anticipo de cita").slice(0, 250),
        /* la cita viaja aquí para reconocerla cuando avisen del pago */
        metadata: citaId ? { cita_id: String(citaId) } : undefined,
        /* El id de la cita viaja en el regreso para que la página no
           tenga que creerle al "?pago=ok" de la URL —que cualquiera
           puede teclear— y pueda preguntarle al servidor si de verdad
           entró el dinero antes de decirle que está pagado. */
        redirection_url: {
          success: `${vuelve}?pago=ok${citaId ? `&c=${encodeURIComponent(citaId)}` : ""}`,
          error: `${vuelve}?pago=no${citaId ? `&c=${encodeURIComponent(citaId)}` : ""}`,
          default: `${vuelve}?pago=no${citaId ? `&c=${encodeURIComponent(citaId)}` : ""}`,
        },
        webhook_url: avisa,
      }),
    });
    if (!r.ok) {
      console.error("Clip contestó", r.status, (await r.text()).slice(0, 300));
      return null;
    }
    const d = await r.json();
    const url = d?.payment_request_url || d?.url || d?.checkout_url || null;
    return url ? { url, id: d?.payment_request_id || null } : null;
  } catch (e) {
    console.error("No pude pedirle la liga a Clip:", e.message);
    return null;
  }
}

/* ── preguntarle a Clip si ese cobro entro ────────────────────────
   El aviso de Clip (webhook) es nada mas el timbre: dice que algo
   paso con ese cobro, no cuanto ni si de verdad entro. La verdad se
   pregunta aqui, con el mismo payment_request_id que se guardo al
   crear la liga.

   Esto es lo que permite que el sistema no dependa de que el aviso
   llegue: cuando el paciente regresa de pagar, la pagina pregunta, y
   si Clip dice que si, la cita se marca en ese momento. */
/* Clip no usa un solo nombre para el mismo estado: el webhook manda
   "COMPLETED" y la consulta manda "CHECKOUT_COMPLETED". Comparando
   contra la palabra exacta, la segunda nunca coincidia y un cobro
   que si habia entrado se quedaba sin marcar.

   Por eso se busca la palabra dentro del estado, y se descartan
   primero los que llevan una palabra de que no entro: asi un
   "CHECKOUT_CANCELED" no se cuela por traer otra cosa. */
const NO_ENTRO = /(CANCEL|EXPIR|DECLIN|REJECT|FAIL|REFUND|CHARGEBACK|PENDING|CREATED)/i;
const SI_ENTRO = /(COMPLETED|APPROVED|PAID|SUCCESS|SUCCEEDED)/i;
const PAGADO = { test: (e) => !NO_ENTRO.test(String(e)) && SI_ENTRO.test(String(e)) };

async function estadoDeClip(paymentRequestId) {
  const key = claveDeClip();
  const id = String(paymentRequestId || "").trim();
  if (!key) return { pagado: false, sinClave: true, estado: "", monto: 0, moneda: "MXN" };
  if (!id) return null;
  try {
    const r = await fetch(`https://api.payclip.com/v2/checkout/${encodeURIComponent(id)}`, {
      headers: {
        Authorization: `Basic ${key}`,
        Accept: "application/vnd.com.payclip.v2+json",
      },
    });
    if (!r.ok) {
      const texto = (await r.text()).slice(0, 300);
      console.error("Clip no quiso decirme el estado:", r.status, texto);
      return { pagado: false, http: r.status, error: texto, estado: "", monto: 0, moneda: "MXN", crudo: null };
    }
    const d = await r.json();
    /* Clip no siempre nombra igual los campos segun el endpoint, asi
       que se buscan por varios nombres en vez de confiar en uno. */
    const estado = String(
      d?.status || d?.resource_status || d?.payment_status || d?.state || ""
    ).toUpperCase();
    const monto = Number(d?.amount ?? d?.total ?? d?.paid_amount ?? 0) || 0;
    return {
      pagado: PAGADO.test(estado),
      http: r.status,
      estado,
      monto,
      moneda: String(d?.currency || "MXN").toUpperCase(),
      recibo: d?.receipt_no || d?.transaction_id || null,
      crudo: d,
    };
  } catch (e) {
    console.error("No pude preguntarle a Clip:", e.message);
    return null;
  }
}

export { claveDeClip, ligaDeClip, estadoDeClip, PAGADO };
