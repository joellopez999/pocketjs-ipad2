#!/usr/bin/env bash
# Repite toda la validación hecha en Windows (Git Bash) o en el Mac.
# Uso: PYTHONPATH=<dir con tzdata> bash tools/validar.sh   [BUN=/ruta/a/bun]
# NINGÚN paso de este script es una prueba de runtime nativo en iOS: aquí no se compila ni se enlaza el host.
# La compilación nativa es `nativo/herramientas/ipad2-ios9.ts compilar`, solo en macOS (docs/NATIVO_IPAD2_IOS9.md).
set -u
cd "$(dirname "$0")/.."
BUN="${BUN:-$( [ -x .herramientas/bun/bun-windows-x64/bun.exe ] && echo .herramientas/bun/bun-windows-x64/bun.exe || echo bun )}"
UP=upstream/pocketjs
TMP="${TMPDIR:-/tmp}/calendario-validar"; mkdir -p "$TMP"
estado=0
paso() { echo; echo "=== $*"; }
compilar() { # $1 = --target valor, $2 = nombre de salida
  "$BUN" "$UP/tools/pocket.ts" compile --manifest app/calendario/pocket.app.json --project-root . --target "$1" \
    --outdir ".pocket-build/$2" --output "dist/$2/calendario.pocket" 2>&1 | grep -v "font: slot" || return 1
}

paso "1. pocket check contra ipodtouch4-dev (SE ESPERA RECHAZO del viewport 1024x768)"
if "$BUN" "$UP/tools/pocket.ts" check --manifest app/calendario/pocket.app.json --project-root . \
     --host-config "$UP/programs/ipodtouch4/pocket.host.config.ts" > "$TMP/check-ipod.txt" 2>&1; then
  echo "INESPERADO: el host iPod aceptó 1024x768"; estado=1
else
  grep -q "logicalUnsupported" "$TMP/check-ipod.txt" && echo "OK: rechazo esperado:" && head -2 "$TMP/check-ipod.txt" || { cat "$TMP/check-ipod.txt"; estado=1; }
fi

paso "2. compile contra el perfil independiente ipad2-ios9-dev (contrato externo, upstream sin tocar)"
compilar perfiles/ipad2-ios9-dev/pocket.host.json ipad2-ios9-dev || estado=1

paso "3. compile para web-app (conservado de la fase anterior; el test de admisión lo usa como contraejemplo)"
compilar web-app web-app || estado=1

paso "4. bun test (lógica del calendario, contrato ipad2-ios9-dev y fork nativo sin compilar)"
"$BUN" test --no-env-file ./tests || estado=1

paso "5. Oráculo Python (stdlib + tzdata si está en PYTHONPATH)"
PYTHONIOENCODING=utf-8 python tools/verificar_vectores.py | grep -v "^PASA" || estado=1

paso "6. Barrido civil.js frente a tzdata, 1970-2100"
"$BUN" tools/barrido_js.mjs "$TMP/barrido.json" && PYTHONIOENCODING=utf-8 python tools/comparar_barrido.py "$TMP/barrido.json" || estado=1

paso "7. Info.plist del perfil iPad leído con plistlib"
"$BUN" tools/emitir_plist.ts "$TMP/Info.plist" && PYTHONIOENCODING=utf-8 python -I tools/verificar_plist.py "$TMP/Info.plist" || estado=1

paso "8. Fork nativo: manifiesto SDK 9.3 desde la evidencia y plan de comandos del Mac (no ejecutado)"
"$BUN" --no-env-file nativo/herramientas/generar_toolchain.ts --check || estado=1
"$BUN" --no-env-file --no-install nativo/herramientas/ipad2-ios9.ts plan --out "$TMP/ipad2-ios9" > "$TMP/plan.txt" 2>&1 && head -1 "$TMP/plan.txt" || { cat "$TMP/plan.txt"; estado=1; }
"$BUN" --no-env-file nativo/herramientas/lista_transferencia.ts --check || estado=1
# N4e: análisis de alcance de #ifdef del C del fork (aquí no hay compilador C; la compilación -Werror es la del Mac).
"$BUN" --no-env-file nativo/herramientas/alcance_c.ts nativo/ipad2-ios9/host.c nativo/ipad2-ios9/runtime.c nativo/ipad2-ios9/arranque.h || estado=1

paso "9. SHA-256 de los paquetes"
sha256sum dist/ipad2-ios9-dev/calendario.pocket dist/web-app/calendario.pocket 2>/dev/null || shasum -a 256 dist/*/calendario.pocket

paso "Resultado: $([ $estado -eq 0 ] && echo TODO OK || echo HAY FALLOS)  (validación de lógica y contrato; NO de runtime iOS)"
exit $estado
