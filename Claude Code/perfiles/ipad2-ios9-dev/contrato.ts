// Contrato del perfil independiente `ipad2-ios9-dev`: iPad 2 (iPad2,1-2,4), iOS 9.3.5, 1024x768 @1 horizontal.
//
// Lo que este módulo es: la especificación ejecutable de admisión, pantalla, Info.plist, IPA e instalación
// que tendrá que cumplir un host UIKit/GLES1.1 derivado de programs/ipodtouch4 (upstream fddc5f3).
// Lo que NO es: un host nativo, un binario ni una prueba de que algo arranque en iOS 9. Sus pruebas
// (tests/perfil-ipad2-ios9.test.ts) validan el contrato, no el runtime.

export const PERFIL_ID = "ipad2-ios9-dev";

/** Pantalla del iPad 2: panel físico vertical 768x1024 @1. La app es horizontal 1024x768. */
export const PANTALLA = {
  logico: [1024, 768] as const,
  densidad: 1,
  panel: [768, 1024] as const,
  /** Como en host.c:1375-1416: interfaz vertical fija y vista girada +90° (botón de inicio a la derecha). */
  estrategiaHorizontal: "interfaz-vertical-vista-girada" as const,
};

export const DISPOSITIVOS = ["iPad2,1", "iPad2,2", "iPad2,3", "iPad2,4"] as const;
export const IOS_OBJETIVO = "9.3.5";

export interface PlanMinimo {
  target?: { id?: unknown };
  viewport?: { logical?: unknown; physical?: unknown; rasterDensity?: unknown; presentation?: unknown };
  companions?: unknown;
}

export type Admision = { ok: true } | { ok: false; motivo: string };

/**
 * Admisión que el host nativo tendrá que aplicar al plan del .pocket. Equivale a host.c:726-735 del iPod
 * con otras dimensiones. El texto de rechazo es el que debe mostrar la ventana de error del host.
 */
export function admitirPlan(plan: PlanMinimo): Admision {
  if (plan.target?.id !== PERFIL_ID) return { ok: false, motivo: `el plan es para ${String(plan.target?.id)}, no para ${PERFIL_ID}` };
  const v = plan.viewport ?? {};
  const l = Array.isArray(v.logical) ? v.logical : [];
  if (l[0] !== PANTALLA.logico[0] || l[1] !== PANTALLA.logico[1] || v.rasterDensity !== PANTALLA.densidad) {
    return { ok: false, motivo: `el plan pide ${l.join("x")} @${String(v.rasterDensity)}; este panel es 1024x768 @1` };
  }
  if (v.presentation !== "native") return { ok: false, motivo: "presentación distinta de native" };
  if (Array.isArray(plan.companions) && plan.companions.length > 0) {
    return { ok: false, motivo: "el plan necesita servicios companion que este runtime no lleva" };
  }
  return { ok: true };
}

/** Píxeles del drawable GL que el host debe comprobar (equivale a host.c:877-878). */
export function drawableEsperado(): { ancho: number; alto: number } {
  return { ancho: PANTALLA.logico[0] * PANTALLA.densidad, alto: PANTALLA.logico[1] * PANTALLA.densidad };
}

/** Transformación de la vista: cuarto de vuelta, igual que el iPod (CGAffineTransform a,b,c,d,tx,ty). */
export function transformacionVista(): { ventana: [number, number]; vista: [number, number]; afin: [number, number, number, number, number, number] } {
  return { ventana: [768, 1024], vista: [1024, 768], afin: [0, 1, -1, 0, 0, 0] };
}

const xml = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export interface Identidad {
  readonly id: string;
  readonly titulo: string;
  readonly version: string;
  readonly ejecutable: string;
}

/** Iconos de iPad no Retina para iOS 7+ (76 px) y SpringBoard antiguo (72 px). */
export const ICONOS = [
  { archivo: "Icon-76.png", px: 76 },
  { archivo: "Icon-72.png", px: 72 },
] as const;

/** Imagen de arranque: panel vertical 768x1024 (la interfaz es vertical; el contenido se dibuja girado). */
export const IMAGEN_ARRANQUE = { archivo: "Default-Portrait~ipad.png", ancho: 768, alto: 1024 } as const;

/**
 * Info.plist determinista para iOS 9. Diferencias con tools/repack/ipod.ts:writeInfoPlist:
 * UIDeviceFamily [2] en vez de [1], MinimumOSVersion 9.0 (= LC_VERSION_MIN del binario; el iPad lleva 9.3.5), orientaciones ~ipad, iconos y arranque de iPad,
 * y UIViewControllerBasedStatusBarAppearance=false porque el host oculta la barra con
 * setStatusBarHidden: (el controlador raíz del fork nativo/ipad2-ios9 además responde
 * prefersStatusBarHidden = YES).
 */
