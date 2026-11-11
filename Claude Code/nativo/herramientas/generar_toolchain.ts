// Genera perfiles/ipad2-ios9-dev/toolchain.json de forma determinista a partir de la evidencia que el
// coordinador midió en el Mac M4 (carpeta "Evidencia SDK/" y "Resultado SDK iOS 9.3.txt").
//
// Este script NO mide nada: no tiene acceso al SDK. Copia los hashes del JSON adjunto, comprueba su forma
// y fija los metadatos del DMG citando el informe. Las decisiones de enlace (PIE, LC_MAIN, Csu, libgcc_s)
// son de este fork y se marcan como decisiones, no como mediciones.
//
// Uso:  bun --no-env-file nativo/herramientas/generar_toolchain.ts            (escribe)
//       bun --no-env-file nativo/herramientas/generar_toolchain.ts --check    (falla si el archivo difiere)
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const RAIZ = resolve(import.meta.dir, "../..");
const EVIDENCIA = resolve(RAIZ, "Evidencia SDK/Hashes stubs SDK.json");
const SALIDA = resolve(RAIZ, "perfiles/ipad2-ios9-dev/toolchain.json");

interface EntradaEvidencia {
  path: string;
  sha256: string;
  bytes: number;
  symlink: boolean;
  architecture_declarations?: string[];
  contains_armv7?: boolean;
  format_header?: string;
}

/** Archs declaradas en la línea `archs: [ ... ]` que el coordinador copió del TBD. */
function archsDe(e: EntradaEvidencia): string[] {
  const linea = e.architecture_declarations?.[0] ?? "";
  const m = /\[([^\]]*)\]/.exec(linea);
  return m ? m[1]!.split(",").map((s) => s.trim()).filter(Boolean) : [];
}

