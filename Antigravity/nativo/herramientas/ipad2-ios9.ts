// Construcción nativa del fork ipad2-ios9 (host UIKit/GLES 1.1 + núcleo Rust + QuickJS) para el Mac.
//
//   bun --no-env-file nativo/herramientas/ipad2-ios9.ts plan     [opciones]   cualquier sistema: prepara las
//       entradas reales del .pocket (plan, JS, PAK, cabecera del perfil) y escribe el plan de comandos.
//       No compila nada.
//   bun --no-env-file nativo/herramientas/ipad2-ios9.ts compilar [opciones]   solo macOS: verifica insumos,
//       compila, informa de símbolos, enlaza, comprueba el Mach-O, firma ad hoc y empaqueta.
//
// Opciones:  --upstream <dir>   checkout de pocket-nexus/pocketjs en fddc5f38 (por defecto upstream/pocketjs)
//            --sdk <dir>        iPhoneOS9.3.sdk (solo compilar)
//            --quickjs <dir>    checkout de pocket-nexus/quickjs-rs en ba5bdd0d (solo compilar)
//            --cargo-home <dir> CARGO_HOME con las crates ya descargadas (por defecto $OUT/cargo-home)
//            --offline          cargo --offline
//            --pocket <file>    por defecto dist/ipad2-ios9-dev/calendario.pocket
//            --out <dir>        por defecto build/ipad2-ios9
//
// Ningún paso instala, despliega ni habla con un dispositivo.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, cpSync, rmSync, realpathSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { leerTbd, resolverSimbolos, reexportsSinDocumento, type DocumentoTbd } from "./tbd.ts";
import { comprobarEjecutable, comprobarOtoolL, contrastarOtoolConBytes, compararAntesYDespuesDeFirmar, comprobarCodesignDv } from "./macho.ts";
import { prepararApp, leerApp, comprobarAppFirmada, empaquetarIpa, expectativas, type DecisionesEnlace, type Paquete } from "./empaquetar.ts";
import { comprobarCodesignDvBundle } from "./firma.ts";
import { validarManifiestoSdk, SYSROOT_REQUERIDO, SIMBOLOS_HOST } from "../../perfiles/ipad2-ios9-dev/manifiesto.ts";
import { PERFIL_ID, rutaApp } from "../../perfiles/ipad2-ios9-dev/contrato.ts";

export const RAIZ = resolve(import.meta.dir, "../..");
export const BASE_UPSTREAM = "fddc5f38696bfc835ec75f6a4d151d5dcf97783e";
export const IDENTIDAD = { id: "dev.local.calendario-ipad2", titulo: "Calendario (ficticio)", version: "0.1.0", ejecutable: "PocketJSiPad2" };
export const TOOLCHAIN = resolve(RAIZ, "perfiles/ipad2-ios9-dev/toolchain.json");
export const PERFIL = resolve(RAIZ, "perfiles/ipad2-ios9-dev/pocket.host.json");
export const FORK = resolve(RAIZ, "nativo/ipad2-ios9");

export interface Opciones {
  upstream: string;
  sdk: string;
  quickjs: string;
  cargoHome: string;
  offline: boolean;
  pocket: string;
  out: string;
}

export function leerOpciones(argv: readonly string[]): Opciones {
  const valor = (n: string) => {
    const i = argv.indexOf(n);
    if (i < 0) return undefined;
    const v = argv[i + 1];
    if (!v || v.startsWith("--")) throw new Error(`${n} necesita un valor`);
    return v;
  };
  const out = resolve(valor("--out") ?? join(RAIZ, "build/ipad2-ios9"));
  return {
    upstream: resolve(valor("--upstream") ?? join(RAIZ, "upstream/pocketjs")),
    sdk: valor("--sdk") ? resolve(valor("--sdk")!) : "",
    quickjs: valor("--quickjs") ? resolve(valor("--quickjs")!) : "",
    cargoHome: resolve(valor("--cargo-home") ?? join(out, "cargo-home")),
    offline: argv.includes("--offline"),
    pocket: resolve(valor("--pocket") ?? join(RAIZ, "dist/ipad2-ios9-dev/calendario.pocket")),
    out,
  };
}

const sha256 = (b: Uint8Array | string) => createHash("sha256").update(b).digest("hex");

export function decisiones(toolchain: any): DecisionesEnlace {
  const c = toolchain.compiler;
  return { pie: c.pie, entrada: c.entrada, versionMin: c.minimumVersion, sdk: c.sdkVersion, libgccS: c.libgccS.enlazar };
}

export interface Paso {
  id: string;
  /** Qué demuestra este paso y qué no. */
  nota: string;
  cmd: string[];
  cwd?: string;
  env?: Record<string, string>;
  /** Paso de diagnóstico: si falla se registra el fallo y el build sigue (no decide nada). */
  opcional?: boolean;
}

/** Variables del plan: el plan se escribe con ellas para que sea revisable y no dependa de rutas locales. */
export const VARIABLES = ["$UPSTREAM", "$FORK", "$SDK", "$MACOS_SDK", "$QUICKJS", "$OUT", "$CLANG", "$LD", "$CARGO", "$RUSTC", "$CARGO_HOME", "$BUILD_ID"] as const;

/**
 * Plan de comandos del build nativo. Puro: depende solo del toolchain.json, de las features del plan y de
 * la ABI. Lo que difiere del iPod (tools/ipodtouch4.ts en fddc5f3) está anotado en cada paso.
 */
