/* Manda @netlify/blobs a la version de memoria, para correr el
   webhook completo sin instalar nada y sin tocar Netlify. */
const falso = new URL("./blobs-falsos.mjs", import.meta.url).href;
export async function resolve(especificador, contexto, siguiente) {
  if (especificador === "@netlify/blobs") return { url: falso, shortCircuit: true };
  return siguiente(especificador, contexto);
}
