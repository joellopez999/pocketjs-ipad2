# Informe de viabilidad: PocketJS nativo en iPad 2 / iOS 9.3.5 (perfil `ipad2-ios9-dev`)

> **Actualización de la fase 4 (2026-11-08).** Ya hay insumo: el coordinador obtuvo el **SDK iPhoneOS 9.3 de
> Xcode 7.3.1**, que viene en un **DMG**, no en un XIP; el campo `archivoXip` de `toolchain-requisitos.json` era un
> supuesto erróneo. El manifiesto real es `perfiles/ipad2-ios9-dev/toolchain.json`. El fork del host y el build
> para el Mac están en [NATIVO_IPAD2_IOS9.md](NATIVO_IPAD2_IOS9.md). Esta fase decidió:
> - LC_MAIN + PIE + `-platform_version ios 9.0 9.3`;
> - un `rootViewController` en el host. La fila «Barra de estado» de abajo suponía que bastaba con declarar SDK
>   6.0; el binario declara `sdk 9.3`, así que el controlador es obligatorio;
> - `MinimumOSVersion 9.0`, igual que `LC_VERSION_MIN`.
>
> El resto de este informe se conserva como estaba. La ruta B (cache del iPad) y el extractor dyld-360.22 ya no hacen
> falta para esta ruta.

Fecha: 2026-11-08, America/Guayaquil. Base: el clon local `upstream/pocketjs` (commit `fddc5f38696bfc835ec75f6a4d151d5dcf97783e`),
sin clones nuevos y sin modificarlo. Fuentes externas leídas con permiso de Joel (solo lectura y sin login): páginas
públicas de Apple y la API pública de GitHub de `apple-oss-distributions/{dyld,Csu}`.

> **Conclusión corta.** El backend ARMv7/QuickJS y el renderer UIKit/GLES1.1 del iPod **se pueden conservar en el código
> fuente**: el host usa solo clases y funciones públicas que existen en la familia iOS 6-9. Además, el perfil
> `ipad2-ios9-dev` ya funciona como **contrato**: el compilador real lo admite y produce un `.pocket`. Lo que **no** es
> viable hoy es pasar de ahí a un binario enlazado: **falta el insumo de sistema iOS 9 (SDK de Apple o cache propio del
> iPad)**, y no hay ni Mac ni dispositivo disponibles. No hay evidencia de enlace, de ejecución ni de instalación.

## 1. Niveles de evidencia (para no confundirlos)

| Nivel | Qué demostraría | Estado |
|---|---|---|
| N0. Contrato y plan | El perfil cumple el esquema `pocket-host/2`, el compilador admite la app y la regla de admisión del host está especificada | **Hecho en Windows** (§6) |
| N1. Objetos ARMv7 | `clang -target armv7-apple-ios…` y Rust `armv7-apple-ios` compilan host, QuickJS y núcleo a `.o`/`.a` | Pendiente (Mac). **No necesita** insumo iOS: el upstream compila con `-isysroot` del SDK de macOS |
| N2. Enlace UIKit | `ld-classic` resuelve todos los símbolos contra los stubs de iOS 9 | **Bloqueado** por falta de insumo (§3) |
| N3. Binario estático | otool/lipo/codesign/plutil confirman armv7, LC_VERSION_MIN, firma ldid y UIDeviceFamily 2 | Pendiente (Mac, tras N2) |
| N4. Ejecución en iPad | La app abre a 1024x768, GLES1 dibuja y la hora es la de Ecuador | Fuera de este encargo (sin acceso al iPad) |

Que haya un objeto ARMv7 (N1) no significa que enlace contra UIKit (N2), y que enlace no significa que se ejecute en el
iPad (N4).

## 2. ¿Se conserva el backend y el renderer del iPod?

