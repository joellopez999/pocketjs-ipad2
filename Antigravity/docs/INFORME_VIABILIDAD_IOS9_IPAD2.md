# Informe de Viabilidad y Especificación Técnica: Perfil `ipad2-ios9-dev` (PocketJS Nativo en iPad 2 · iOS 9.3.5 ARMv7)

**Fecha:** 2026-11-08  
**Objetivo:** Analizar la conservación del backend nativo **ARMv7 / QuickJS** y del renderer **UIKit / OpenGL ES 1.1** de PocketJS bajo un perfil independiente **`ipad2-ios9-dev`** (`1024×768@1` horizontal) para **iPad 2 (`iPad2,1`–`iPad2,4`, 32 bits, iOS 9.3.5 build `13G36`)**, contrastando cada supuesto frente al árbol upstream ya presente en [`upstream-pocketjs/`](../upstream-pocketjs/), sin repetir la búsqueda agotada del firmware de iPod touch 4G / iOS 6.1.6, sin relajar hashes de iOS 6 y sin inventar hashes para iOS 9.

---

## 1. Dictamen de Viabilidad Arquitectónica: Backend ARMv7/QuickJS y Renderer UIKit/GLES 1.1

### 1.1. ¿Se conserva el backend ARMv7 / QuickJS y el renderer UIKit / OpenGL ES 1.1 de PocketJS?
**Sí, es técnicamente viable y recomendable conservarlos**, separándolos del perfil `ipodtouch4-dev` mediante el nuevo perfil independiente **`ipad2-ios9-dev`** ([`hosts/ipad2-ios9-dev/pocket.host.json`](../hosts/ipad2-ios9-dev/pocket.host.json)):

| Componente en `upstream-pocketjs` | Estado en iPad 2 (iOS 9.3.5 `13G36` ARMv7) | Justificación técnica verificada en el código fuente |
| :--- | :--- | :--- |
| **ISA / Target Rust (`tools/build/toolchains/ios/armv7-apple-ios.json`)** | **Se conserva íntegro** | El SoC Apple A5 (`S5L8940X` / `S5L8942X`, Cortex-A9 dual-core de 32 bits) implementa `armv7` con `vfp3` y `neon` (`"+v7,+vfp3,+neon,+strict-align"`). El archivo `armv7-apple-ios.json` ya define `"relocation-model": "pic"`, `"llvm-floatabi": "hard"` y `"panic-strategy": "abort"`. |
| **Motor JS invitado (`quickjs-rs` + `engine/guest-quickjs/src/guest.c` + `programs/native/quickjs/pocket_qjs_program.c`)** | **Se conserva íntegro** | Compila 5 unidades C puras (`quickjs.c`, `cutils.c`, `dtoa.c`, `libregexp.c`, `libunicode.c`) más el adaptador C ABI de PocketJS. No depende de APIs privadas de iOS 6. |
| **Shim POSIX (`programs/ipodtouch4/libc.c`)** | **Se conserva y sigue siendo obligatorio en iOS 9.3.5** | `libc.c` provee `clock_gettime()` sobre `gettimeofday()` y `memset_pattern16()`. En iOS, Apple introdujo `clock_gettime()` recién en **iOS 10.0** (2016); por tanto, en **iOS 9.3.5** QuickJS seguiría fallando al enlazar `_clock_gettime` si se omitiera `libc.c`. |
| **Renderer OpenGL ES 1.1 (`programs/native/runtime` con feature `gles1` + `setup_gl` / `present_gl` en `programs/ipodtouch4/host.c`)** | **Se conserva** | La GPU PowerVR SGX543MP2 del iPad 2 en iOS 9.3.5 mantiene soporte completo de `EAGLContext` con `initWithAPI: 1` (OpenGL ES 1.1) sobre `CAEAGLLayer` y exporta los 10 puntos de entrada OES (`glGenFramebuffersOES`, `glBindFramebufferOES`, `glGenRenderbuffersOES`, `glBindRenderbufferOES`, `glFramebufferRenderbufferOES`, `glGetRenderbufferParameterivOES`, `glCheckFramebufferStatusOES`, `glDeleteFramebuffersOES`, `glDeleteRenderbuffersOES`, `glRenderbufferStorageOES`). |
| **Host UIKit sin metadatos ObjC modernos (`programs/ipodtouch4/host.c` y `runtime.c`)** | **Se conserva con ajuste de geometría y contrato** | `host.c` registra `PocketJSRuntimeView` y `PocketJSRuntimeDelegate` dinámicamente mediante `objc_allocateClassPair`, `class_addMethod` y `objc_registerClassPair`. Esto evita que `clang` moderno emita secciones `__objc_*` incompatibles con binarios de 32 bits. |
| **Instalador privado de iOS 6 (`programs/ipodtouch4/installer.c` y `tools/ipodtouch4-installation.ts`)** | **NO se conserva (incompatible con iOS 9.3.5)** | Ver análisis detallado en la Sección 2.4: iOS 8/9 eliminó `/var/mobile/Library/Caches/com.apple.mobile.installation.plist` y la estructura `/var/mobile/Applications/<UUID>/<App>.app`. |

