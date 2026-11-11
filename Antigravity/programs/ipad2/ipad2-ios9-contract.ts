/**
 * Contrato aislado del perfil independiente `ipad2-ios9-dev` para iPad 2 (ARMv7 32-bit, iOS 9.3.5).
 *
 * Propósito:
 * 1. Definir las reglas de admisión de superficie (`1024×768` y `768×1024` a `rasterDensity: 1`),
 *    orientación horizontal y familia de dispositivo (`UIDeviceFamily = [2]`).
 * 2. Generar `Info.plist` y validar descriptores externos compatibles con el esquema real de
 *    PocketJS (`EXTERNAL_FIELDS` en `upstream-pocketjs/tools/ipodtouch4.ts`), sin reutilizar
 *    el instalador privado de iOS 6 (`programs/ipodtouch4/installer.c`) que asume rutas y caches
 *    eliminados en iOS 8/9 (`/var/mobile/Applications/<UUID>` y `com.apple.mobile.installation.plist`).
 * 3. Validar manifiestos de toolchain/sysroot iOS 9.3.5 exigiendo hashes SHA-256 reales de 64
 *    hexadecimales y rechazando explícitamente cualquier placeholder o insumo ausente.
 *
 * IMPORTANTE: Pasar las pruebas de este contrato en Windows o en Mac valida únicamente la
 * consistencia estática del contrato y empaquetado; NO constituye prueba de enlace Mach-O
 * contra UIKit ni de ejecución nativa en el iPad 2 físico.
 */

export const IPAD2_IOS9_TARGET_ID = "ipad2-ios9-dev" as const;
export const IPAD2_IOS9_MINIMUM_OS_VERSION = "9.3" as const;
export const IPAD2_IOS9_BUILD_VERSION = "13G36" as const;
export const IPAD2_IOS9_PRODUCT_VERSION = "9.3.5" as const;

export const IPAD2_SUPPORTED_MODELS = [
  { productType: "iPad2,1", hardwareModel: "K93AP", variant: "Wi-Fi (65nm)" },
  { productType: "iPad2,2", hardwareModel: "K94AP", variant: "GSM" },
  { productType: "iPad2,3", hardwareModel: "K95AP", variant: "CDMA" },
  { productType: "iPad2,4", hardwareModel: "K93AAP", variant: "Wi-Fi Rev A (32nm)" }
] as const;

export const IPAD2_SURFACES = [
  [1024, 768],
  [768, 1024]
] as const;

export const IPAD2_PRIMARY_LANDSCAPE_VIEWPORT = [1024, 768] as const;
export const IPAD2_RASTER_DENSITY = 1 as const;
export const IPAD2_TOUCH_COORDINATE_BITS = 10 as const; // 2^10 = 1024

export const IPAD2_LANDSCAPE_ORIENTATIONS = [
  "UIInterfaceOrientationLandscapeRight",
  "UIInterfaceOrientationLandscapeLeft"
] as const;

/**
 * Campos obligatorios exigidos por `readExternalIPodTouch4App` en
 * `upstream-pocketjs/tools/ipodtouch4.ts` (líneas 117-127).
 */
export const POCKETJS_EXTERNAL_APP_REQUIRED_FIELDS = [
  "id",
  "manifest",
  "bundleId",
  "bundleName",
  "executable",
  "title",
  "scheme",
  "receiptSlug",
  "actionName"
] as const;

export interface Ipad2ExternalAppDescriptor {
  readonly id: string;
  readonly projectRoot?: string;
  readonly manifest: string;
  readonly bundleId: string;
  readonly bundleName: string;
  readonly executable: string;
  readonly title: string;
  readonly scheme: string;
  readonly receiptSlug: string;
  readonly actionName: string;
  readonly svcWire?: boolean;
  readonly keepAwake?: boolean;
}

export interface Ipad2SurfaceAdmissionResult {
  readonly admitted: boolean;
  readonly reason: string;
  readonly isLandscape: boolean;
  readonly physicalWidth: number;
  readonly physicalHeight: number;
}

/**
 * Evalúa si un plan compilado (`logicalWidth`, `logicalHeight`, `rasterDensity`)
 * es admisible en el host `ipad2-ios9-dev` (1024x768 o 768x1024 a densidad 1,
 * dentro del protocolo táctil de 10 bits <= 1024).
 */
export function admitIpad2Surface(
  logicalWidth: number,
  logicalHeight: number,
  rasterDensity: number
): Ipad2SurfaceAdmissionResult {
  const maxCoordinate = 1 << IPAD2_TOUCH_COORDINATE_BITS;
  if (logicalWidth > maxCoordinate || logicalHeight > maxCoordinate) {
    return {
      admitted: false,
      reason: `Las dimensiones ${logicalWidth}x${logicalHeight} exceden el límite de ${IPAD2_TOUCH_COORDINATE_BITS} bits (${maxCoordinate}) del protocolo táctil de PocketJS.`,
      isLandscape: logicalWidth > logicalHeight,
      physicalWidth: logicalWidth * rasterDensity,
      physicalHeight: logicalHeight * rasterDensity
    };
  }

  if (rasterDensity !== IPAD2_RASTER_DENSITY) {
    return {
      admitted: false,
      reason: `El plan solicita densidad ${rasterDensity}; el panel del iPad 2 es no-Retina (densidad ${IPAD2_RASTER_DENSITY}).`,
      isLandscape: logicalWidth > logicalHeight,
      physicalWidth: logicalWidth * rasterDensity,
      physicalHeight: logicalHeight * rasterDensity
    };
  }

  const matchesSurface = IPAD2_SURFACES.some(
    ([w, h]) => w === logicalWidth && h === logicalHeight
  );
  if (!matchesSurface) {
    return {
      admitted: false,
      reason: `El plan solicita ${logicalWidth}x${logicalHeight} a densidad ${rasterDensity}; este perfil admite únicamente 1024x768 o 768x1024 a densidad 1.`,
      isLandscape: logicalWidth > logicalHeight,
      physicalWidth: logicalWidth,
      physicalHeight: logicalHeight
    };
  }

  return {
    admitted: true,
    reason: "Superficie admitida para iPad 2 (1024x768 @ 1x).",
    isLandscape: logicalWidth > logicalHeight,
    physicalWidth: logicalWidth,
    physicalHeight: logicalHeight
  };
}