| Componente | Evidencia en el upstream | Para iPad 2 / iOS 9 |
|---|---|---|
| CPU/ABI | `tools/build/toolchains/ios/armv7-apple-ios.json`: `cpu cortex-a8`, `+v7,+vfp3,+neon`, 32 bits | El A5 (Cortex-A9) ejecuta ARMv7-A + NEON. **Sin cambios.** |
| QuickJS | `tools/ipodtouch4.ts:755-759`: `quickjs.c` y compañía con `-target armv7-apple-ios6.0`; revisión `ba5bdd0d…` | Se reutiliza tal cual (misma revisión en `toolchain-requisitos.json`) |
| Núcleo Rust | `-Zbuild-std` con `BUILD_STD_NIGHTLY = nightly-2026-07-02` (`tools/build/toolchains/rust.ts:2`) | Sin cambios. `compiler_builtins` va dentro de la staticlib |
| libc mínima | `programs/ipodtouch4/libc.c`: `clock_gettime` sobre `gettimeofday` y `memset_pattern16` | iOS 9 ya trae `clock_gettime`. El shim no estorba, pero conviene evaluarlo (posible símbolo duplicado si se enlaza contra stubs 9.x que lo exporten) |
| Ventana/vista | `objc_msgSend` con clases públicas: `UIWindow UIView CAEAGLLayer EAGLContext CADisplayLink NSRunLoop` | Todas existen en iOS 9 |
| GLES | ES1 + `GL_OES_framebuffer_object` por `dlsym` (`host.c:762-772`) | Apple lo declaró obsoleto **en iOS 12** (guía archivada de OpenGL ES, actualizada 2018-06-04). En iOS 9 sigue presente |
| Texto de estado | `CGContextSelectFont` y `CGContextShowTextAtPoint` (`host.c:437-440`) | **Obsoletas desde iOS 7**, solo para la ventana de error o estado. Hay que confirmar que están exportadas en los stubs 9.3 (`SIMBOLOS_HOST`) |
| Barra de estado | `setStatusBarHidden:` sin `rootViewController` | El contrato añade `UIViewControllerBasedStatusBarAppearance=false`. **Riesgo:** iOS 9 exige `rootViewController` a las apps *enlazadas con SDK 9*; con un SDK declarado 6.0 en `LC_VERSION_MIN` debería mantenerse el comportamiento antiguo. Sin verificar |
| Horizontal | Ventana vertical y vista girada 90° (`host.c:1375-1416`) | Se conserva. Así no influye el cambio de `UIScreen.bounds` de iOS 8+ |

Cambios C necesarios (en un fork aislado, no aplicados aquí): admisión 1024x768@1 (`host.c:726-735`), ventana por
defecto 768x1024@1 (`host.c:74-94`), drawable 1024x768 (`host.c:877-878`) y texto de error sin «Retina» (`host.c:1036`).
El contrato ejecutable de esos valores está en `perfiles/ipad2-ios9-dev/contrato.ts`.

## 3. Insumos mínimos reales (no existen aún en esta carpeta)

### Ruta A: SDK histórico oficial de Apple (recomendada)
- Apple: «Get command line tools, older versions of Xcode… simply sign in to your Apple Account. Apple Developer Program
  membership isn't required.» (https://developer.apple.com/xcode/resources/ → `/download/all/`).
- Candidato: **Xcode 7.3.1**, porque contiene `iPhoneOS9.3.sdk`. Esa asociación es conocimiento previo. La tabla
  oficial de https://developer.apple.com/support/xcode/ empieza hoy en Xcode 14 y **no** lo confirma; hay que comprobarlo
  en el SDK descargado.
- La descarga **la tiene que hacer Joel con su Apple Account**. Aquí no se abre login ni se piden credenciales. No se
  usan espejos.
- Contenido útil: los `.tbd` del SDK (Xcode 7 introdujo los stubs de texto), así que no hace falta extractor. Las
  cabeceras no las necesita el host, que compila contra el SDK de macOS y declara sus `extern`.
- Hay que registrar: SHA-256 del `.xip`, verificación de firma (`pkgutil --check-signature`) y SHA-256 de los 7 `.tbd`
  normalizados. **No se redistribuye nada.**

### Ruta B: cache propio del iPad
- Archivos: `/System/Library/Caches/com.apple.dyld/dyld_shared_cache_armv7` y
  `/System/Library/CoreServices/SystemVersion.plist` (`ProductVersion` y `ProductBuildVersion`). El **ProductType**
  (`iPad2,1`…`2,4`) no está en ese plist; hace falta un dato aparte (`uname -m`) que aporte Joel.
- Obtenerlos exige acceder al iPad, cosa que este encargo prohíbe. Queda como insumo que Joel puede aportar más adelante.
- Extractor: el de iOS 6 (`dyld-210.2.3`, `cdf4fbef…`, el mismo SHA que el manifiesto del upstream) tiene un
  `dyld_cache_header` que **termina en `slideInfoSize`**. El de **`dyld-360.22`** (`880808ed2e950921bbd6a81bdb5a44ff5c850a99`,
  leído de la API de GitHub) añade `localSymbolsOffset/Size`, `uuid` y `cacheType`, y su `dsc_extractor.cpp`
  reconstruye LINKEDIT y los símbolos locales (`optimize_linkedit`) y reconoce `"dyld_v1   armv7"`. Usa libdispatch y
  bloques, no CommonCrypto. Es el candidato, **sin compilar ni probar**.