---

## 2. Verificación de Supuestos Frente a Upstream y Explicación del Diff sobre Entregas Previas

Al auditar nuestros propios archivos preliminares de la Fase 1 frente al código fuente real de [`upstream-pocketjs/`](../upstream-pocketjs/), se identificaron y corrigieron **cuatro discrepancias técnicas** sin borrar trabajo previo:

### 2.1. Corrección de `programs/ipad2/ipad2-app.json`
- **Supuesto previo (Fase 1)**: Se había escrito un JSON corto con `executableName` y `entry`.
- **Realidad verificada en upstream ([`upstream-pocketjs/tools/ipodtouch4.ts:117-215`](../upstream-pocketjs/tools/ipodtouch4.ts#L117-L215))**: La función `readExternalIPodTouch4App()` exige exactamente los 9 campos de `EXTERNAL_FIELDS`: `id`, `manifest`, `bundleId`, `bundleName`, `executable`, `title`, `scheme`, `receiptSlug`, `actionName` (más `projectRoot` opcional).
- **Cambio aplicado**: Se actualizó [`programs/ipad2/ipad2-app.json`](../programs/ipad2/ipad2-app.json) con esos 9 campos exactos y se añadió el validador [`validateExternalAppDescriptor`](../programs/ipad2/ipad2-ios9-contract.ts#L123-L138).

### 2.2. Corrección de `programs/ipad2/pocket.host.config.ts`
- **Supuesto previo (Fase 1)**: Se había escrito un objeto literal con `format: 1`.
- **Realidad verificada en upstream ([`upstream-pocketjs/programs/ipodtouch4/pocket.host.config.ts`](../upstream-pocketjs/programs/ipodtouch4/pocket.host.config.ts))**: Los archivos `pocket.host.config.ts` invocan `defineHostConfig({ host: "../../hosts/<id>/pocket.host.json", build })` desde `framework/src/host-config.ts`.
- **Cambio aplicado**: Se actualizó [`programs/ipad2/pocket.host.config.ts`](../programs/ipad2/pocket.host.config.ts) para usar `defineHostConfig` apuntando a `../../hosts/ipad2-ios9-dev/pocket.host.json`.

### 2.3. Corrección de `programs/ipad2/host-ipad2-adapter.patch`
- **Supuesto previo (Fase 1)**: El diff preliminar asumía nombres de campos `header->logical_width` en `host.c` y `resolveIpodTouch4AppTarget` en `tools/ipodtouch4-profile.ts`.
- **Realidad verificada en upstream**:
  - En [`upstream-pocketjs/programs/ipodtouch4/host.c:726-738`](../upstream-pocketjs/programs/ipodtouch4/host.c#L726-L738), la función `load_bundle_package` valida `g_package.raster_density`, `g_package.view_width` y `g_package.view_height` tras llamar a `pocket_native_package_open()`.
  - En [`upstream-pocketjs/tools/repack/ipod.ts:51,133-136`](../upstream-pocketjs/tools/repack/ipod.ts#L51), el reempaquetador valida `SURFACES = [[320, 480], [480, 320]]` y `viewport?.rasterDensity !== 2`.
- **Cambio aplicado**: Se actualizó [`programs/ipad2/host-ipad2-adapter.patch`](../programs/ipad2/host-ipad2-adapter.patch) para coincidir línea por línea con `upstream-pocketjs/programs/ipodtouch4/host.c`, `upstream-pocketjs/programs/ipodtouch4/Info.plist` y `upstream-pocketjs/tools/repack/ipod.ts`, sin tocar jamás `tools/build/toolchains/ios6/manifest.json`.

### 2.4. Por qué el instalador privado de iOS 6 (`programs/ipodtouch4/installer.c`) NO debe copiarse para iOS 9.3.5
En [`upstream-pocketjs/programs/ipodtouch4/installer.c`](../upstream-pocketjs/programs/ipodtouch4/installer.c) (líneas 41–65) y [`upstream-pocketjs/tools/ipodtouch4-installation.ts`](../upstream-pocketjs/tools/ipodtouch4-installation.ts) (líneas 19–32 y 60–73):
1. `lookup()` lee directamente `/var/mobile/Library/Caches/com.apple.mobile.installation.plist`. En **iOS 8 e iOS 9.3.5**, Apple eliminó ese archivo plist en favor de la base de datos de `LaunchServices` y `containermanagerd`.
2. `user_record()` y `parseInstalledIPodApp()` verifican que `Container` coincida con `/private/var/mobile/Applications/<UUID>` y que el ejecutable resida en `<Container>/<Bundle>.app`. En **iOS 9.3.5**, las aplicaciones `User` tienen contenedores separados:
   - **Contenedor de Bundle**: `/private/var/containers/Bundle/Application/<UUID-Bundle>/<Bundle>.app`
   - **Contenedor de Datos**: `/private/var/mobile/Containers/Data/Application/<UUID-Data>/`
3. En cambio, [`upstream-pocketjs/programs/ipodtouch4/runtime.c`](../upstream-pocketjs/programs/ipodtouch4/runtime.c) resuelve la ruta de estado/captura en tiempo de ejecución llamando a `NSTemporaryDirectory()`, que en iOS 9.3.5 devuelve correctamente `/private/var/mobile/Containers/Data/Application/<UUID-Data>/tmp/`.
4. **Conclusión de empaquetado**: El perfil `ipad2-ios9-dev` debe producir un `.app` / `.ipa` estándar con `UIDeviceFamily = [2]` y `MinimumOSVersion = 9.3`, instalable mediante herramientas estándar de iOS 9 (`ideviceinstaller` sobre USB / AppSync Unified o despliegue en `/Applications/<Bundle>.app` + `/usr/bin/uicache` como hace [`upstream-pocketjs/tools/ipodtouch.ts:469-489`](../upstream-pocketjs/tools/ipodtouch.ts#L469-L489)), **nunca** mediante el binario `ipodtouch4-installer` de iOS 6.

---

## 3. Insumos Mínimos Reales para Enlace Mach-O en `ipad2-ios9-dev`

Dado que la búsqueda del firmware de iPod touch 4G (iOS 6.1.6 `10B500`) está cerrada y el objetivo real es **iPad 2 con iOS 9.3.5 (`13G36`)**, existen exactamente **dos vías legítimas de insumo real** para poblar el sysroot ARMv7 de iOS 9:

### Opción A: SDK Histórico Oficial de Apple (`iPhoneOS9.3.sdk`)
- **Origen oficial**: Descarga directa desde [`https://developer.apple.com/xcode/resources/`](https://developer.apple.com/xcode/resources/) / [`https://developer.apple.com/support/xcode/`](https://developer.apple.com/support/xcode/) de **Xcode 7.3.1** (`Xcode_7.3.1.dmg`, build `7D1014`), que requiere únicamente una **Apple Account gratuita** (sin membresía de pago; no se utilizan espejos de SDK de terceros).
- **Contenido relevante dentro de `Xcode.app/Contents/Developer/Platforms/iPhoneOS.platform/Developer/SDKs/iPhoneOS9.3.sdk`**:
  - Ya incluye de fábrica los stubs `.tbd` (formato TAPI v1/v2 con arquitectura `armv7`) para `UIKit.framework`, `Foundation.framework`, `CoreGraphics.framework`, `OpenGLES.framework`, `QuartzCore.framework`, `/usr/lib/libSystem.tbd` y `/usr/lib/libobjc.tbd`.
  - No requiere extraer ningún `dyld_shared_cache_armv7`.

### Opción B: `dyld_shared_cache_armv7` Propio del iPad 2 + Metadatos `SystemVersion.plist`
- **Origen real**: En una fase futura autorizada con acceso al iPad 2 objetivo, lectura de solo lectura de:
  1. `/System/Library/CoreServices/SystemVersion.plist` — verificando:
     - `ProductVersion`: `9.3.5`
     - `ProductBuildVersion`: `13G36`
     - Metadatos del dispositivo (`ProductType` en `iPad2,1` / `iPad2,2` / `iPad2,3` / `iPad2,4`; `HardwareModel` en `K93AP` / `K94AP` / `K95AP` / `K93AAP`).
  2. `/System/Library/Caches/com.apple.dyld/dyld_shared_cache_armv7`

---

## 4. Evaluación Técnica: Extractor iOS 9, Headers, Símbolos y Requisitos de Enlace (`PIE`, `Csu`, `libgcc`, `builtins`)

### 4.1. Extractor apropiado para `dyld_shared_cache_armv7` de iOS 9.3.5
- En [`upstream-pocketjs/tools/ios6-setup.ts`](../upstream-pocketjs/tools/ios6-setup.ts), PocketJS compila `launch-cache/dsc_extractor.cpp` tomado de Apple `dyld-210.2.3` (correspondiente a OS X 10.8 / iOS 6.1).
- **Por qué `dyld-210.2.3` es insuficiente para iOS 9.3.5**:
  - Aunque la cabecera del archivo en iOS 9 sigue empezando con `"dyld_v1   armv7\0"`, iOS 9 utiliza el formato de caché de **`dyld-360.22`** (OS X 10.11.6 / iOS 9.3), que incorpora `dyld_cache_slide_info2` (`version == 2`) y nuevas tablas de rebasing/local symbols.
  - Por tanto, si se utiliza la **Opción B** (`dyld_shared_cache_armv7` del iPad 2), debe emplearse:
    1. El paquete oficial `dsc_extractor.bundle` incluido en Xcode / CLT, o bien
    2. El código fuente oficial de Apple **`dyld` tag `dyld-360.22`** (`launch-cache/dsc_extractor.cpp` + `dsc_iterator.cpp`), seguido de `lipo -thin armv7` y `xcrun nm-classic -gU` para emitir los `.tbd` deterministas.

### 4.2. Necesidad de Headers
- Como se verificó en [`upstream-pocketjs/programs/ipodtouch4/host.c:14-60`](../upstream-pocketjs/programs/ipodtouch4/host.c#L14-L60) y [`runtime.c`](../upstream-pocketjs/programs/ipodtouch4/runtime.c), el host nativo de PocketJS **no incluye `<UIKit/UIKit.h>`, `<Foundation/Foundation.h>` ni `<OpenGLES/ES1/gl.h>`**.
- Define explícitamente los tipos C (`id`, `Class`, `SEL`, `BOOL`, `CGPoint`, `CGSize`, `CGRect`, `CGAffineTransform`, `CGContextRef`) y prototipos `extern`, y sólo incluye cabeceras C/POSIX estándar (`<fcntl.h>`, `<stddef.h>`, `<stdint.h>`, `<stdio.h>`, `<stdlib.h>`, `<string.h>`, `<sys/time.h>`, `<time.h>`, `<unistd.h>`, `<pthread.h>`, `<math.h>`).

### 4.3. Símbolos Exactos Requeridos en Enlace y Ejecución

| Binario / Framework en Sysroot | Símbolos enlazados estáticamente (`.tbd`) | Símbolos / Clases resueltos dinámicamente (`dlsym` / `objc_getClass`) |
| :--- | :--- | :--- |
| **`UIKit.framework`** (`UIKit.tbd`) | `_UIApplicationMain` | `dlsym`: `UIGraphicsGetCurrentContext`<br>`objc_getClass`: `UIWindow`, `UIView` |
| **`Foundation.framework`** (`Foundation.tbd`) | `_NSTemporaryDirectory` | `objc_getClass`: `NSObject`, `NSAutoreleasePool`, `NSString`, `NSRunLoop` |
| **`CoreGraphics.framework`** (`CoreGraphics.tbd`) | `_CGContextSetRGBFillColor`, `_CGContextFillRect`, `_CGContextSelectFont`, `_CGContextSetTextMatrix`, `_CGContextSetTextDrawingMode`, `_CGContextShowTextAtPoint` | — |
| **`OpenGLES.framework`** (`OpenGLES.tbd`) | `_glReadPixels`, `_glFinish`, más primitivas GLES 1.1 usadas por `programs/native/runtime` (`_glBindTexture`, `_glBlendFunc`, `_glClear`, `_glClearColor`, `_glColorPointer`, `_glDeleteTextures`, `_glDisable`, `_glDrawArrays`, `_glEnable`, `_glEnableClientState`, `_glGenTextures`, `_glLoadIdentity`, `_glMatrixMode`, `_glOrthof`, `_glScissor`, `_glTexCoordPointer`, `_glTexImage2D`, `_glTexParameteri`, `_glTexSubImage2D`, `_glVertexPointer`, `_glViewport`) | `objc_getClass`: `EAGLContext`<br>`dlsym`: `glGenFramebuffersOES`, `glBindFramebufferOES`, `glGenRenderbuffersOES`, `glBindRenderbufferOES`, `glFramebufferRenderbufferOES`, `glGetRenderbufferParameterivOES`, `glCheckFramebufferStatusOES`, `glDeleteFramebuffersOES`, `glDeleteRenderbuffersOES`, `glRenderbufferStorageOES` |
| **`QuartzCore.framework`** (cargado por `UIKit`) | *(Ninguno directo en `host.c`)* | `objc_getClass`: `CAEAGLLayer`, `CALayer`, `CADisplayLink` |
| **`/usr/lib/libobjc.A.dylib`** (`libobjc.tbd`) | `_objc_getClass`, `_objc_allocateClassPair`, `_objc_registerClassPair`, `_object_getClass`, `_class_addMethod`, `_sel_registerName`, `_objc_msgSend`, `_objc_msgSend_stret` | — |
| **`/usr/lib/libSystem.B.dylib`** (`libSystem.tbd`) | `_getsectdata`, `_dlsym`, `_gettimeofday`, `_time`, `_getpid`, `_open`, `_write`, `_close`, `_rename`, `_unlink`, `_access`, `_fopen`, `_fseek`, `_ftell`, `_fread`, `_fclose`, `_malloc`, `_free`, `_realloc`, `_calloc`, `_snprintf`, `_strrchr`, `_memcmp`, `_memcpy`, `_memmove`, `_memset`, `_strlen`, `_pthread_*`, funciones matemáticas `libm` | — |

### 4.4. Necesidad Real de `PIE`, `Csu`, `libgcc_s.1` y `compiler_builtins` en iOS 9.3.5

1. **`PIE` (`-pie` vs. `-no_pie`)**:
   - En iOS 6 (`tools/ipodtouch4.ts:896`), PocketJS enlaza con `-no_pie`.
   - En **iOS 9.3.5**, iOS exige **Position Independent Executables (`MH_PIE`)** para ASLR en aplicaciones de usuario. Dado que [`upstream-pocketjs/tools/build/toolchains/ios/armv7-apple-ios.json`](../upstream-pocketjs/tools/build/toolchains/ios/armv7-apple-ios.json) ya compila Rust con `"relocation-model": "pic"` y Clang compila objetos C con PIC por defecto en Darwin ARMv7, el enlace para `ipad2-ios9-dev` debe sustituir `-no_pie` por **`-pie`**.
2. **`Csu` (`crt1.3.1.o` / `start.s` / `dyld_glue.s`) vs. `LC_MAIN`**:
   - Con `-iphoneos_version_min 9.3` (o cualquier versión `>= 6.0` sin forzar `-e start`), `ld-classic` emite el comando Mach-O **`LC_MAIN`** (donde `libdyld.dylib` invoca `_main` directamente) en lugar de `LC_UNIXTHREAD` con `start` de `Csu-76`.
   - Por tanto, al compilar con `-miphoneos-version-min=9.3` y `-iphoneos_version_min 9.3`, **no se necesita compilar ni enlazar `csu-start.o`, `csu-dyld-glue.o` ni `crt_globals.o`**. (Si se mantuviera `-iphoneos_version_min 6.0` con `-e start`, `Csu-76` seguiría funcionando porque `dyld` de iOS 9 aún soporta `LC_UNIXTHREAD` en 32 bits, pero `LC_MAIN` con `-pie` es el mecanismo nativo limpio de iOS 9).
3. **`libgcc_s.1` vs. `compiler_builtins`**:
   - El archivo estático de Rust (`libpocket_native_program.a`) se compila con `-Z build-std=core,alloc,compiler_builtins -Z build-std-features=compiler-builtins-mem`, aportando los símbolos intrínsecos `__aeabi_*` / `__udivsi3` / `__umodsi3`.
   - En iOS 9.3.5, `/usr/lib/libSystem.B.dylib` incorpora los símbolos de `libcompiler_rt.dylib`. Por tanto, con `libSystem.tbd` completo de iOS 9.3.5 y `-iphoneos_version_min 9.3`, **`-lgcc_s.1` deja de ser necesario** (en iOS 9 `libgcc_s.1.dylib` es únicamente un symlink de compatibilidad hacia `libSystem.B.dylib`).

---

## 5. Política de Hashes y Distinción de Niveles de Validación

En cumplimiento estricto del encargo:
1. **No se modifican ni relajan los hashes de iOS 6**: [`upstream-pocketjs/tools/build/toolchains/ios6/manifest.json`](../upstream-pocketjs/tools/build/toolchains/ios6/manifest.json) permanece intacto.
2. **No se inventan hashes para iOS 9.3.5**: Se creó [`programs/ipad2/ios9-manifest.unverified.json`](../programs/ipad2/ios9-manifest.unverified.json) con marcadores explícitos `UNVERIFIED_REQUIRES_REAL_IOS9_3_5_...` y la función verificadora [`verifyIos9SysrootManifest`](../programs/ipad2/ipad2-ios9-contract.ts#L181-L218) en [`programs/ipad2/ipad2-ios9-contract.ts`](../programs/ipad2/ipad2-ios9-contract.ts), la cual **rechaza cualquier placeholder** y también rechaza reutilizar el hash de iOS 6.1.6 (`e70b020bc8...`) como si fuera de iOS 9.3.5.
3. **Niveles de validación claramente separados**:
   - **Nivel 1 (Ejecutado en esta sesión en Windows)**: Pruebas repetibles de lógica de fechas civiles (`America/Guayaquil`), eventos ficticios en español y validación estática del contrato `ipad2-ios9-dev` (`1024×768@1`, `UIDeviceFamily=2`, orientación horizontal, bloqueo de placeholders de sysroot). **No prueba el runtime nativo.**
   - **Nivel 2 (Pendiente en Mac cuando esté online)**: Compilación de objetos `armv7` (`.o` de C y `libpocket_native_program.a` de Rust) y compilación del paquete `.pocket` / `.pak`.
   - **Nivel 3 (Pendiente de insumo real iOS 9.3.5 en Mac)**: Enlace Mach-O (`ld-classic`) contra `.tbd` reales de iOS 9.3.5 (`iPhoneOS9.3.sdk` o `dyld_shared_cache_armv7` del iPad 2) y firma con `ldid -S`.
   - **Nivel 4 (Pendiente en iPad 2 físico)**: Instalación del `.ipa` / `.app` y ejecución real en `iPad2,1`–`iPad2,4` con iOS 9.3.5 (`13G36`) verificando `CAEAGLLayer` a `1024×768@1` y entrada táctil.

---

## 6. Comandos Reproducibles para Revisión del Coordinador (Fase Futura en Mac)

> **Nota:** El Mac se reporta actualmente offline. Los siguientes comandos **no han sido ejecutados en el Mac** y se entregan para revisión del coordinador.

### Paso 1: Inspección y generación determinista de hashes desde insumo real en el Mac
Si se dispone de `iPhoneOS9.3.sdk` oficial o del `dyld_shared_cache_armv7` extraído del iPad 2 (`9.3.5`, `13G36`):

```bash
# Verificar identidad del SystemVersion.plist del iPad 2 (si se usa cache del dispositivo)
plutil -p SystemVersion.plist
# Debe mostrar: "ProductVersion" => "9.3.5", "ProductBuildVersion" => "13G36"

# Calcular SHA-256 real de los 6 stubs .tbd de iOS 9.3 (desde iPhoneOS9.3.sdk o extraídos con dyld-360.22):
shasum -a 256 \
  "$IOS9_SYSROOT/System/Library/Frameworks/UIKit.framework/UIKit.tbd" \
  "$IOS9_SYSROOT/System/Library/Frameworks/Foundation.framework/Foundation.tbd" \
  "$IOS9_SYSROOT/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics.tbd" \
  "$IOS9_SYSROOT/System/Library/Frameworks/OpenGLES.framework/OpenGLES.tbd" \
  "$IOS9_SYSROOT/usr/lib/libSystem.tbd" \
  "$IOS9_SYSROOT/usr/lib/libobjc.tbd"
```

### Paso 2:Ejecución de la suite de pruebas en el Mac con Bun
```bash
bun test ./tests/calendar.test.ts
```

### Paso 3: Compilación del paquete `.pocket` (JS + `.pak` con glifos en español horneados) para `ipad2-ios9-dev`
```bash
# Dentro del workspace con upstream-pocketjs y el perfil ipad2-ios9-dev registrado:
bun upstream-pocketjs/tools/pocket.ts compile \
  --project-root . \
  --config ./programs/ipad2/pocket.host.config.ts \
  --out ./dist/ipad2-ios9
```

### Paso 4: Enlace Mach-O ARMv7 PIE para iOS 9.3.5 (una vez verificado `$IOS9_SYSROOT`)
```bash
xcrun ld-classic \
  -arch armv7 \
  -syslibroot "$IOS9_SYSROOT" \
  -L/usr/lib -F/System/Library/Frameworks \
  -iphoneos_version_min 9.3 \
  -pie \
  -no_uuid -no_function_starts -no_data_in_code_info \
  -no_source_version -no_compact_unwind -no_adhoc_codesign -no_encryption \
  -o dist/ipad2-ios9/PocketJSCalendario.app/PocketJSCalendario \
  runtime.o pocket_qjs_program.o pocket_guest_quickjs.o offload_posix.o libc.o \
  -force_load libpocket_native_program.a \
  quickjs-quickjs.o quickjs-cutils.o quickjs-dtoa.o quickjs-libregexp.o quickjs-libunicode.o \
  -sectcreate __DATA __pocket_js app.js.bin \
  -sectcreate __DATA __pocket_pak app.pak \
  -framework UIKit -framework Foundation -framework CoreGraphics -framework OpenGLES \
  -lobjc -lSystem

chmod 755 dist/ipad2-ios9/PocketJSCalendario.app/PocketJSCalendario
ldid -S dist/ipad2-ios9/PocketJSCalendario.app/PocketJSCalendario
```