export function planDeComandos(toolchain: any, entrada: { features: Record<string, boolean>; hostAbi: number; offline: boolean }): Paso[] {
  const c = toolchain.compiler;
  const d = decisiones(toolchain);
  const comun = [
    "-target", c.target, `-miphoneos-version-min=${c.minimumVersion}`,
    "-march=armv7", "-Os", "-fno-stack-protector", "-fno-builtin", "-fno-common",
    "-fwrapv", "-funsigned-char", "-U_FORTIFY_SOURCE", "-D_FORTIFY_SOURCE=0",
    "-isysroot", "$MACOS_SDK",
  ];
  const avisos = ["-Wall", "-Wextra", "-Werror", "-Wno-incompatible-sysroot"];
  const N = "$OUT/native";
  const cc = (id: string, fuente: string, salida: string, extra: string[], nota: string): Paso => ({ id, nota, cmd: ["$CLANG", ...comun, ...extra, "-c", fuente, "-o", salida] });
  const pasos: Paso[] = [];
  const qjsC = "$QUICKJS/libquickjs-sys/embed/quickjs";
  const quickjs = ["quickjs", "cutils", "dtoa", "libregexp", "libunicode"];
  for (const q of quickjs) {
    pasos.push(cc(`quickjs-${q}`, `${qjsC}/${q}.c`, `${N}/quickjs-${q}.o`, ["-I", qjsC, `-DCONFIG_VERSION="${c.quickJsVersion}"`],
      "QuickJS de quickjs-rs ba5bdd0d, mismas banderas que el iPod salvo -target armv7-apple-ios9.0."));
  }
  const rustSpec = "$UPSTREAM/tools/build/toolchains/ios/armv7-apple-ios.json";
  pasos.push({
    id: "rust-deployment-target",
    opcional: true,
    nota: "Diagnóstico: qué deployment target usa rustc de verdad. En N4 avisó que su mínimo para iOS es 10.0 aunque se pide 9.0; no cambia nada del build.",
    cwd: "$UPSTREAM/programs/native/runtime",
    env: { IPHONEOS_DEPLOYMENT_TARGET: c.minimumVersion },
    cmd: ["$RUSTC", "--print", "deployment-target", "--target", rustSpec, "-Z", "unstable-options"],
  });
  pasos.push({
    id: "rust-core",
    nota: `Núcleo Rust con el target JSON del upstream. Se pide IPHONEOS_DEPLOYMENT_TARGET=${c.minimumVersion}; rustc avisa que su mínimo para iOS es ${c.rustDeploymentTarget?.minimoRustc ?? "10.0"} y compila para ese mínimo (aviso visible, no se oculta). Directorio de target propio para no mezclar con el iPod.`,
    cwd: "$UPSTREAM/programs/native/runtime",
    env: { RUSTC: "$RUSTC", CARGO_HOME: "$CARGO_HOME", CARGO_TARGET_DIR: "$OUT/rust-target", CARGO_PROFILE_RELEASE_LTO: "true", CARGO_PROFILE_RELEASE_PANIC: "abort", IPHONEOS_DEPLOYMENT_TARGET: c.minimumVersion },
    cmd: ["$CARGO", "build", "--release", "--locked", ...(entrada.offline ? ["--offline"] : []), "--manifest-path", "$UPSTREAM/programs/native/runtime/Cargo.toml",
      "--no-default-features", "--features", "gles1", "--target", rustSpec, // Fase 5: sin standalone-extension-provider; host.c exporta pocket_native_extension_v1 (puente HTTP)
      "-Z", "json-target-spec", "-Z", "build-std=core,alloc,compiler_builtins", "-Z", "build-std-features=compiler-builtins-mem"],
  });
  const offload = ["-DPOCKET_OFFLOAD_POSIX", "-I", "$UPSTREAM/platforms/linux/offload", "-I", "$UPSTREAM/engine/modules/offload/include"];
  pasos.push(cc("offload", "$UPSTREAM/platforms/linux/offload/offload_posix.c", `${N}/offload_posix.o`, [...avisos, ...offload], "Sin cambios respecto al iPod."));
  pasos.push(cc("qjs-program", "$UPSTREAM/programs/native/quickjs/pocket_qjs_program.c", `${N}/pocket_qjs_program.o`, [
    ...avisos, "-include", `${N}/pocket_host_profile.h`, ...(entrada.features["ui.physics"] ? ["-DPOCKET_PHYSICS"] : []), ...offload,
    `-DPOCKETJS_TARGET_ID="${PERFIL_ID}"`, `-DPOCKETJS_HOST_ABI=${entrada.hostAbi}`, "-DPOCKET_RASTER_DENSITY=1", "-DPOCKET_RUNTIME_EXTENSION",
    "-I", "$UPSTREAM/programs/native/runtime/include", "-I", "$UPSTREAM/engine/guest-quickjs/include", "-I", "$UPSTREAM/contracts/generated", "-isystem", qjsC,
  ], "Programa QuickJS compartido; cabecera del perfil ipad2-ios9-dev y densidad 1."));
  pasos.push(cc("guest-adapter", "$UPSTREAM/engine/guest-quickjs/src/guest.c", `${N}/pocket_guest_quickjs.o`, [
    ...avisos, "-DPOCKET_QJS_BELLARD", "-I", "$UPSTREAM/engine/guest-quickjs/include", "-I", "$UPSTREAM/contracts/generated", "-isystem", qjsC,
  ], "Sin cambios respecto al iPod."));
  pasos.push(cc("libc", "$UPSTREAM/programs/ipodtouch4/libc.c", `${N}/libc.o`, avisos,
    "Se reutiliza: iOS 9 tampoco exporta clock_gettime (llegó en iOS 10) y memset_pattern16 local es inocuo."));
  if (c.crtGlobals.enlazar) pasos.push(cc("crt-globals", "$UPSTREAM/programs/ipodtouch4/crt_globals.c", `${N}/crt_globals.o`, avisos, "Solo si nm -u lo exige."));
  pasos.push(cc("runtime", "$FORK/runtime.c", `${N}/runtime.o`, [
    ...avisos, "-include", `${N}/pocket_host_profile.h`, `-DPOCKETJS_TARGET_ID="${PERFIL_ID}"`, `-DPOCKETJS_HOST_ABI=${entrada.hostAbi}`,
    '-DPOCKET_BUILD_ID="$BUILD_ID"', "-DPOCKET_KEEP_AWAKE", "-DPOCKET_LOGICAL_WIDTH=1024", "-DPOCKET_LOGICAL_HEIGHT=768", "-DPOCKET_RASTER_DENSITY=1",
    "-I", "$UPSTREAM/programs/ipodtouch4", "-I", "$UPSTREAM/programs/native/quickjs", "-I", "$UPSTREAM/programs/native/runtime/include", "-I", "$UPSTREAM/contracts/generated",
    "-isystem", qjsC, "-Wno-cast-function-type-mismatch",
  ], "FORK: runtime.c incluye nativo/ipad2-ios9/host.c (controlador raíz iOS 9, admisión 1024x768 @1). contact_latch.h sale del upstream."));
  const objetos = [`${N}/runtime.o`, `${N}/pocket_qjs_program.o`, `${N}/pocket_guest_quickjs.o`, `${N}/offload_posix.o`, `${N}/libc.o`, ...(c.crtGlobals.enlazar ? [`${N}/crt_globals.o`] : [])];
  const rust = "$OUT/rust-target/armv7-apple-ios/release/libpocket_native_program.a";
  const qobjs = quickjs.map((q) => `${N}/quickjs-${q}.o`);
  pasos.push({ id: "nm-indefinidos", nota: "Lista de símbolos indefinidos de todos los objetos; la consume el informe de símbolos.", cmd: ["xcrun", "nm-classic", "-u", "-j", ...objetos, ...qobjs, rust] });
  pasos.push({ id: "nm-definidos", nota: "Símbolos globales definidos dentro del propio enlace.", cmd: ["xcrun", "nm-classic", "-g", "-U", "-j", ...objetos, ...qobjs, rust] });
  pasos.push({ id: "nm-rust-indefinidos", nota: "Lo que el núcleo Rust pide fuera de sí; se resuelve contra los TBD del SDK 9.3 (informe-rust.json).", cmd: ["xcrun", "nm-classic", "-u", "-j", rust] });
  pasos.push({ id: "otool-rust", nota: "LC_VERSION_MIN/LC_BUILD_VERSION de cada objeto del archivo Rust: mide el deployment target que rustc escribió.", cmd: ["xcrun", "otool-classic", "-l", rust] });
  pasos.push({
    id: "enlace",
    nota: `DIFIERE del iPod: -platform_version ${c.platformVersion.join(" ")} en vez de -iphoneos_version_min 6.0; ${d.pie ? "-pie" : "-no_pie"}; ${d.entrada === "LC_MAIN" ? "sin Csu start/dyld_glue ni -e start (LC_MAIN)" : "Csu start"}; -syslibroot del SDK 9.3. Se conserva el UUID. ` +
      "Rutas: -Z quita las rutas por defecto (ld busca /usr/local/lib y /Library/Frameworks en el propio Mac cuando no existen dentro del SDK) y -L/-F apuntan dentro del SDK; ya no se pasan -L/usr/lib ni -F/System/Library/Frameworks heredados del upstream. " +
      "-v imprime las rutas de búsqueda y -t cada archivo cargado: compilar comprueba que todo lo que no es un objeto propio sale del SDK.",
    cmd: ["$LD", "-v", "-t", "-arch", "armv7", "-platform_version", ...c.platformVersion, "-Z", "-syslibroot", "$SDK", "-L$SDK/usr/lib", "-F$SDK/System/Library/Frameworks",
      d.pie ? "-pie" : "-no_pie", "-no_function_starts", "-no_data_in_code_info", "-no_source_version", "-no_compact_unwind", "-no_adhoc_codesign", "-no_encryption",
      "-map", `${N}/enlace.map`, "-o", `${N}/sign/${IDENTIDAD.ejecutable}`, ...objetos, "-force_load", rust, ...qobjs,
      "-sectcreate", "__DATA", "__pocket_js", `${N}/app.js.bin`, "-sectcreate", "__DATA", "__pocket_pak", `${N}/app.pak`,
      "-framework", "UIKit", "-framework", "Foundation", "-framework", "CoreGraphics", "-framework", "OpenGLES", "-lobjc", "-lSystem", ...(d.libgccS ? ["-lgcc_s.1"] : [])],
  });
  const exe = `${N}/sign/${IDENTIDAD.ejecutable}`;
  // Orden (corrección N4b): el enlace usa -no_adhoc_codesign, así que lo que se lee ANTES de «firma» es el
  // binario sin firmar y se comprueba como tal; la firma solo se exige en lo que se lee DESPUÉS de «firma».
  pasos.push({ id: "otool-sin-firmar", nota: "otool -l del binario recién enlazado: debe cumplir el contrato y NO llevar LC_CODE_SIGNATURE.", cmd: ["xcrun", "otool-classic", "-l", exe] });
  pasos.push({ id: "nm-enlazado", nota: "Qué símbolo viene de qué biblioteca en el ejecutable final.", cmd: ["xcrun", "nm-classic", "-m", "-u", exe] });
  pasos.push({ id: "firma", nota: "Firma ad hoc con codesign de Apple, en un directorio sin Info.plist. No hace instalable el binario.", cmd: ["codesign", "--force", "--sign", "-", "--timestamp=none", exe] });
  pasos.push({ id: "codesign-verificar", nota: "Validez de la firma según Apple (exit distinto de 0 detiene el build).", cmd: ["codesign", "--verify", "--strict", "--verbose=2", exe] });
  pasos.push({ id: "codesign-mostrar", nota: "Formato thin armv7, firma ad hoc y VersionMin/VersionSDK que codesign lee del binario.", cmd: ["codesign", "-d", "--verbose=4", exe] });
  pasos.push({ id: "otool-firmado", nota: "otool -l DESPUÉS de firmar: el mismo contrato y exactamente un LC_CODE_SIGNATURE; se compara con el binario sin firmar.", cmd: ["xcrun", "otool-classic", "-l", exe] });
  // Arranque (corrección N4d): la MISMA función de arranque.h que usa el host, ejecutada en el Mac sobre el
  // binario armv7 real, con dos desplazamientos simulados. Falla si no recupera los bytes exactos del guest.
  pasos.push({ id: "prueba-arranque", nota: "pocket_buscar_seccion sobre el ejecutable real: __pocket_js y __pocket_pak con desplazamiento = app.js.bin y app.pak; getsectdata() sin desplazar no.", cmd: ["$OUT/prueba_arranque", exe, `${N}/app.js.bin`, `${N}/app.pak`] });
  // Bundle (corrección N4c): la firma del ejecutable suelto no sella Info.plist ni recursos. compilar escribe el
  // .app (prepararApp) justo antes de «firma-bundle» y arma el .ipa (empaquetarIpa) justo después de comprobarlo.
  const app = `$OUT/paquete/${IDENTIDAD.ejecutable}.app`;
  const appExtraida = `$OUT/ipa-extraida/${rutaApp(IDENTIDAD)}`;
  pasos.push({ id: "firma-bundle", nota: "Firma ad hoc del BUNDLE: codesign reescribe la firma del ejecutable con Info.plist ligado y crea _CodeSignature/CodeResources. Sin --deep: no hay código anidado (se comprueba).", cmd: ["codesign", "--force", "--sign", "-", "--timestamp=none", app] });
  pasos.push({ id: "codesign-verificar-bundle", nota: "Validez del .app según Apple; en N4c este paso daba «code has no resources but signature indicates they must be present».", cmd: ["codesign", "--verify", "--strict", "--verbose=2", app] });
  pasos.push({ id: "codesign-mostrar-bundle", nota: "Debe decir app bundle with Mach-O thin (armv7), Info.plist entries=N y Sealed Resources version=2 (en N4c: not bound / none).", cmd: ["codesign", "-d", "--verbose=4", app] });
  pasos.push({ id: "ipa-extraer", nota: "Extrae el .ipa con la herramienta de Apple para verificar lo que de verdad contiene.", cmd: ["ditto", "-x", "-k", `$OUT/paquete/${IDENTIDAD.ejecutable}.ipa`, "$OUT/ipa-extraida"] });
  pasos.push({ id: "codesign-verificar-ipa", nota: "El .app extraído del .ipa también debe pasar codesign --verify --strict.", cmd: ["codesign", "--verify", "--strict", "--verbose=2", appExtraida] });
  // Comprobaciones tempranas (corrección N4e): N4e falló en «runtime» por un identificador fuera de su
  // #ifdef, después de compilar QuickJS y Rust. Ahora lo primero es el MISMO comando de «runtime» (mismos
  // -target armv7-apple-ios9.0, -Wall -Wextra -Werror, -include, -D, -I) con -fsyntax-only: falla en
  // segundos. prueba_arranque.c no depende de nada y se compila también al principio.
  const rt = pasos.find((p) => p.id === "runtime")!;
  const i = rt.cmd.indexOf("-c");
  const sintaxis = [...rt.cmd.slice(0, i), "-fsyntax-only", rt.cmd[i + 1]!];
  pasos.unshift(
    { id: "runtime-sintaxis", nota: "host.c + runtime.c + arranque.h con exactamente los flags ARMv7/iOS 9 de «runtime» y -fsyntax-only; -Werror se mantiene.", cmd: sintaxis },
    { id: "prueba-arranque-compilar", nota: "Compila nativo/ipad2-ios9/pruebas/prueba_arranque.c para el Mac (no para el iPad); se ejecuta tras el enlace.", cmd: ["xcrun", "clang", "-std=c11", "-Wall", "-Wextra", "-Werror", "-O1", "$FORK/pruebas/prueba_arranque.c", "-o", "$OUT/prueba_arranque"] },
  );
  return pasos;
}

