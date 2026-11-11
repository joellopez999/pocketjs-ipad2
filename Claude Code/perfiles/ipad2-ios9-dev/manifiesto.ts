// Validador del manifiesto de toolchain iOS 9.3.5 y generador determinista de stubs TAPI.
// Regla del encargo: no hay hashes inventados. Un manifiesto solo es válido si cada hash
// procede de un insumo real verificado y el manifiesto ha sido revisado. Los placeholders,
// los hashes triviales y los hashes copiados del perfil iOS 6 se rechazan.
import { DISPOSITIVOS, IOS_OBJETIVO } from "./contrato.ts";

export const SYSROOT_REQUERIDO = [
  "usr/lib/libSystem.tbd",
  "usr/lib/libobjc.tbd",
  "usr/lib/libgcc_s.1.tbd",
  "System/Library/Frameworks/UIKit.framework/UIKit.tbd",
  "System/Library/Frameworks/Foundation.framework/Foundation.tbd",
  "System/Library/Frameworks/CoreGraphics.framework/CoreGraphics.tbd",
  "System/Library/Frameworks/OpenGLES.framework/OpenGLES.tbd",
] as const;

/** SHA-256 del archivo vacío: indica que se hasheó algo inexistente. */
const SHA_VACIO = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

const HEX64 = /^[0-9a-f]{64}$/;

export function hashAceptable(h: unknown): string | null {
  if (typeof h !== "string") return "falta (null o no es texto)";
  if (!HEX64.test(h)) return "no es un SHA-256 hexadecimal en minúsculas";
  if (/^(.)\1{63}$/.test(h) || /^(0123456789abcdef){4}$/.test(h)) return "es un placeholder trivial";
  if (h === SHA_VACIO) return "es el SHA-256 de un archivo vacío";
  return null;
}

export interface ManifiestoIos6 {
  compiler: { sysrootFiles: Record<string, string> };
  firmware: { sharedCacheLinkIdentitySha256: string };
}

/** Devuelve la lista de errores; un manifiesto es válido solo si la lista está vacía. */
export function validarManifiesto(m: any, ios6?: ManifiestoIos6): string[] {
  const e: string[] = [];
  const hashesIos6 = new Set<string>(ios6 ? [...Object.values(ios6.compiler.sysrootFiles), ios6.firmware.sharedCacheLinkIdentitySha256] : []);
  const revisar = (ruta: string, h: unknown) => {
    const p = hashAceptable(h);
    if (p) e.push(`${ruta}: ${p}`);
    else if (hashesIos6.has(h as string)) e.push(`${ruta}: es un hash del perfil iOS 6.1.6; no vale para iOS 9.3.5`);
  };
  if (m?.schemaVersion !== 1) e.push("schemaVersion debe ser 1");
  const tipo = m?.origen?.tipo;
  if (tipo !== "apple-xcode-sdk" && tipo !== "cache-propio-ipad") e.push("origen.tipo debe ser apple-xcode-sdk o cache-propio-ipad");
  if (tipo === "apple-xcode-sdk") {
    const o = m.origen["apple-xcode-sdk"] ?? {};
    if (typeof o.xcode !== "string" || !/^\d+\.\d+(\.\d+)?$/.test(o.xcode)) e.push("origen.apple-xcode-sdk.xcode: versión de Xcode requerida");
    if (typeof o.descargaOficial !== "string" || !o.descargaOficial.startsWith("https://developer.apple.com/")) e.push("origen.apple-xcode-sdk.descargaOficial: debe ser developer.apple.com (no espejos)");
    revisar("origen.apple-xcode-sdk.archivoXipSha256", o.archivoXipSha256);
  }
  if (tipo === "cache-propio-ipad") {
    const f = m.firmware ?? {};
    if (!DISPOSITIVOS.includes(f.productType)) e.push(`firmware.productType debe ser uno de ${DISPOSITIVOS.join(", ")}`);
    if (typeof f.buildVersion !== "string" || !/^\d{2}[A-Z]\d{1,4}[a-z]?$/.test(f.buildVersion)) e.push("firmware.buildVersion: leer ProductBuildVersion de SystemVersion.plist");
    revisar("firmware.systemVersionPlistSha256", f.systemVersionPlistSha256);
    revisar("firmware.sharedCacheLinkIdentitySha256", f.sharedCacheLinkIdentitySha256);
    if (typeof m.origen["cache-propio-ipad"]?.copiaAportadaPor !== "string") e.push("origen.cache-propio-ipad.copiaAportadaPor: quién aportó la copia");
  }
  if (m?.firmware?.productVersion !== IOS_OBJETIVO) e.push(`firmware.productVersion debe ser ${IOS_OBJETIVO}`);
  const sys = m?.compiler?.sysrootFiles ?? {};
  for (const r of SYSROOT_REQUERIDO) revisar(`compiler.sysrootFiles.${r}`, sys[r]);
  for (const r of Object.keys(sys)) if (!(SYSROOT_REQUERIDO as readonly string[]).includes(r)) e.push(`compiler.sysrootFiles: archivo no previsto ${r}`);
  if (m?.compiler?.minimumVersion !== "6.0" && m?.compiler?.minimumVersion !== "9.0") e.push("compiler.minimumVersion: decidir 6.0 o 9.0 (ver informe)");
  if (m?.compiler?.linker !== "ld-classic") e.push("compiler.linker debe ser ld-classic");
  if (typeof m?.compiler?.csu?.necesario !== "boolean") e.push("compiler.csu.necesario: decidir true/false tras probar LC_MAIN");
  if (!/^[0-9a-f]{40}$/.test(m?.extractor?.revision ?? "") && tipo === "cache-propio-ipad") e.push("extractor.revision: SHA de commit de 40 hex");
  const rev = m?.revision ?? {};
  for (const k of ["generadoPor", "revisadoPor", "fecha"]) if (typeof rev[k] !== "string" || !rev[k].trim()) e.push(`revision.${k}: requerido`);
  if (rev.generadoPor && rev.generadoPor === rev.revisadoPor) e.push("revision: quien revisa no puede ser quien generó");
  return e;
}

