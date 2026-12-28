#!/bin/bash
# Corre todas las conversaciones de prueba. Nada sube si una falla.
cd "$(dirname "$0")/.."
fallo=0
for f in pruebas/0[1-46789]*.mjs pruebas/1[123456]-*.mjs; do
  echo "═══════════ $(basename "$f" .mjs) ═══════════"
  # el codigo de salida se lee del nodo, no del tail: con la tuberia
  # PIPESTATUS se perdia y se daba el visto bueno con pruebas en rojo
  salida=$(node --import ./pruebas/registra.mjs "$f" 2>&1); codigo=$?
  echo "$salida" | tail -6
  [ $codigo -ne 0 ] && fallo=1
  echo
done
echo "═══════════ auditoría de columnas ═══════════"
salida=$(node --import ./pruebas/registra.mjs pruebas/05-auditoria.mjs 2>&1); codigo=$?
echo "$salida" | tail -4
[ $codigo -ne 0 ] && fallo=1
echo
if [ $fallo -eq 0 ]; then echo "✓ TODO PASA — se puede subir"; else echo "✗ ALGO FALLA — NO SUBIR"; fi
exit $fallo