/**
 * Valida que un descriptor de aplicación externa cumpla exactamente con los 9 campos
 * requeridos por `EXTERNAL_FIELDS` en `upstream-pocketjs/tools/ipodtouch4.ts`.
 */
export function validateExternalAppDescriptor(
  descriptor: Record<string, unknown>
): { readonly valid: boolean; readonly missingOrInvalid: readonly string[] } {
  const missing: string[] = [];
  for (const field of POCKETJS_EXTERNAL_APP_REQUIRED_FIELDS) {
    const val = descriptor[field];
    if (typeof val !== "string" || val.trim() === "") {
      missing.push(field);
    }
  }
  return {
    valid: missing.length === 0,
    missingOrInvalid: missing
  };
}

/**
 * Esquema de manifiesto de toolchain iOS 9.3.5 para `ipad2-ios9-dev`.
 * No permite hashes inventados ni placeholders: `verifyIos9SysrootManifest`
 * rechaza cualquier hash que no sea un SHA-256 hexadecimal real de 64 caracteres.
 */
export interface Ios9SysrootManifest {
  readonly schemaVersion: 1;
  readonly profileId: typeof IPAD2_IOS9_TARGET_ID;
  readonly inputSourceKind: "apple-xcode-sdk-9.3" | "ipad2-device-dyld-shared-cache-9.3.5";
  readonly compiler: {
    readonly target: "armv7-apple-ios9.3" | "armv7-apple-ios6.0";
    readonly minimumVersion: "9.3" | "6.0";
    readonly linker: "ld-classic";
    readonly pie: true;
    readonly sysrootFiles: Readonly<Record<string, string>>;
  };
  readonly firmware: {
    readonly productTypes: readonly string[];
    readonly productVersion: typeof IPAD2_IOS9_PRODUCT_VERSION;
    readonly buildVersion: typeof IPAD2_IOS9_BUILD_VERSION;
    readonly sharedCacheLinkIdentitySha256: string;
  };
}

export const REQUIRED_IOS9_SYSROOT_STUBS = [
  "System/Library/Frameworks/UIKit.framework/UIKit.tbd",
  "System/Library/Frameworks/Foundation.framework/Foundation.tbd",
  "System/Library/Frameworks/CoreGraphics.framework/CoreGraphics.tbd",
  "System/Library/Frameworks/OpenGLES.framework/OpenGLES.tbd",
  "usr/lib/libSystem.tbd",
  "usr/lib/libobjc.tbd"
] as const;

const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/;

/**
 * Verifica que un manifiesto de sysroot iOS 9.3.5 contenga hashes reales verificados
 * y NO placeholders (`UNVERIFIED_...`, cadenas vacías o de longitud distinta a 64 hex).
 * También verifica que no se hayan copiado por error los hashes de iOS 6.1.6 (`10B500`).
 */
export function verifyIos9SysrootManifest(
  manifest: Ios9SysrootManifest,
  ios6SharedCacheSha256 = "e70b020bc82c1823c551e9359c446dc072940d26e889742db652c4eae3dfa5de"
): { readonly readyForLink: boolean; readonly blockers: readonly string[] } {
  const blockers: string[] = [];

  if (manifest.profileId !== IPAD2_IOS9_TARGET_ID) {
    blockers.push(`profileId debe ser '${IPAD2_IOS9_TARGET_ID}'.`);
  }
  if (!manifest.compiler.pie) {
    blockers.push("iOS 9.3.5 exige ejecutable PIE (compiler.pie = true).");
  }
  if (
    manifest.inputSourceKind === "ipad2-device-dyld-shared-cache-9.3.5" &&
    !SHA256_HEX_REGEX.test(manifest.firmware.sharedCacheLinkIdentitySha256)
  ) {
    blockers.push(
      "Falta el hash SHA-256 real de dyld_shared_cache_armv7 de iOS 9.3.5 (13G36); no se aceptan placeholders."
    );
  }
  if (manifest.firmware.sharedCacheLinkIdentitySha256 === ios6SharedCacheSha256) {
    blockers.push(
      "El hash sharedCacheLinkIdentitySha256 coincide con iOS 6.1.6 (10B500 de iPod4,1); no puede reutilizarse como si fuera iOS 9.3.5."
    );
  }

  for (const stub of REQUIRED_IOS9_SYSROOT_STUBS) {
    const digest = manifest.compiler.sysrootFiles[stub];
    if (!digest || !SHA256_HEX_REGEX.test(digest)) {
      blockers.push(`Falta hash SHA-256 verificado para el stub requerido: ${stub}`);
    }
  }

  return {
    readyForLink: blockers.length === 0,
    blockers
  };
}
