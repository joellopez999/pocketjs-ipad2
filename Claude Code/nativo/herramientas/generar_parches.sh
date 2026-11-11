#!/usr/bin/env bash
# Regenera los parches del fork ipad2-ios9 contra el blob exacto de upstream/pocketjs en
# fddc5f3 (git show, en LF, sin depender de core.autocrlf). Solo lee el upstream.
# Uso: bash nativo/herramientas/generar_parches.sh
set -euo pipefail
raiz="$(cd "$(dirname "$0")/../.." && pwd)"
up="$raiz/upstream/pocketjs"
base=fddc5f38696bfc835ec75f6a4d151d5dcf97783e
test "$(git -C "$up" rev-parse HEAD)" = "$base"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/a/programs/ipodtouch4" "$tmp/b/programs/ipad2-ios9"
for f in host.c runtime.c; do
  git -C "$up" show "$base:programs/ipodtouch4/$f" > "$tmp/a/programs/ipodtouch4/$f"
  cp "$raiz/nativo/ipad2-ios9/$f" "$tmp/b/programs/ipad2-ios9/$f"
  ( cd "$tmp" && git -c core.autocrlf=false diff --no-index --no-color \
      "a/programs/ipodtouch4/$f" "b/programs/ipad2-ios9/$f" || true ) \
  | sed -e "s#a/a/programs#a/programs#g" -e "s#b/b/programs#b/programs#g" \
  > "$raiz/nativo/ipad2-ios9/$f.patch"
done
echo "parches regenerados contra $base"