export function construirToolchain(evidencia: EntradaEvidencia[]) {
  const porRuta = new Map(evidencia.map((e) => [e.path, e]));
  const ajustes = porRuta.get("SDKSettings.plist");
  if (!ajustes) throw new Error("la evidencia no trae SDKSettings.plist");
  const sysrootFiles: Record<string, { sha256: string; bytes: number; archs: string[]; enlaceSimbolico: boolean; formato: string }> = {};
  for (const e of [...evidencia].filter((x) => x.path !== "SDKSettings.plist").sort((a, b) => a.path.localeCompare(b.path))) {
    sysrootFiles[e.path] = {
      sha256: e.sha256,
      bytes: e.bytes,
      archs: archsDe(e),
      enlaceSimbolico: e.symlink,
      formato: e.format_header === "---" ? "tbd-historico-sin-etiqueta" : String(e.format_header),
    };
  }
  return {
    schemaVersion: 2,
    estado: "MEDIDO por el coordinador en el Mac M4 el 2026-11-08; contrastado en forma por Claude Code; revisión humana PENDIENTE",
    toolchainVersion: "iphoneos-sdk-9.3-xcode-7.3.1-ldclassic-v1",
    origen: {
      tipo: "apple-xcode-sdk",
      xcode: "7.3.1",
      descargaOficial: "https://developer.apple.com/download/all/",
      contenedor: "dmg",
      archivo: "Xcode_7.3.1.dmg",
      archivoBytes: 5050193754,
      archivoSha256: "cef9a8458a5879e02663068d28190730f3d38d8dea5a7c3da22c03e0d39d0354",
      shaContrastadoConDigestOficial: false,
      hdiutilVerify: "exit 0, checksum VALID",
      firmaContenedor: "ninguna (codesign sobre el DMG: exit 1)",
      firmaXcodeApp: {
        cadena: ["Software Signing", "Apple Code Signing Certification Authority", "Apple Root CA"],
        codesignVerify: "exit 0, valid on disk, satisfies its Designated Requirement",
        notarizacionModerna: "no afirmada",
      },
      sdkRelativoEnXcode: "Contents/Developer/Platforms/iPhoneOS.platform/Developer/SDKs/iPhoneOS9.3.sdk",
      copia: "solo el SDK, con ditto y cp -P (enlaces simbólicos preservados); Xcode.app no copiado ni ejecutado; DMG desmontado",
      rutaEnMac: "$HOME/Library/Caches/PocketJS setup/SDK iOS 9.3/iPhoneOS9.3.sdk",
      transferidoFueraDelMac: false,
    },
    sdk: {
      canonicalName: "iphoneos9.3",
      version: "9.3",
      maximumDeploymentTarget: "9.3.99",
      familias: [1, 2],
      sdkSettingsSha256: ajustes.sha256,
      sdkSettingsBytes: ajustes.bytes,
    },
    objetivo: {
      productVersion: "9.3.5",
      dispositivos: ["iPad2,1", "iPad2,2", "iPad2,3", "iPad2,4"],
      nota: "El SDK 9.3 NO es el firmware 9.3.5: no hay cache dyld ni SystemVersion.plist del iPad en este manifiesto.",
    },
    compiler: {
      target: "armv7-apple-ios9.0",
      minimumVersion: "9.0",
      sdkVersion: "9.3",
      cabecerasCompilacion: "macOS SDK (xcrun --sdk macosx), como el upstream; el SDK 9.3 solo se usa como -syslibroot",
      linker: "ld-classic",
      platformVersion: ["ios", "9.0", "9.3"],
      pie: true,
      entrada: "LC_MAIN",
      csu: {
        necesario: false,
        motivo: "LC_MAIN: dyld llama a _main; el diagnóstico mínimo del coordinador enlazó sin Csu. No probado aún con QuickJS/Rust.",
      },
      crtGlobals: {
        enlazar: false,
        motivo: "NXArgc/NXArgv/environ/__progname los define crt1.o histórico; con LC_MAIN no se enlaza crt1. Se enlaza solo si nm -u lo exige.",
      },
      libgccS: {
        enlazar: true,
        motivo: "El stub existe en el SDK 9.3 (armv7, armv7s) y el upstream lo enlaza; el informe de símbolos dirá si algo se resuelve solo ahí.",
      },
      sysrootFiles,
      rustToolchain: "nightly-2026-07-02",
      rustDeploymentTarget: {
        pedido: "9.0",
        minimoRustc: "10.0",
        fuente: "aviso de rustc medido en N4 (Evidencia fallo enlace minima/N4-compilar.err.txt): «deployment target in IPHONEOS_DEPLOYMENT_TARGET was set to 9.0, but the minimum supported by `rustc` is 10.0»",
        efecto: "Los objetos Rust llevan el mínimo de rustc (se mide con otool-rust); el binario final declara 9.0 porque lo fija ld con -platform_version. Que las funciones externas existan en iOS 9.3 lo comprueba ld contra los TBD del SDK 9.3; que el código generado para 10.0 funcione en 9.3.5 NO está demostrado.",
        noSeSubeA10: "MinimumOSVersion y LC_VERSION_MIN se quedan en 9.0: el iPad lleva 9.3.5 y un 10.0 lo rechazaría.",
      },
      rustTargetSpec: "tools/build/toolchains/ios/armv7-apple-ios.json (upstream fddc5f3)",
      quickJsRepository: "https://github.com/pocket-nexus/quickjs-rs.git",
      quickJsRevision: "ba5bdd0dc013518768e76cd9e05cd30ed53dd35b",
      quickJsVersion: "2026-06-04",
    },
    evidencia: {
      diagnosticoMinimo: {
        comando:
          'xcrun ld-classic -arch armv7 -platform_version ios 9.0 9.3 -syslibroot "$SDK" -pie -o minimo-armv7-platform93 minimo.o -framework UIKit -framework Foundation -framework CoreGraphics -framework OpenGLES -lobjc -lSystem',
        salida: "exit 0; MH_EXECUTE arm_v7; NOUNDEFS DYLDLINK TWOLEVEL PIE; LC_MAIN; LC_VERSION_MIN_IPHONEOS version 9.0 sdk 9.3",
        binarioSha256: "d4aa696b3563ce73aaf119918cc2a1212482705caca113c74351dcd9fbd15ad0",
        ejecutado: false,
        alcance: "minimo.m de 3 líneas; no es PocketJS, ni QuickJS, ni Rust",
      },
      advertencias: [
        "El driver clang con -target armv7-apple-ios9.0 escribió LC_VERSION_MIN sdk 9.0 aun con el SDK 9.3.",
        "-Wl,-sdk_version,9.3 fue ignorado: el driver emite -platform_version y ld avisó la incompatibilidad.",
        "El enlace directo con ld-classic -platform_version ios 9.0 9.3 dejó sdk 9.3; por eso este fork enlaza con ld-classic directo.",
        "N4 (2026-11-08) falló antes de ejecutar ld: el lector TBD de este fork rechazó una sección exports armv7k de libSystem.B.dylib. ld64 ignora esas secciones; el lector ahora también.",
      ],
      archivos: ["Resultado SDK iOS 9.3.txt", "Evidencia SDK/Hashes stubs SDK.json", "Evidencia SDK/Simbolos seleccionados SDK.json", "Evidencia SDK/Enlace plataforma explicita.txt", "Evidencia fallo enlace minima/N4-compilar.err.txt"],
    },
    revision: {
      medidoPor: "coordinador (Mac M4)",
      contrastadoPor: "Claude Code, sesión ffe758df: forma de los hashes, coherencia con el informe y ausencia de hashes iOS 6; no volvió a medir",
      revisadoPor: null,
      fecha: "2026-11-08",
    },
  };
}

if (import.meta.main) {
  if (!existsSync(EVIDENCIA)) throw new Error(`falta la evidencia: ${EVIDENCIA}`);
  const texto = JSON.stringify(construirToolchain(JSON.parse(readFileSync(EVIDENCIA, "utf8"))), null, 2) + "\n";
  if (Bun.argv.includes("--check")) {
    const actual = existsSync(SALIDA) ? readFileSync(SALIDA, "utf8") : "";
    if (actual !== texto) { console.error("toolchain.json difiere de la evidencia"); process.exit(1); }
    console.log("toolchain.json coincide con la evidencia");
  } else {
    writeFileSync(SALIDA, texto);
    console.log(`escrito ${SALIDA}`);
  }
}