/**
 * Stub TAPI en el mismo formato que writeTextStub del upstream (tools/ios6-setup.ts:96-110):
 * tbd-version 4, target armv7-ios, símbolos ordenados y sin duplicados. Determinista: la salida
 * depende solo del conjunto de símbolos y del install-name.
 */
export function generarTbd(installName: string, simbolos: Iterable<string>): string {
  const lista = [...new Set(simbolos)].sort();
  return [
    "--- !tapi-tbd",
    "tbd-version: 4",
    "targets: [ armv7-ios ]",
    `install-name: ${JSON.stringify(installName)}`,
    "exports:",
    "  - targets: [ armv7-ios ]",
    `    symbols: [ ${lista.map((s) => JSON.stringify(s)).join(", ")} ]`,
    "...",
    "",
  ].join("\n");
}

/** Símbolos que el host importa o busca con dlsym (grep de programs/ipodtouch4 en fddc5f3; el fork ipad2-ios9
 * ya no importa _getsectdata: localiza el guest desde _mh_execute_header, que define el enlazador, N4d). */
export const SIMBOLOS_HOST = {
  enlace: {
    "/usr/lib/libobjc.A.dylib": ["_objc_allocateClassPair", "_objc_getClass", "_objc_msgSend", "_objc_msgSend_stret", "_objc_registerClassPair", "_object_getClass", "_sel_registerName", "_class_addMethod"],
    "/System/Library/Frameworks/UIKit.framework/UIKit": ["_UIApplicationMain"],
    "/System/Library/Frameworks/Foundation.framework/Foundation": ["_NSTemporaryDirectory"],
    // CGContextSelectFont/ShowTextAtPoint: obsoletas desde iOS 7. El coordinador las encontró por texto en el
    // CoreGraphics.tbd del SDK 9.3 (Evidencia SDK/Simbolos seleccionados SDK.json); falta la auditoría por arch.
    "/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics": ["_CGContextFillRect", "_CGContextSelectFont", "_CGContextSetRGBFillColor", "_CGContextSetTextDrawingMode", "_CGContextSetTextMatrix", "_CGContextShowTextAtPoint"],
    "/System/Library/Frameworks/OpenGLES.framework/OpenGLES": ["_glReadPixels", "_glFinish"],
    "/usr/lib/libSystem.B.dylib": ["_dlsym", "_gettimeofday", "_malloc", "_free"],
  },
  // Lista parcial: el núcleo Rust, QuickJS y el backend GLES1 importan más símbolos. La lista
  // completa sale de `nm-classic -u` sobre los objetos ya compilados (fase Mac), no de un grep.
  // Csu start.s llama a _main y _exit; con LC_MAIN no haría falta.
  dlsym: {
    "/System/Library/Frameworks/UIKit.framework/UIKit": ["UIGraphicsGetCurrentContext"],
    "/System/Library/Frameworks/OpenGLES.framework/OpenGLES": ["glGenFramebuffersOES", "glBindFramebufferOES", "glGenRenderbuffersOES", "glBindRenderbufferOES", "glFramebufferRenderbufferOES", "glGetRenderbufferParameterivOES", "glCheckFramebufferStatusOES", "glDeleteFramebuffersOES", "glDeleteRenderbuffersOES", "glRenderbufferStorageOES"],
  },
  // UIViewController: la añade el fork nativo/ipad2-ios9 (controlador raíz que iOS 9 exige al terminar el arranque).
  // Fase 5 (puente HTTP): NSURLSession y afines, todas de Foundation desde iOS 7; se resuelven en tiempo de ejecución.
  // Fase 4l (giro de 180° en horizontal): UIDevice (UIKit desde iOS 2), para leer la orientación física.
  clasesObjC: ["UIWindow", "UIView", "UIViewController", "CAEAGLLayer", "CALayer", "EAGLContext", "CADisplayLink", "NSRunLoop", "NSObject", "NSString", "NSAutoreleasePool",
    "NSURLSessionConfiguration", "NSURLSession", "NSOperationQueue", "NSURL", "NSMutableURLRequest", "UIDevice"],
} as const;

