/* Pasa las platicas viejas del almacen a mensajes_v2 AHORA, sin
   esperar la vuelta de la hora.

   No lleva clave a proposito: no devuelve ni un mensaje ni un
   telefono, solo cuantos copio, y despues de la primera vez queda
   marcado y no vuelve a hacer nada. Copia los datos de la doctora
   dentro de la base de la doctora; no los saca a ningun lado. */
import { respaldaPlaticas } from "./lib/respaldo-platicas.mjs";

export const config = { path: "/api/respaldo-platicas" };

export default async (req) => {
  try {
    /* ?otravez=1 vuelve a barrer aunque ya se haya hecho: sirve
       cuando una corrida anterior dejo mensajes fuera. */
    const otraVez = new URL(req.url).searchParams.get("otravez") === "1";
    const r = await respaldaPlaticas({ otraVez });
    return new Response(JSON.stringify(r), {
      status: 200, headers: { "content-type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: "no se pudo" }), {
      status: 500, headers: { "content-type": "application/json" },
    });
  }
};
