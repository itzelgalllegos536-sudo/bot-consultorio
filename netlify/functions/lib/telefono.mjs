/* A que numero de WhatsApp se le escribe.

   Se le ponia "52" a todo. Con eso fallaban dos cosas:
   · un paciente de Estados Unidos nunca recibia nada, porque su 619
     se marcaba como si fuera de Mexico;
   · el aviso se anotaba en chat/52... y el paciente contesta desde
     chat/521..., que es como lo manda Meta: la ventana de 24 horas
     salia cerrada estando abierta, y al picarle a "Confirmo" no se
     encontraba de que cita era.

   Primero manda la platica que ya existe, que trae el numero de
   verdad. Si nunca ha escrito, se deduce del telefono. */
import { leerChat } from "./comun.mjs";

const LADAS_EEUU = /^(619|858)/;   // San Diego

export async function destinoWa(telefono) {
  const crudo = String(telefono || "").replace(/\D/g, "");
  let diez = "", pais = "";
  if (crudo.length === 13 && crudo.startsWith("521")) { diez = crudo.slice(3); pais = "52"; }
  else if (crudo.length === 12 && crudo.startsWith("52")) { diez = crudo.slice(2); pais = "52"; }
  else if (crudo.length === 11 && crudo.startsWith("1")) { diez = crudo.slice(1); pais = "1"; }
  else if (crudo.length === 10) diez = crudo;
  else return "";

  const posibles = pais === "1" ? ["1" + diez]
    : pais === "52" ? ["521" + diez, "52" + diez]
    : ["521" + diez, "52" + diez, "1" + diez];
  let mejor = null;
  for (const p of posibles) {
    try {
      const chat = await leerChat(p);
      const ultimo = Number(chat?.ultimoMensajePaciente || 0);
      if (ultimo && (!mejor || ultimo > mejor.ultimo)) mejor = { p, ultimo };
    } catch { /* se sigue con el siguiente */ }
  }
  if (mejor) return mejor.p;
  if (pais) return pais + diez;
  return (LADAS_EEUU.test(diez) ? "1" : "52") + diez;
}
