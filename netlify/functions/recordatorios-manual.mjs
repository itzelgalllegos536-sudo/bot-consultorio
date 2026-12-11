// Para disparar los recordatorios a mano, sin esperar a la hora en punto.
// Útil para probar. Protegida con CRON_SECRET si la pones en Netlify.
//
//   https://bot-consultorio-itzel.netlify.app/api/recordatorios?clave=LOQUEPUSISTE

import { correr } from "./lib/recordatorios-logica.mjs";

export const config = { path: "/api/recordatorios" };

export default async (req) => correr(req);
