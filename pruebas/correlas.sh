#!/bin/bash
# Corre todas las conversaciones de prueba. Nada sube si una falla.
cd "$(dirname "$0")/.."
fallo=0
for f in pruebas/[0-9]*.mjs; do
  echo "═══════════ $(basename "$f" .mjs) ═══════════"
  if node --import ./pruebas/registra.mjs "$f" 2>&1 | tail -6; then :; else fallo=1; fi
  [ "${PIPESTATUS[0]}" != "0" ] && fallo=1
  echo
done
echo "═══════════ auditoría de columnas ═══════════"
node --import ./pruebas/registra.mjs pruebas/05-auditoria.mjs 2>&1 | tail -4 || fallo=1
[ "${PIPESTATUS[0]}" != "0" ] && fallo=1
echo
if [ $fallo -eq 0 ]; then echo "✓ TODO PASA — se puede subir"; else echo "✗ ALGO FALLA — NO SUBIR"; fi
exit $fallo