- La identidad del cache (`ios6SharedCacheLinkIdentity`, `tools/build/toolchains/ios6.ts:90-115`) exige 3 mappings y
  uno escribible. Hay que confirmar con el cache real que iOS 9 cumple eso **antes** de reutilizar la función. No se
  relaja.

### Lo que no se acepta como insumo
SDK de espejos o terceros, sysroots ajenos, hashes copiados del perfil iOS 6 y placeholders. `manifiesto.ts` rechaza
todo eso y las pruebas lo verifican (§6).

## 4. libgcc_s, Csu, builtins y PIE: necesidad real

| Pieza | Situación en el upstream | Evaluación para iOS 9 | Cómo decidir (Mac, tras N2) |
|---|---|---|---|
| `-lgcc_s.1` | Se enlaza (`tools/ipodtouch4.ts:894-906`) | El generador del upstream ya incluye en `libSystem.tbd` las exportaciones de `/usr/lib/system/*.dylib` (`createLinkerStubs`), entre ellas compiler-rt. Puede que `libgcc_s` sobre | `nm-classic -u` de los objetos frente a `libSystem.tbd`. Si ningún símbolo se resuelve solo en `libgcc_s.1.tbd`, quitarlo. Si se mantiene, comprobar que la dylib existe en iOS 9.3 |
| Csu-76 `start.s` | Entrada `-e start`. Código ARM (leído): argc/argv/envp, llama a `_main` y luego `_exit`. `crt_globals.c` define `NXArgc/NXArgv/environ/__progname` | iOS 9 admite `LC_MAIN` (desde iOS 6), que no necesita Csu | Hacer A/B: (a) Csu como en el iPod, ya probado en 6.1.6; (b) `LC_MAIN` sin Csu ni `crt_globals`. Ambos solo en el dispositivo |
| builtins | `compiler_builtins` de Rust (build-std) y `memset_pattern16` en `libc.c` | Igual | Revisar duplicados en el enlace |
| `-no_pie` | El iPod enlaza sin PIE | iOS 9 en 32 bits: carga de no PIE **sin verificar**. El código ya es PIC (`relocation-model: pic` en Rust, clang Darwin PIC por defecto), así que PIE es viable | Hacer A/B `-no_pie` frente a PIE. Recomendado: PIE para iOS 9 |
| `LC_VERSION_MIN` | `-iphoneos_version_min 6.0` | Decisión registrada en `compiler.minimumVersion` (6.0 o 9.0). Con 6.0 se conserva el comportamiento «linked-on» antiguo de UIKit (§2) | Decidir antes del primer enlace |

## 5. Empaquetado e instalación

- El contrato del IPA (`archivosIpa`) tiene ejecutable, Info.plist, PkgInfo, `Icon-76/72`, `Default-Portrait~ipad.png`
  (768x1024), `app.pocket` y `build-receipt.json`. `comprobarIpa` **rechaza** `installer`,
  `installer-entitlements.plist`, `Default@2x.png` y `Default-568h@2x.png`, que son del iPod.
- Diferencias del Info.plist (`infoPlist`) con `tools/repack/ipod.ts:writeInfoPlist`:
  - `UIDeviceFamily [2]` en vez de `[1]`.
  - `MinimumOSVersion 9.3` en vez de `6.0`.
  - Se añaden `UISupportedInterfaceOrientations~ipad`, `CFBundleIcons~ipad`, `UILaunchImages~ipad` y `UIViewControllerBasedStatusBarAppearance=false`.
  - Se quita `UILaunchImageFile Default`.
- **Instalación: `INSTALACION.soportada = false`.** El puente `programs/ipodtouch4/installer.c`
  (`MobileInstallationInstall`, `ApplicationType=User`) es de iOS 6 y **no se declara compatible con iOS 9**. No se copia.

## 6. Lo ejecutado en Windows (N0)

| Comando | Resultado |
|---|---|
| `pocket check --target perfiles/ipad2-ios9-dev/pocket.host.json` | ✓ manifiesto v2, ✓ capacidades, ✓ TypeScript (65 módulos), plan `sha256:652f9b14…9b13` |
| `pocket compile` con ese perfil | `dist/ipad2-ios9-dev/calendario.pocket` `9ebeb13e9c0ddacb5bcd3c10a081431595f0c93b3abd42db1f10f3cefd22805a`, igual en 2 compilaciones |
| Variante con panel `[1024,768]` en lugar de `[768,1024]` | También la acepta el validador. Se eligió el panel físico vertical 768x1024 |
| `bun test tests/perfil-ipad2-ios9.test.ts`, dentro de los 99 tests de la suite | Esquema del upstream, admisión del `.pocket` real con `selectVariant`, rechazo por el host iPod, `admitirPlan`, pantalla, Info.plist, IPA, manifiesto y TBD |
| `tools/verificar_plist.py` (plistlib) | 21 claves, 0 discrepancias |

