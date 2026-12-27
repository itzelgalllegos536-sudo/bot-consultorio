# Banco de pruebas del bot

Corre conversaciones completas contra el código real, sin Netlify,
sin Supabase, sin WhatsApp y sin gastar un deploy.

    ./pruebas/correlas.sh

Si algo sale `MAL`, no se sube.

## Por qué existe

95 deploys se fueron en comprobar a ciegas si algo servía. Cada push
gasta un deploy y los créditos son limitados. Esto comprueba lo mismo
aquí, gratis y en segundos.

## Qué finge

- `blobs-falsos.mjs` — el almacén de Netlify, en memoria.
- `base-falsa.mjs` — Supabase. Entiende los filtros que el bot de
  verdad usa, que se sacaron corriendo el webhook y apuntando a
  dónde salía, no suponiéndolos.
- `mundo.mjs` — WhatsApp (apunta qué se mandó y a quién) y el
  modelo, que sigue un guión: en cada vuelta se le dice si contesta
  texto o llama una herramienta. Así se puede actuar hasta el caso
  de que no conteste nada.

El código del bot no se toca ni se entera: el cargador sustituye
`@netlify/blobs` y el `fetch` global hace lo demás.

## Qué se comprueba hoy

- `01-rubi` — no sabe qué ofrecer: la paciente igual recibe
  respuesta, y a la doctora le llega una pregunta, no un reporte.
- `02-contesta-la-doctora` — la doctora contesta sin decir a quién;
  la respuesta llega sola, se quita la pausa y se cierra el
  pendiente. Y fuera de las 24 h de WhatsApp, no manda nada.
- `03-agenda` — alguien desconocido aparta: se le abre expediente,
  la cita queda colgada de él, y a la doctora le suena el aviso.

## Al agregar algo nuevo

Escribe primero la conversación que debería funcionar. Si pasa a la
primera, probablemente la prueba está mal.
