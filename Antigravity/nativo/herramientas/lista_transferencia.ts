// Lista de archivos para una transferencia SANCIONADA posterior (la hace el coordinador con CopyToBox).
// Solo fuentes, configuración, assets, parches, lockfiles y la evidencia de hashes: nada del SDK, ni
// node_modules, ni .herramientas, ni build/, ni .claude, ni credenciales. El upstream NO se copia: en el Mac
// se usa un checkout de pocket-nexus/pocketjs en BASE_UPSTREAM (ver docs/NATIVO_IPAD2_IOS9.md §5).
//
//   bun --no-env-file nativo/herramientas/lista_transferencia.ts           escribe nativo/TRANSFERENCIA.json
//   bun --no-env-file nativo/herramientas/lista_transferencia.ts --check   falla si algún hash cambió
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const RAIZ = resolve(import.meta.dir, "../..");
const SALIDA = join(RAIZ, "nativo/TRANSFERENCIA.json");
export const BASE_UPSTREAM = "fddc5f38696bfc835ec75f6a4d151d5dcf97783e";

/** Raíces incluidas. Un directorio se recorre entero salvo lo excluido. */
export const INCLUIR = [
  "nativo/ipad2-ios9",
  "nativo/herramientas",
  "perfiles/ipad2-ios9-dev",
  "app/calendario",
  "src",
  "backend",
  "tests",
  "tools/validar.sh",
  "tools/verificar_vectores.py",
  "tools/barrido_js.mjs",
  "tools/comparar_barrido.py",
  "tools/emitir_plist.ts",
  "tools/verificar_plist.py",
  "dist/ipad2-ios9-dev/calendario.pocket",
  "Evidencia SDK/Hashes stubs SDK.json",
  "Evidencia SDK/Simbolos seleccionados SDK.json",
  "Evidencia SDK/Enlace plataforma explicita.txt",
  // Evidencia del fallo de N4 que leen las pruebas de regresión (sin los ._ de macOS, que se excluyen abajo).
  "Evidencia fallo enlace minima/N4-compilar.err.txt",
  "Evidencia fallo enlace minima/comando-enlace-extraido.txt",
  // Salidas reales de otool -l y codesign -dv del binario de N4b (las leen las pruebas de la firma).
  "Evidencia firma N4b/03-otool-l-completo.txt",
  "Evidencia firma N4b/06-codesign-dv.txt",
  "Evidencia firma N4b/02-otool-hv.txt",
  // Status real del iPad en N4d (lo leen las pruebas del arranque).
  "Evidencia arranque iPad N4d/pocketjs.status",
  // Status real del iPad con toques sin acción de app (N4e2; lo leen las pruebas de navegación).
  "Evidencia toques sin efecto/pocketjs.status.0536.txt",
  // Error real de clang en N4e (lo leen las pruebas de alcance).
  // Crashes reales N4g y status (los leen las pruebas del cierre inesperado).
  "Evidencia cierre N4g/Crash PocketJSiPad2 2026-11-09 122330.ips",
  "Evidencia cierre N4g/Crash PocketJSiPad2 2026-11-09 063127.ips",
  "Evidencia cierre N4g/pocketjs.status 2026-11-09 1223.txt",
  "Evidencia fallo N4e/N4e-compilar.err",
  "Evidencia fallo N4e/host.c-1302-context.txt",
  // Salidas reales de codesign sobre el .app de N4c (las leen las pruebas de la firma del bundle).
  "Evidencia firma recursos N4c/03-codesign-app-strict.txt",
  "Evidencia firma recursos N4c/04-codesign-app-dv.txt",
  "Evidencia firma recursos N4c/07-ipa-entries.txt",
  "Evidencia firma recursos N4c/11-codesign-app-from-ipa-strict.txt",
  "Evidencia firma recursos N4c/12-codesign-app-from-ipa-dv.txt",
  "package.json",
  "tsconfig.json",
  "docs/NATIVO_IPAD2_IOS9.md",
  "docs/INFORME_IOS9.md",
  "docs/CONTRATO_BACKEND_CALENDARIO.md",
] as const;