export function infoPlist(f: Identidad): string {
  if (!/^[A-Za-z0-9.-]+$/.test(f.id)) throw new Error("id de bundle inválido");
  if (!/^[A-Za-z0-9_]+$/.test(f.ejecutable)) throw new Error("nombre de ejecutable inválido");
  const s = (k: string, v: string) => `  <key>${k}</key>\n  <string>${xml(v)}</string>\n`;
  const arr = (k: string, vs: readonly string[]) => `  <key>${k}</key>\n  <array>\n${vs.map((v) => `    <string>${xml(v)}</string>\n`).join("")}  </array>\n`;
  const si = (k: string) => `  <key>${k}</key>\n  <true/>\n`;
  const no = (k: string) => `  <key>${k}</key>\n  <false/>\n`;
  const version = /^\d+(?:\.\d+){0,2}/.exec(f.version.trim())?.[0] ?? "0";
  const vertical = ["UIInterfaceOrientationPortrait"];
  const body =
    s("CFBundleDevelopmentRegion", "es") +
    s("CFBundleDisplayName", f.titulo) +
    s("CFBundleExecutable", f.ejecutable) +
    s("CFBundleIdentifier", f.id) +
    `  <key>CFBundleIcons~ipad</key>\n  <dict>\n    <key>CFBundlePrimaryIcon</key>\n    <dict>\n      <key>CFBundleIconFiles</key>\n      <array>\n${ICONOS.map((i) => `        <string>${i.archivo}</string>\n`).join("")}      </array>\n      <key>UIPrerenderedIcon</key>\n      <true/>\n    </dict>\n  </dict>\n` +
    s("CFBundleInfoDictionaryVersion", "6.0") +
    s("CFBundleName", f.titulo) +
    s("CFBundlePackageType", "APPL") +
    s("CFBundleShortVersionString", version) +
    s("CFBundleSignature", "????") +
    arr("CFBundleSupportedPlatforms", ["iPhoneOS"]) +
    s("CFBundleVersion", version) +
    si("LSRequiresIPhoneOS") +
    s("MinimumOSVersion", "9.0") +
    `  <key>UIDeviceFamily</key>\n  <array>\n    <integer>2</integer>\n  </array>\n` +
    `  <key>UILaunchImages~ipad</key>\n  <array>\n    <dict>\n      <key>UILaunchImageMinimumOSVersion</key>\n      <string>7.0</string>\n      <key>UILaunchImageName</key>\n      <string>Default-Portrait</string>\n      <key>UILaunchImageOrientation</key>\n      <string>Portrait</string>\n      <key>UILaunchImageSize</key>\n      <string>{768, 1024}</string>\n    </dict>\n  </array>\n` +
    si("UIRequiresFullScreen") +
    si("UIStatusBarHidden") +
    arr("UISupportedInterfaceOrientations", vertical) +
    arr("UISupportedInterfaceOrientations~ipad", vertical) +
    no("UIViewControllerBasedStatusBarAppearance");
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n' +
    `<plist version="1.0">\n<dict>\n${body}</dict>\n</plist>\n`;
}

/** Nombre del bundle: el ejecutable con .app. */
export function rutaApp(f: Identidad): string {
  return `Payload/${f.ejecutable}.app`;
}

/** Sello de recursos que escribe `codesign` al firmar el bundle (sin él, N4c: «code has no resources…»). */
export const CODE_RESOURCES = "_CodeSignature/CodeResources";

/**
 * Contenido exacto del IPA: el .app YA FIRMADO como bundle. No lleva instalador privado, entitlements de
 * instalación ni embedded.mobileprovision.
 */
export function archivosIpa(f: Identidad): string[] {
  return [...archivosAppSinFirmar(f), `${rutaApp(f)}/${CODE_RESOURCES}`].sort();
}

/** Lo que el empaquetado escribe en el .app antes de que `codesign` firme el bundle. */
export function archivosAppSinFirmar(f: Identidad): string[] {
  const app = rutaApp(f);
  return [
    `${app}/${f.ejecutable}`,
    `${app}/Info.plist`,
    `${app}/PkgInfo`,
    ...ICONOS.map((i) => `${app}/${i.archivo}`),
    `${app}/${IMAGEN_ARRANQUE.archivo}`,
    `${app}/app.pocket`,
    `${app}/build-receipt.json`,
  ].sort();
}

/** Archivos del perfil iPod que NO deben aparecer en este perfil. */
export const PROHIBIDOS_DEL_IPOD = [
  "installer", // programs/ipodtouch4/installer.c, puente MobileInstallationInstall de iOS 6
  "installer-entitlements.plist",
  "Default@2x.png",
  "Default-568h@2x.png",
] as const;

export function comprobarIpa(rutas: readonly string[], f: Identidad): string[] {
  const errores: string[] = [];
  const esperado = archivosIpa(f);
  for (const r of esperado) if (!rutas.includes(r)) errores.push(`falta ${r}`);
  for (const r of rutas) {
    if (!esperado.includes(r)) errores.push(`sobra ${r}`);
    if (PROHIBIDOS_DEL_IPOD.some((p) => r.endsWith("/" + p))) errores.push(`archivo del perfil iPod no admitido: ${r}`);
  }
  return errores;
}

/**
 * Política de instalación. El instalador del iPod (installer.c, MobileInstallationInstall con
 * ApplicationType=User) se escribió para iOS 6 y NO se declara compatible con iOS 9. Este perfil no
 * tiene ningún camino de instalación hasta que Joel autorice y se valide uno en el dispositivo.
 */
export const INSTALACION = {
  soportada: false as const,
  motivo: "Sin instalador validado para iOS 9.3.5; el puente iOS 6 de programs/ipodtouch4/installer.c no se reutiliza.",
  requiere: ["decisión y autorización de Joel", "camino documentado para Carbon/iocaste", "prueba en iPad2,x con 9.3.5"],
};