export function sustituir(texto: string, valores: Record<string, string>): string {
  return texto.replace(/\$[A-Z_]+/g, (v) => (v in valores ? valores[v]! : v));
}

export function planComoTexto(pasos: Paso[]): string {
  const q = (a: string) => (/^[A-Za-z0-9_./=:,+@%-]+$/.test(a) ? a : `'${a.replace(/'/g, "'\\''")}'`);
  return pasos.map((p) => {
    const env = Object.entries(p.env ?? {}).map(([k, v]) => `${k}=${q(v)}`).join(" ");
    return `# ${p.id}: ${p.nota}\n${p.cwd ? `(cd ${q(p.cwd)} && ` : ""}${env ? env + " " : ""}${p.cmd.map(q).join(" ")}${p.cwd ? ")" : ""}\n`;
  }).join("\n");
}

/** Pasos que funcionan en cualquier sistema: entradas reales del .pocket y cabecera del perfil. */
export async function prepararEntradas(o: Opciones) {
  const cabeza = Bun.spawnSync(["git", "-C", o.upstream, "rev-parse", "HEAD"], { stdout: "pipe", stderr: "pipe" }).stdout.toString().trim();
  if (cabeza !== BASE_UPSTREAM) throw new Error(`el upstream está en ${cabeza || "(desconocido)"}, se requiere ${BASE_UPSTREAM}`);
  const { readPocketProfile, hashPocketProfile } = await import(join(o.upstream, "framework/src/profile.ts"));
  const { prepareApplication } = await import(join(o.upstream, "tools/build/inputs.ts"));
  const { extractHostBuildInputs } = await import(join(o.upstream, "framework/src/manifest/host-build-inputs.ts"));
  const { planProfileDocument } = await import(join(o.upstream, "framework/src/manifest/plan.ts"));
  const { writeHostProfileHeader } = await import(join(o.upstream, "tools/host-profile.ts"));
  const { POCKET_BINDING_GENERATION } = await import(join(o.upstream, "contracts/spec/binding-generation.ts"));
  const perfil = readPocketProfile(PERFIL);
  const profileHash = hashPocketProfile(perfil);
  const app = prepareApplication({ profile: perfil, profileHash, hostAbi: POCKET_BINDING_GENERATION, dependencies: [] }, o.pocket, o.out);
  const inputs = extractHostBuildInputs(app.plan, { expectedTarget: PERFIL_ID, expectedProfileHash: profileHash });
  const v = inputs.viewport;
  if (v.logical[0] !== 1024 || v.logical[1] !== 768 || v.rasterDensity !== 1) throw new Error(`el plan pide ${v.logical.join("x")} @${v.rasterDensity}`);
  const native = join(o.out, "native");
  mkdirSync(native, { recursive: true });
  const cabecera = writeHostProfileHeader(native, planProfileDocument(inputs.profile));
  const js = readFileSync(app.jsPath);
  writeFileSync(join(native, "app.js.bin"), Buffer.concat([js, Buffer.from([0])]));
  cpSync(app.pakPath, join(native, "app.pak"));
  return { app, inputs, cabecera, hostAbi: POCKET_BINDING_GENERATION as number, features: app.plan.features as Record<string, boolean>, profileHash };
}

/** Informe de símbolos: indefinidos que no se definen dentro del enlace y quién los exporta en el SDK. */
export function informeSimbolos(indefinidos: string, definidos: string, documentos: DocumentoTbd[], enlazadas: string[]) {
  const lineas = (t: string) => new Set(t.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.endsWith(":")));
  const def = lineas(definidos);
  const externos = [...lineas(indefinidos)].filter((s) => !def.has(s)).sort();
  const res = resolverSimbolos(externos, enlazadas, documentos);
  const porBiblioteca: Record<string, string[]> = {};
  const sinResolver: string[] = [];
  for (const [s, b] of res) {
    if (b) (porBiblioteca[b] ??= []).push(s);
    else sinResolver.push(s);
  }
  const host = Object.entries(SIMBOLOS_HOST.enlace).flatMap(([, ss]) => ss as readonly string[]);
  return {
    externos: externos.length,
    porBiblioteca,
    sinResolver,
    soloEnLibgcc: porBiblioteca["/usr/lib/libgcc_s.1.dylib"] ?? [],
    simbolosHostAusentes: host.filter((s) => !externos.includes(s) && !def.has(s)),
    reexportsSinDocumento: reexportsSinDocumento(enlazadas, documentos),
  };
}

