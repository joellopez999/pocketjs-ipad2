#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "=== VALIDAR.SH — CALENDARIO POCKETJS IPAD 2 (SIN COMPILAR) ==="

if command -v bun >/dev/null 2>&1; then
  echo "[validar.sh] Ejecutando suite con Bun..."
  bun test --no-env-file ./tests/n5-redisenio.test.mjs
elif command -v node >/dev/null 2>&1; then
  echo "[validar.sh] Ejecutando suite con Node.js..."
  node --preserve-symlinks --preserve-symlinks-main ./tests/n5-redisenio.test.mjs
elif command -v powershell.exe >/dev/null 2>&1; then
  echo "[validar.sh] Ejecutando suite de validación local en PowerShell..."
  WIN_SCRIPT="$(cygpath -w "$SCRIPT_DIR/tests/run-tests.ps1" 2>/dev/null || echo "$SCRIPT_DIR/tests/run-tests.ps1")"
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$WIN_SCRIPT"
else
  echo "[ERROR] No se encontró 'bun', 'node' ni 'powershell.exe'." >&2
  exit 1
fi