/** Comprueba que un stub contiene los símbolos que el host necesita; devuelve los que faltan. */
export function simbolosFaltantes(tbd: string, requeridos: readonly string[]): string[] {
  const m = /symbols: \[ (.*) \]/.exec(tbd);
  const presentes = new Set(m ? (JSON.parse(`[${m[1]}]`) as string[]) : []);
  return requeridos.filter((s) => !presentes.has(s));
}

// ---------------------------------------------------------------------------------------------------
// v2: manifiesto con origen real (SDK iPhoneOS 9.3 extraído de Xcode_7.3.1.dmg, medido en el Mac M4).

export interface ResultadoSdk {
  /** Errores de forma o de procedencia: con alguno, el manifiesto no sirve para compilar. */
  errores: string[];
  /** Lo que falta para declararlo aprobado (p. ej. la revisión humana). No invalida la procedencia. */
  pendientes: string[];
  /** Solo true si no hay errores ni pendientes. */
  aprobado: boolean;
}

const versionNum = (v: unknown): number[] | null =>
  typeof v === "string" && /^\d+(\.\d+){0,2}$/.test(v) ? v.split(".").map(Number) : null;
const cmp = (a: number[], b: number[]) => {
  for (let i = 0; i < 3; i++) { const d = (a[i] ?? 0) - (b[i] ?? 0); if (d) return d; }
  return 0;
};