/** Se rechaza cualquier ruta que coincida, aunque esté dentro de una raíz incluida. */
export const EXCLUIR = [
  /(^|\/)node_modules(\/|$)/, /(^|\/)\.herramientas(\/|$)/, /(^|\/)\.claude(\/|$)/, /(^|\/)build(\/|$)/,
  /(^|\/)upstream(\/|$)/, /(^|\/)\.git(\/|$)/, /\.env($|\.)/, /(^|\/)\.pocket-build(\/|$)/,
  /\.sdk(\/|$)/i, /\.tbd$/i, /\.dmg$/i, /\.xip$/i, /dyld_shared_cache/i, /SystemVersion\.plist$/,
  /(^|\/)(id_rsa|id_ed25519|known_hosts)/, /credential|secret|token|auth/i, /\.ipa$/i, /(^|\/)\._/,
];

const sha256 = (p: string) => createHash("sha256").update(readFileSync(p)).digest("hex");

function recorrer(rel: string): string[] {
  const abs = join(RAIZ, rel);
  if (!existsSync(abs)) throw new Error(`no existe: ${rel}`);
  if (statSync(abs).isFile()) return [rel];
  return readdirSync(abs).sort().flatMap((n) => recorrer(`${rel}/${n}`));
}

export function construirLista() {
  const archivos: { ruta: string; bytes: number; sha256: string }[] = [];
  const excluidos: string[] = [];
  for (const raiz of INCLUIR) {
    for (const ruta of recorrer(raiz)) {
      if (EXCLUIR.some((x) => x.test(ruta))) { excluidos.push(ruta); continue; }
      const abs = join(RAIZ, ruta);
      archivos.push({ ruta, bytes: statSync(abs).size, sha256: sha256(abs) });
    }
  }
  archivos.sort((a, b) => (a.ruta < b.ruta ? -1 : 1));
  if (new Set(archivos.map((a) => a.ruta)).size !== archivos.length) throw new Error("rutas repetidas");
  return {
    schemaVersion: 1,
    proposito: "Transferencia sancionada al Mac para compilar el fork nativo ipad2-ios9. NO incluye SDK, upstream, node_modules ni herramientas.",
    upstream: {
      repositorio: "https://github.com/pocket-nexus/pocketjs.git",
      commit: BASE_UPSTREAM,
      ubicacionEsperada: "upstream/pocketjs (junto a estos archivos), checkout limpio en ese commit",
      preparacion: "bun install --frozen-lockfile --ignore-scripts (Bun 1.4.2) dentro del checkout",
      parches: "Ninguno se aplica al checkout: el fork vive en nativo/ipad2-ios9 y runtime.c incluye su propio host.c. Los .patch documentan la diferencia y se comprueban con git apply en tests/nativo-ipad2-ios9.test.ts.",
    },
    fuentesExternasNecesarias: [
      { repositorio: "https://github.com/pocket-nexus/quickjs-rs.git", commit: "ba5bdd0dc013518768e76cd9e05cd30ed53dd35b", razon: "fuentes C de QuickJS 2026-06-04 (libquickjs-sys/embed/quickjs); el mismo pin que el iPod. No se clona aquí." },
      { componente: "Rust nightly-2026-07-02 con rust-src", razon: "-Z build-std para el target JSON armv7-apple-ios del upstream" },
      { componente: "SDK iPhoneOS 9.3 ya medido", razon: "-syslibroot; se comprueba contra perfiles/ipad2-ios9-dev/toolchain.json; NO se transfiere" },
    ],
    excluidosDentroDeRaices: excluidos,
    archivos,
  };
}

if (import.meta.main) {
  const texto = JSON.stringify(construirLista(), null, 2) + "\n";
  if (Bun.argv.includes("--check")) {
    if (!existsSync(SALIDA) || readFileSync(SALIDA, "utf8") !== texto) { console.error("TRANSFERENCIA.json no coincide con los archivos actuales"); process.exit(1); }
    console.log("TRANSFERENCIA.json coincide");
  } else {
    writeFileSync(SALIDA, texto);
    console.log(`escrito ${relative(RAIZ, SALIDA)}`);
  }
}
