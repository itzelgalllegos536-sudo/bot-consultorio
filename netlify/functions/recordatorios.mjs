// Los recordatorios, cada hora en punto. La logica vive en
// lib/recordatorios-logica.mjs y es la misma que usa el disparo a mano.
// Una funcion programada NO puede llevar path propio: Netlify lo rechaza.
import { correr } from "./lib/recordatorios-logica.mjs";

export const config = { schedule: "0 * * * *" };

export default async (req) => correr(req);