/** Versiones mínimas que declaran los objetos (salida de `otool -l` sobre un .o o un .a). */
export function versionesMinimasObjetos(otool: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const b of otool.replace(/\r\n/g, "\n").split(/\n(?=Load command \d+)/)) {
    let v: string | undefined;
    if (/cmd LC_VERSION_MIN_IPHONEOS\b/.test(b)) v = /\n\s*version (\S+)/.exec(b)?.[1];
    else if (/cmd LC_BUILD_VERSION\b/.test(b)) v = /\n\s*minos (\S+)/.exec(b)?.[1];
    if (v) out[v] = (out[v] ?? 0) + 1;
  }
  return out;
}

export function compararVersion(a: string, b: string): number {
  const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/** Informe del núcleo Rust: deployment target real y símbolos externos contra los TBD del SDK 9.3. */
export function informeRust(entrada: { nmRust: string; nmDefinidos: string; otoolRust: string; rustcDeploymentTarget: string | null; pedido: string }, documentos: DocumentoTbd[], enlazadas: string[]) {
  const s = informeSimbolos(entrada.nmRust, entrada.nmDefinidos, documentos, enlazadas);
  const versiones = versionesMinimasObjetos(entrada.otoolRust);
  return {
    deploymentTargetPedido: entrada.pedido,
    rustcInforma: entrada.rustcDeploymentTarget,
    versionesEnObjetos: versiones,
    objetosPorEncimaDelPedido: Object.keys(versiones).filter((v) => compararVersion(v, entrada.pedido) > 0).sort(),
    externosNoDefinidosEnElEnlace: s.externos,
    porBiblioteca: s.porBiblioteca,
    sinResolverEnSdk93: s.sinResolver,
    alcance: "Resolver contra el SDK 9.3 prueba que cada función que Rust pide existe en iOS 9.3 (y por tanto en 9.3.5). NO prueba que el código que LLVM generó para iOS 10.0 sea idéntico al de 9.0 ni que arranque en el iPad.",
  };
}

/** Rutas de búsqueda que imprime `ld -v` (stderr). null si la salida no trae esa sección. */
export function rutasDeBusqueda(stderr: string): { bibliotecas: string[]; frameworks: string[] } | null {
  const lineas = stderr.replace(/\r\n/g, "\n").split("\n");
  const seccion = (titulo: string) => {
    const i = lineas.findIndex((l) => l.trim() === titulo);
    if (i < 0) return null;
    const out: string[] = [];
    for (let j = i + 1; j < lineas.length && /^\s+\S/.test(lineas[j]!) && !lineas[j]!.trim().endsWith(" paths:"); j++) out.push(lineas[j]!.trim());
    return out;
  };
  const b = seccion("Library search paths:"), f = seccion("Framework search paths:");
  return b && f ? { bibliotecas: b, frameworks: f } : null;
}

const normalizar = (p: string) => p.normalize("NFC").replace(/\/+$/, "");
const dentro = (p: string, raiz: string) => { const a = normalizar(p), r = normalizar(raiz); return a === r || a.startsWith(r + "/"); };

/**
 * Comprueba con la salida real de `ld -v -t` que el enlace solo buscó y cargó dentro del SDK 9.3 (más los
 * objetos propios de $OUT). Normaliza a NFC porque macOS puede devolver rutas en NFD («integración»).
 */
export function comprobarRutasEnlace(stderr: string, traza: string, raices: { sdk: readonly string[]; propios: readonly string[] }) {
  const errores: string[] = [];
  const rutas = rutasDeBusqueda(stderr);
  if (!rutas) errores.push("ld -v no imprimió «Library search paths:» y «Framework search paths:»: no se puede demostrar de dónde enlazó");
  const enSdk = (p: string) => raices.sdk.some((r) => dentro(p, r));
  for (const p of rutas?.bibliotecas ?? []) if (!enSdk(p)) errores.push(`ruta de bibliotecas fuera del SDK: ${p}`);
  for (const p of rutas?.frameworks ?? []) if (!enSdk(p)) errores.push(`ruta de frameworks fuera del SDK: ${p}`);
  if (rutas && (!rutas.bibliotecas.length || !rutas.frameworks.length)) errores.push("ld no tenía rutas de búsqueda dentro del SDK");
  const deBusqueda = new Set([...(rutas?.bibliotecas ?? []), ...(rutas?.frameworks ?? [])].map(normalizar));
  const cargados = [...new Set(traza.replace(/\r\n/g, "\n").split("\n").map((l) => l.trim()).filter((l) => l.startsWith("/")).map((l) => l.replace(/\([^()]*\)$/, "")))].filter((p) => !deBusqueda.has(normalizar(p)));
  const delSdk = cargados.filter(enSdk).sort();
  for (const p of cargados) if (!enSdk(p) && !raices.propios.some((r) => dentro(p, r))) errores.push(`ld cargó un archivo fuera del SDK y de $OUT: ${p}`);
  if (!delSdk.some((p) => /\/usr\/lib\/libSystem(\.B)?\.(tbd|dylib)$/.test(p))) errores.push("la traza de ld no muestra libSystem cargado desde el SDK");
  return { errores, rutasDeBusqueda: rutas, cargadosDelSdk: delSdk, archivosCargados: cargados.length };
}

const INSTALL_NAMES: Record<string, string> = {
  "usr/lib/libSystem.tbd": "/usr/lib/libSystem.B.dylib",
  "usr/lib/libobjc.tbd": "/usr/lib/libobjc.A.dylib",
  "usr/lib/libgcc_s.1.tbd": "/usr/lib/libgcc_s.1.dylib",
  "System/Library/Frameworks/UIKit.framework/UIKit.tbd": "/System/Library/Frameworks/UIKit.framework/UIKit",
  "System/Library/Frameworks/Foundation.framework/Foundation.tbd": "/System/Library/Frameworks/Foundation.framework/Foundation",
  "System/Library/Frameworks/CoreGraphics.framework/CoreGraphics.tbd": "/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics",
  "System/Library/Frameworks/OpenGLES.framework/OpenGLES.tbd": "/System/Library/Frameworks/OpenGLES.framework/OpenGLES",
};

/** Lee los .tbd del SDK: los 7 del manifiesto y los de usr/lib/system/ que libSystem reexporta. */
function documentosSdk(sdk: string): DocumentoTbd[] {
  const docs: DocumentoTbd[] = [];
  for (const r of SYSROOT_REQUERIDO) docs.push(...leerTbd(readFileSync(join(sdk, r), "utf8")));
  const sistema = join(sdk, "usr/lib/system");
  if (existsSync(sistema)) for (const n of readdirSync(sistema).filter((x) => x.endsWith(".tbd")).sort()) docs.push(...leerTbd(readFileSync(join(sistema, n), "utf8")));
  return docs;
}

function ejecutarCompleto(cmd: string[], opciones: { cwd?: string; env?: Record<string, string> } = {}): { salida: string; err: string } {
  const r = Bun.spawnSync(cmd, { cwd: opciones.cwd, env: { ...process.env, ...opciones.env }, stdout: "pipe", stderr: "pipe" });
  const err = r.stderr.toString();
  if (err.trim()) console.error(err.trimEnd()); // los avisos del compilador y del enlazador se muestran, no se ocultan
  if (!r.success) throw new Error(`falló (${r.exitCode}): ${cmd.join(" ")}`);
  return { salida: r.stdout.toString(), err };
}
const ejecutar = (cmd: string[], opciones: { cwd?: string; env?: Record<string, string> } = {}) => ejecutarCompleto(cmd, opciones).salida;

async function compilar(o: Opciones) {
  if (process.platform !== "darwin") throw new Error("compilar solo funciona en macOS (xcrun, ld-classic, codesign)");
  if (!o.sdk || !o.quickjs) throw new Error("compilar necesita --sdk y --quickjs");
  const tc = JSON.parse(readFileSync(TOOLCHAIN, "utf8"));
  const v = validarManifiestoSdk(tc);
  if (v.errores.length) throw new Error(`toolchain.json no es válido:\n- ${v.errores.join("\n- ")}`);
  for (const p of v.pendientes) console.warn(`[pendiente] ${p}`);
  // 1. Insumos: hashes del SDK contra el manifiesto medido.
  const ajustes = readFileSync(join(o.sdk, "SDKSettings.plist"));
  if (sha256(ajustes) !== tc.sdk.sdkSettingsSha256) throw new Error("SDKSettings.plist no coincide con el manifiesto");
  for (const r of SYSROOT_REQUERIDO) {
    if (sha256(readFileSync(join(o.sdk, r))) !== tc.compiler.sysrootFiles[r].sha256) throw new Error(`${r} no coincide con el manifiesto`);
  }
  const version = readFileSync(join(o.quickjs, "libquickjs-sys/embed/quickjs/VERSION"), "utf8").trim();
  if (version !== tc.compiler.quickJsVersion) throw new Error(`QuickJS ${version}; se espera ${tc.compiler.quickJsVersion}`);
  const rev = ejecutar(["git", "-C", o.quickjs, "rev-parse", "HEAD"]).trim();
  if (rev !== tc.compiler.quickJsRevision) throw new Error(`quickjs-rs en ${rev}; se espera ${tc.compiler.quickJsRevision}`);
  // Los TBD del SDK se leen AL PRINCIPIO: en N4 un error de este lector apareció después de compilar todo.
  const docs = documentosSdk(o.sdk);
  const archsExtra = [...new Set(docs.flatMap((d) => d.archsSoloEnExports))].sort();
  console.log(`TBD del SDK: ${docs.length} documentos leídos${archsExtra.length ? `; secciones de exports ignoradas por no estar en archs: ${archsExtra.join(", ")}` : ""}`);
  const enlazadas = Object.values(INSTALL_NAMES).filter((n) => tc.compiler.libgccS.enlazar || !n.includes("libgcc"));
  // 2. Entradas del paquete.
  rmSync(join(o.out, "native"), { recursive: true, force: true });
  const e = await prepararEntradas(o);
  mkdirSync(join(o.out, "native/sign"), { recursive: true });
  // 3. Identidad del build: hash de todas las entradas de texto/datos y del manifiesto.
  const entradasId = [TOOLCHAIN, join(FORK, "host.c"), join(FORK, "runtime.c"), join(FORK, "arranque.h"), import.meta.path, e.app.planPath, join(o.out, "native/app.js.bin"), join(o.out, "native/app.pak"), e.cabecera,
    join(o.upstream, "programs/ipodtouch4/libc.c"), join(o.upstream, "programs/ipodtouch4/contact_latch.h"), join(o.upstream, "tools/build/toolchains/ios/armv7-apple-ios.json")];
  const h = createHash("sha256");
  for (const p of entradasId) { const b = readFileSync(p); h.update(`${relative(RAIZ, p).replace(/\\/g, "/")}:${b.length}:`); h.update(b); }
  const buildId = h.digest("hex").slice(0, 32);
  // 4. Herramientas.
  const rustup = Bun.which("rustup");
  if (!rustup) throw new Error("rustup no está disponible");
  const valores: Record<string, string> = {
    $UPSTREAM: o.upstream, $FORK: FORK, $SDK: o.sdk, $QUICKJS: o.quickjs, $OUT: o.out, $CARGO_HOME: o.cargoHome, $BUILD_ID: buildId,
    $MACOS_SDK: ejecutar(["xcrun", "--sdk", "macosx", "--show-sdk-path"]).trim(),
    $CLANG: ejecutar(["xcrun", "--find", "clang"]).trim(),
    $LD: ejecutar(["xcrun", "--find", "ld-classic"]).trim(),
    $CARGO: ejecutar([rustup, "which", "--toolchain", tc.compiler.rustToolchain, "cargo"]).trim(),
    $RUSTC: ejecutar([rustup, "which", "--toolchain", tc.compiler.rustToolchain, "rustc"]).trim(),
  };
  const pasos = planDeComandos(tc, { features: e.features, hostAbi: e.hostAbi, offline: o.offline });
  writeFileSync(join(o.out, "comandos-ejecutados.sh"), planComoTexto(pasos.map((p) => ({ ...p, cmd: p.cmd.map((a) => sustituir(a, valores)), cwd: p.cwd && sustituir(p.cwd, valores), env: p.env && Object.fromEntries(Object.entries(p.env).map(([k, x]) => [k, sustituir(x, valores)])) }))));
  const salidas: Record<string, string> = {};
  const stderrs: Record<string, string> = {};
  const exe = join(o.out, "native/sign", IDENTIDAD.ejecutable);
  const dec = decisiones(tc);
  const xOtool = { versionMin: tc.compiler.minimumVersion, sdk: tc.compiler.sdkVersion, entrada: dec.entrada };
  let sinFirmar: Uint8Array | null = null;
  const parar = (titulo: string, errores: string[]) => { if (errores.length) throw new Error(`${titulo}:\n- ${errores.join("\n- ")}`); };
  let rust: ReturnType<typeof informeRust> | null = null;
  const dirPaquete = join(o.out, "paquete");
  const app = join(dirPaquete, `${IDENTIDAD.ejecutable}.app`);
  const extraida = join(o.out, "ipa-extraida");
  let paquete: Paquete | null = null;
  const compatibilidad = () => ({
    minimoDelBinario: tc.compiler.minimumVersion,
    objetosRust: rust?.versionesEnObjetos ?? null,
    rustcInforma: rust?.rustcInforma ?? null,
    nota: "El binario declara iOS 9.0, pero rustc compiló el núcleo Rust para su propio mínimo (10.0). La compatibilidad con iOS 9.3.5 NO está demostrada: falta ejecutarlo en el iPad.",
  });
  for (const p of pasos) {
    console.log(`== ${p.id}`);
    if (p.id === "firma-bundle") {
      // Fase 1 del empaquetado: el .app sin firma de bundle, con el ejecutable ya comprobado.
      rmSync(dirPaquete, { recursive: true, force: true });
      prepararApp({ ejecutable: exe, pocket: o.pocket, salida: dirPaquete, identidad: IDENTIDAD, decisiones: dec, buildId, hostAbi: e.hostAbi, compatibilidad: compatibilidad() });
    }
    if (p.id === "ipa-extraer") rmSync(extraida, { recursive: true, force: true });
    const cmd = p.cmd.map((a) => sustituir(a, valores));
    const env = p.env && Object.fromEntries(Object.entries(p.env).map(([k, x]) => [k, sustituir(x, valores)]));
    if (p.id === "enlace") {
      // Antes de enlazar: informes contra los TBD reales del SDK (informativos; ld decide).
      const informe = informeSimbolos(salidas["nm-indefinidos"]!, salidas["nm-definidos"]!, docs, enlazadas);
      writeFileSync(join(o.out, "informe-simbolos.json"), JSON.stringify({ ...informe, archsSoloEnExportsIgnoradas: archsExtra }, null, 2) + "\n");
      console.log(`símbolos externos: ${informe.externos}; sin resolver según los TBD: ${informe.sinResolver.length}`);
      const dt = salidas["rust-deployment-target"]?.trim().match(/=\s*(\S+)$/)?.[1] ?? null;
      rust = informeRust({ nmRust: salidas["nm-rust-indefinidos"]!, nmDefinidos: salidas["nm-definidos"]!, otoolRust: salidas["otool-rust"]!, rustcDeploymentTarget: dt, pedido: tc.compiler.minimumVersion }, docs, enlazadas);
      writeFileSync(join(o.out, "informe-rust.json"), JSON.stringify(rust, null, 2) + "\n");
      console.log(`Rust: versiones en objetos ${JSON.stringify(rust.versionesEnObjetos)}; externos sin resolver en el SDK 9.3: ${rust.sinResolverEnSdk93.length}`);
    }
    try {
      const r = ejecutarCompleto(cmd, { cwd: p.cwd && sustituir(p.cwd, valores), env });
      salidas[p.id] = r.salida;
      stderrs[p.id] = r.err;
    } catch (err) {
      if (!p.opcional) throw err;
      console.warn(`[diagnóstico fallido, el build sigue] ${p.id}: ${(err as Error).message}`);
      salidas[p.id] = "";
    }
    if (p.id.startsWith("nm-") || p.id.startsWith("otool") || p.id === "rust-deployment-target") writeFileSync(join(o.out, `${p.id}.txt`), salidas[p.id]!);
    if (p.id === "otool-sin-firmar") {
      sinFirmar = new Uint8Array(readFileSync(exe));
      writeFileSync(join(o.out, "sin-firmar.sha256"), `${sha256(sinFirmar)}  ${IDENTIDAD.ejecutable}\n`);
      parar("binario sin firmar fuera de contrato", [...comprobarEjecutable(sinFirmar, expectativas(dec, false)), ...comprobarOtoolL(salidas[p.id]!, { ...xOtool, firmado: false }), ...contrastarOtoolConBytes(salidas[p.id]!, sinFirmar)]);
    }
    if (p.id === "prueba-arranque") {
      writeFileSync(join(o.out, "prueba-arranque.txt"), salidas[p.id]!);
      if (!/prueba_arranque: todo OK/.test(salidas[p.id]!)) throw new Error("prueba-arranque no confirmó la lectura de secciones");
    }
    if (p.id.startsWith("codesign-")) writeFileSync(join(o.out, `${p.id}.txt`), salidas[p.id]! + stderrs[p.id]!);
    if (p.id === "codesign-mostrar") parar("codesign -d no confirma la firma esperada", comprobarCodesignDv(stderrs[p.id]! + "\n" + salidas[p.id]!, xOtool));
    if (p.id === "codesign-mostrar-bundle") {
      const dv = stderrs[p.id]! + "\n" + salidas[p.id]!;
      parar("codesign -d del .app no muestra un bundle firmado", [...comprobarCodesignDvBundle(dv, { identificador: IDENTIDAD.id }), ...comprobarCodesignDv(dv.replace("Format=app bundle with Mach-O thin (armv7)", "Format=Mach-O thin (armv7)"), xOtool)]);
      // Comprobación propia de los bytes del .app firmado, y que la firma del bundle tampoco tocó el código.
      const archivos = leerApp(app);
      parar("el .app firmado no pasa la comprobación propia", [...comprobarAppFirmada(archivos, IDENTIDAD, dec), ...compararAntesYDespuesDeFirmar(sinFirmar!, archivos.get(IDENTIDAD.ejecutable)!)]);
      // Fase 2: el .ipa con el .app firmado tal cual (empaquetarIpa lo relee y lo vuelve a comprobar).
      paquete = empaquetarIpa({ app, salida: dirPaquete, identidad: IDENTIDAD, decisiones: dec });
      console.log(`bundle: Info.plist y CodeResources ligados; .ipa ${paquete.ipaSha256}`);
    }
    if (p.id === "ipa-extraer") {
      const deDitto = leerApp(join(extraida, rutaApp(IDENTIDAD)));
      const enDisco = leerApp(app);
      const distintos = [...new Set([...deDitto.keys(), ...enDisco.keys()])].filter((n) => !deDitto.has(n) || !enDisco.has(n) || sha256(deDitto.get(n)!) !== sha256(enDisco.get(n)!));
      parar("ditto no extrajo del .ipa exactamente el .app firmado", [...distintos.map((n) => `difiere ${n}`), ...comprobarAppFirmada(deDitto, IDENTIDAD, dec)]);
    }
    if (p.id === "otool-firmado") {
      const firmado = new Uint8Array(readFileSync(exe));
      const comparacion = compararAntesYDespuesDeFirmar(sinFirmar!, firmado);
      writeFileSync(join(o.out, "firma-comparacion.json"), JSON.stringify({ sinFirmarSha256: sha256(sinFirmar!), firmadoSha256: sha256(firmado), errores: comparacion }, null, 2) + "\n");
      parar("binario firmado fuera de contrato", [...comprobarEjecutable(firmado, expectativas(dec, true)), ...comprobarOtoolL(salidas[p.id]!, { ...xOtool, firmado: true }), ...contrastarOtoolConBytes(salidas[p.id]!, firmado), ...comparacion]);
      console.log("firma: codesign --verify OK; otool y bytes coinciden; la firma solo añadió LC_CODE_SIGNATURE");
    }
    if (p.id === "enlace") {
      writeFileSync(join(o.out, "enlace-v.txt"), stderrs.enlace!);
      writeFileSync(join(o.out, "enlace-traza.txt"), salidas.enlace!);
      // -t escribe en stdout; se mira también stderr por si esta versión de ld lo manda allí.
      const rutas = comprobarRutasEnlace(stderrs.enlace!, salidas.enlace! + "\n" + stderrs.enlace!, { sdk: [...new Set([o.sdk, realpathSync(o.sdk)])], propios: [...new Set([o.out, realpathSync(o.out)])] });
      writeFileSync(join(o.out, "enlace-rutas.json"), JSON.stringify(rutas, null, 2) + "\n");
      if (rutas.errores.length) throw new Error(`el enlace no salió solo del SDK 9.3:\n- ${rutas.errores.join("\n- ")}`);
      console.log(`enlace: ${rutas.archivosCargados} archivos cargados, ${rutas.cargadosDelSdk.length} del SDK, ninguno del Mac`);
    }
  }
  if (!sinFirmar || !("otool-firmado" in salidas)) throw new Error("el plan no pasó por otool-sin-firmar y otool-firmado");
  if (!paquete || !("codesign-verificar-ipa" in salidas)) throw new Error("el plan no pasó por la firma del bundle y la verificación del .ipa");
  const pq: Paquete = paquete;
  const resumen = {
    buildId,
    ejecutableSueltoSha256: sha256(readFileSync(exe)),
    ejecutableEnBundleSha256: pq.ejecutableSha256,
    codeResourcesSha256: pq.codeResourcesSha256,
    ipa: relative(o.out, pq.ipa), ipaSha256: pq.ipaSha256, entradasIpa: pq.entradas,
    verificado: ["codesign --verify --strict del ejecutable suelto", "codesign --verify --strict del .app", "codesign --verify --strict del .app extraído con ditto", "firma.ts: páginas, Info.plist (slot 1) y CodeResources (slot 3) en .app e .ipa"],
    upstream: BASE_UPSTREAM, pendientes: v.pendientes, compatibilidad: compatibilidad(), ejecutadoEnDispositivo: false, instalacion: "NO soportada",
  };
  writeFileSync(join(o.out, "resumen.json"), JSON.stringify(resumen, null, 2) + "\n");
  console.log(JSON.stringify(resumen, null, 2));
}

async function plan(o: Opciones) {
  const tc = JSON.parse(readFileSync(TOOLCHAIN, "utf8"));
  const v = validarManifiestoSdk(tc);
  if (v.errores.length) throw new Error(`toolchain.json no es válido:\n- ${v.errores.join("\n- ")}`);
  const e = await prepararEntradas(o);
  const pasos = planDeComandos(tc, { features: e.features, hostAbi: e.hostAbi, offline: o.offline });
  const texto = `# Plan de construcción nativa ipad2-ios9 (NO ejecutado). Base upstream ${BASE_UPSTREAM}.\n# Variables: ${VARIABLES.join(" ")}\n\n${planComoTexto(pasos)}`;
  writeFileSync(join(o.out, "plan-comandos.sh"), texto);
  const entradas = {
    pocketSha256: sha256(readFileSync(o.pocket)),
    planSha256: sha256(readFileSync(e.app.planPath)),
    jsBinSha256: sha256(readFileSync(join(o.out, "native/app.js.bin"))),
    pakSha256: sha256(readFileSync(join(o.out, "native/app.pak"))),
    cabeceraPerfilSha256: sha256(readFileSync(e.cabecera)),
    profileHash: e.profileHash,
    hostAbi: e.hostAbi,
    features: e.features,
    viewport: e.inputs.viewport,
    pendientes: v.pendientes,
  };
  writeFileSync(join(o.out, "entradas.json"), JSON.stringify(entradas, null, 2) + "\n");
  console.log(`plan: ${join(o.out, "plan-comandos.sh")} (${pasos.length} pasos, no ejecutados)`);
  console.log(JSON.stringify(entradas, null, 2));
}

if (import.meta.main) {
  const [orden, ...resto] = Bun.argv.slice(2);
  const o = leerOpciones(resto);
  mkdirSync(o.out, { recursive: true });
  try {
    if (orden === "plan") await plan(o);
    else if (orden === "compilar") await compilar(o);
    else throw new Error("uso: ipad2-ios9.ts plan|compilar [opciones]");
  } catch (err) {
    console.error((err as Error).message);
    process.exit(1);
  }
}