export function validarManifiestoSdk(m: any, ios6?: ManifiestoIos6): ResultadoSdk {
  const e: string[] = [];
  const p: string[] = [];
  const hashesIos6 = new Set<string>(ios6 ? [...Object.values(ios6.compiler.sysrootFiles), ios6.firmware.sharedCacheLinkIdentitySha256] : []);
  const revisar = (ruta: string, h: unknown) => {
    const x = hashAceptable(h);
    if (x) e.push(`${ruta}: ${x}`);
    else if (hashesIos6.has(h as string)) e.push(`${ruta}: es un hash del perfil iOS 6.1.6; no vale para el SDK 9.3`);
  };
  if (m?.schemaVersion !== 2) e.push("schemaVersion debe ser 2");
  const o = m?.origen ?? {};
  if (o.tipo !== "apple-xcode-sdk") e.push("origen.tipo debe ser apple-xcode-sdk");
  if (o.xcode !== "7.3.1") e.push("origen.xcode debe ser 7.3.1 (el que trae el SDK 9.3)");
  if (typeof o.descargaOficial !== "string" || !o.descargaOficial.startsWith("https://developer.apple.com/")) e.push("origen.descargaOficial: debe ser developer.apple.com (no espejos)");
  if (o.contenedor !== "dmg") e.push("origen.contenedor: Xcode 7.3.1 se distribuye en DMG");
  for (const k of Object.keys(o)) if (/xip/i.test(k)) e.push(`origen.${k}: el insumo es un DMG, no un XIP`);
  if (typeof o.archivo !== "string" || !o.archivo.endsWith(".dmg")) e.push("origen.archivo: nombre del .dmg");
  if (!Number.isSafeInteger(o.archivoBytes) || o.archivoBytes <= 0) e.push("origen.archivoBytes: entero positivo");
  revisar("origen.archivoSha256", o.archivoSha256);
  if (o.shaContrastadoConDigestOficial !== true) p.push("origen.archivoSha256 no se ha contrastado con un digest oficial de Apple (solo hdiutil verify y codesign de Xcode.app)");
  if (o.transferidoFueraDelMac !== false) e.push("origen.transferidoFueraDelMac debe ser false: el SDK no se redistribuye");

  const s = m?.sdk ?? {};
  if (s.version !== "9.3" || s.canonicalName !== "iphoneos9.3") e.push("sdk: se espera iphoneos9.3 / 9.3");
  revisar("sdk.sdkSettingsSha256", s.sdkSettingsSha256);
  const obj = m?.objetivo ?? {};
  if (obj.productVersion !== IOS_OBJETIVO) e.push(`objetivo.productVersion debe ser ${IOS_OBJETIVO}`);
  if (s.version === obj.productVersion) e.push("sdk.version y objetivo.productVersion coinciden: el SDK no es el firmware");
  if (!Array.isArray(obj.dispositivos) || obj.dispositivos.length === 0 || obj.dispositivos.some((d: unknown) => !(DISPOSITIVOS as readonly unknown[]).includes(d))) e.push("objetivo.dispositivos: solo iPad2,1-iPad2,4");
  if (m?.firmware !== undefined) e.push("firmware: este manifiesto no tiene insumo de firmware; no se rellena");

  const c = m?.compiler ?? {};
  const min = versionNum(c.minimumVersion), sdkV = versionNum(c.sdkVersion), maxD = versionNum(s.maximumDeploymentTarget), tgt = versionNum(obj.productVersion);
  if (!min || !sdkV || !maxD || !tgt) e.push("compiler.minimumVersion, compiler.sdkVersion, sdk.maximumDeploymentTarget y objetivo.productVersion deben ser versiones");
  else {
    if (cmp(min, sdkV) > 0) e.push("compiler.minimumVersion no puede superar la versión del SDK");
    if (cmp(sdkV, versionNum(s.version) ?? [0]) !== 0) e.push("compiler.sdkVersion debe ser la del SDK");
    if (cmp(min, maxD) > 0) e.push("compiler.minimumVersion supera MaximumDeploymentTarget");
    if (cmp(min, tgt) > 0) e.push("compiler.minimumVersion supera el iOS del iPad (9.3.5)");
  }
  if (c.target !== `armv7-apple-ios${c.minimumVersion}`) e.push("compiler.target debe ser armv7-apple-ios<minimumVersion>");
  if (c.linker !== "ld-classic") e.push("compiler.linker debe ser ld-classic");
  if (!Array.isArray(c.platformVersion) || c.platformVersion.join(" ") !== `ios ${c.minimumVersion} ${c.sdkVersion}`) e.push("compiler.platformVersion debe ser [ios, minimumVersion, sdkVersion]");
  if (typeof c.pie !== "boolean") e.push("compiler.pie: decidir true/false");
  if (c.entrada !== "LC_MAIN" && c.entrada !== "csu-start") e.push("compiler.entrada: LC_MAIN o csu-start");
  if (typeof c.csu?.necesario !== "boolean") e.push("compiler.csu.necesario: booleano");
  else if ((c.entrada === "LC_MAIN") === c.csu.necesario) e.push("compiler.csu.necesario contradice compiler.entrada");
  if (typeof c.libgccS?.enlazar !== "boolean") e.push("compiler.libgccS.enlazar: booleano");
  if (typeof c.crtGlobals?.enlazar !== "boolean") e.push("compiler.crtGlobals.enlazar: booleano");
  if (!/^[0-9a-f]{40}$/.test(c.quickJsRevision ?? "")) e.push("compiler.quickJsRevision: SHA de commit de 40 hex");

  const sys = c.sysrootFiles ?? {};
  for (const r of SYSROOT_REQUERIDO) {
    const f = sys[r];
    if (!f) { e.push(`compiler.sysrootFiles.${r}: falta`); continue; }
    revisar(`compiler.sysrootFiles.${r}.sha256`, f.sha256);
    if (!Number.isSafeInteger(f.bytes) || f.bytes <= 0) e.push(`compiler.sysrootFiles.${r}.bytes: entero positivo`);
    if (!Array.isArray(f.archs) || !f.archs.includes("armv7")) e.push(`compiler.sysrootFiles.${r}: no declara armv7`);
  }
  for (const r of Object.keys(sys)) if (!(SYSROOT_REQUERIDO as readonly string[]).includes(r)) e.push(`compiler.sysrootFiles: archivo no previsto ${r}`);
  const todos = [o.archivoSha256, s.sdkSettingsSha256, ...SYSROOT_REQUERIDO.map((r) => sys[r]?.sha256)];
  if (new Set(todos).size !== todos.length) e.push("hay hashes repetidos entre archivos distintos");

  const rev = m?.revision ?? {};
  if (typeof rev.medidoPor !== "string" || !rev.medidoPor.trim()) e.push("revision.medidoPor: quién midió los insumos");
  if (typeof rev.fecha !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(rev.fecha)) e.push("revision.fecha: AAAA-MM-DD");
  if (rev.revisadoPor === null || rev.revisadoPor === undefined) p.push("revision.revisadoPor: falta la revisión humana independiente");
  else if (typeof rev.revisadoPor !== "string" || !rev.revisadoPor.trim()) e.push("revision.revisadoPor: texto o null");
  else if (rev.revisadoPor === rev.medidoPor) e.push("revision: quien revisa no puede ser quien midió");
  else if (/claude/i.test(rev.revisadoPor)) e.push("revision.revisadoPor: un agente no cuenta como revisión humana");
  return { errores: e, pendientes: p, aprobado: e.length === 0 && p.length === 0 };
}