**Hallazgo:** `selectVariant` del upstream admite por hechos (viewport, densidad, capacidades y ABI), **no por el id
del target**. El `.pocket` `web-app` de 1024x768@1 pasa la admisión en el perfil iPad. El host nativo debe exigir
`target.id === "ipad2-ios9-dev"` por su cuenta, como hace `admitirPlan`, si no quiere aceptar paquetes compilados para
otro host.

## 7. Comandos para el Mac (NO ejecutados; para que el coordinador los revise)

```sh
# 0. Estado real de las herramientas (lo de sesiones anteriores no cuenta como prueba)
sw_vers; xcode-select -p; xcrun --find ld-classic otool-classic nm-classic clang
bun --version; rustup toolchain list; ldid 2>&1 | head -1

# 1. N0 de nuevo en el Mac
PYTHONPATH=<tzdata> bash tools/validar.sh

# 2a. Ruta A, después de que Joel descargue Xcode_7.3.1.xip desde developer.apple.com con su cuenta
pkgutil --check-signature Xcode_7.3.1.xip
shasum -a 256 Xcode_7.3.1.xip
mkdir -p ~/ios9-insumo && cd ~/ios9-insumo && xip -x /ruta/Xcode_7.3.1.xip   # extrae archivos, no hace falta ejecutar Xcode 7
SDK=Xcode.app/Contents/Developer/Platforms/iPhoneOS.platform/Developer/SDKs/iPhoneOS9.3.sdk
plutil -p "$SDK/SDKSettings.plist" | grep -E 'Version|CanonicalName'
for f in usr/lib/libSystem.tbd usr/lib/libobjc.tbd usr/lib/libgcc_s.1.tbd \
  System/Library/Frameworks/{UIKit,Foundation,CoreGraphics,OpenGLES}.framework/*.tbd; do ls -l "$SDK/$f"; shasum -a 256 "$SDK/$f"; done

# 2b. Ruta B, solo si Joel aporta su copia del cache, SystemVersion.plist y ProductType
shasum -a 256 dyld_shared_cache_armv7 SystemVersion.plist
plutil -p SystemVersion.plist                    # ProductVersion 9.3.5, ProductBuildVersion
head -c 16 dyld_shared_cache_armv7 | xxd         # "dyld_v1   armv7"
#    extractor dyld-360.22 (880808ed…) compilado como hace tools/ios6-setup.ts:155-168, en un directorio temporal

# 3. Manifiesto: rellenar toolchain-requisitos.json SOLO con valores medidos y revisado por otra persona
bun -e 'import {validarManifiesto} from "./perfiles/ipad2-ios9-dev/manifiesto.ts";
  const m=await Bun.file("perfiles/ipad2-ios9-dev/toolchain.json").json();
  const i6=await Bun.file("upstream/pocketjs/tools/build/toolchains/ios6/manifest.json").json();
  console.log(validarManifiesto(m,i6))'       # debe imprimir []

# 4. Símbolos del host frente a los stubs (incluye los CGContext obsoletos)
#    simbolosFaltantes(tbd, SIMBOLOS_HOST.enlace[...]), y luego nm-classic -u sobre los objetos del paso N1
```

## 8. Pendientes exactos

1. **Insumo:** Joel elige la ruta A (descarga con su Apple Account) o la B (aporta la copia del cache, SystemVersion.plist y ProductType).
2. Manifiesto `perfiles/ipad2-ios9-dev/toolchain.json` con valores medidos, revisión de otra persona y `validarManifiesto(...) == []`.
3. Fork aislado del host: `programs/ipad2-ios9` + `hosts/ipad2-ios9-dev`, con los cambios C de §2 y el Info.plist y el
   repack del contrato. Se escribe y se prueba en el Mac. Aquí no se aplica ningún parche al upstream.
4. Decisiones A/B: Csu frente a `LC_MAIN`, `-no_pie` frente a PIE, `libgcc_s` sí o no, `minimumVersion` 6.0 o 9.0.
5. N1 → N2 → N3 en el Mac.
6. N4 y la instalación: solo con autorización expresa de Joel. Hace falta un camino de instalación propio de iOS 9, no el installer de iOS 6.
