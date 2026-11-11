# Calendario Semanal PocketJS para iPad 2 (ARMv7 32-bit · iOS 9.3.5)

Aplicación personalizada de calendario semanal horizontal (**1024×768**, **densidad 1**) con panel lateral **«Hoy»**, tipografía grande en español (con tildes y `ñ`/`Ñ`), hora civil fija en **`America/Guayaquil` (`UTC-05:00`)** separada estrictamente del reloj por fotogramas (`60 Hz`), y **datos 100 % ficticios etiquetados explícitamente**.

Preparada sobre fuentes reales de [PocketJS (`pocket-nexus/pocketjs`)](https://github.com/pocket-nexus/pocketjs) verificadas en [`upstream-pocketjs/`](./upstream-pocketjs/) y analizadas en detalle para **iOS 9.3.5 (`13G36`)** bajo el perfil independiente **`ipad2-ios9-dev`** en [`docs/INFORME_VIABILIDAD_IOS9_IPAD2.md`](./docs/INFORME_VIABILIDAD_IOS9_IPAD2.md).

> **Aviso de honestidad técnica y alcance:**
> - Este repositorio fue preparado y verificado en **Windows** dentro de su propio directorio de trabajo aislado.
> - **No se ha compilado un `.ipa` en Windows**, **no se han ejecutado comandos en el Mac** (actualmente reportado offline) ni se ha ejecutado en un iPad 2 físico.
> - **No se declara compatibilidad ni instalabilidad comprobada en hardware real**; las pruebas ejecutadas en Windows (`9/9 PASS`) validan la lógica de fechas civiles y el contrato estático `ipad2-ios9-dev`, pero **no sustituyen el enlace Mach-O contra UIKit ni la prueba del runtime nativo en el iPad 2**.
> - El archivo [`demo/index.html`](./demo/index.html) es exclusivamente una **maqueta visual de navegador** y **no constituye prueba de ejecución nativa en iOS**.

---

## 1. Estructura del Proyecto

| Archivo / Ruta | Propósito |
| :--- | :--- |
| [`docs/INFORME_VIABILIDAD_IOS9_IPAD2.md`](./docs/INFORME_VIABILIDAD_IOS9_IPAD2.md) | **Informe técnico Fase 2 (iOS 9.3.5)**: Viabilidad de conservar ARMv7/QuickJS y UIKit/GLES 1.1, perfil independiente `ipad2-ios9-dev`, insumos mínimos reales (SDK Xcode 7.3.1 o `dyld_shared_cache_armv7` propio del iPad 2), extractor `dyld-360.22`, símbolos, `PIE`, `Csu`, `libgcc`/`builtins` e incompatibilidad del instalador privado iOS 6 en iOS 9. |
| [`pocket.app.json`](./pocket.app.json) | Manifiesto de aplicación PocketJS (`pocket: 2`, framework `solid`, `tickHz: 60`, vista fija nativa `1024×768`, capacidades `input.touch` y `text.glyphs.baked`). |
| [`hosts/ipad2-ios9-dev/pocket.host.json`](./hosts/ipad2-ios9-dev/pocket.host.json) | Contrato de host `pocket-host/2` para iPad 2 (`logicalViewports: [[1024, 768], [768, 1024]]`, `rasterDensity: 1`, `panel.primary: [1024, 768]`, `coordinateBits: 10`). |
| [`programs/ipad2/ipad2-ios9-contract.ts`](./programs/ipad2/ipad2-ios9-contract.ts) | Contrato aislado de admisión de superficie (`1024×768@1`), validación de `EXTERNAL_FIELDS` y verificador de manifiesto de sysroot iOS 9 que rechaza placeholders. |
| [`programs/ipad2/ios9-manifest.unverified.json`](./programs/ipad2/ios9-manifest.unverified.json) | Plantilla explícita de manifiesto para `ipad2-ios9-dev` sin hashes inventados (bloqueada deliberadamente hasta contar con el insumo real verificado de iOS 9.3.5). |
| [`programs/ipad2/pocket.host.config.ts`](./programs/ipad2/pocket.host.config.ts) | Configuración `defineHostConfig` apuntando a `../../hosts/ipad2-ios9-dev/pocket.host.json`. |
| [`programs/ipad2/Info.plist`](./programs/ipad2/Info.plist) | `Info.plist` para iPad nativo (`UIDeviceFamily = [2]`, `MinimumOSVersion = 9.3`, `armv7`, `opengles-1`, orientación horizontal `LandscapeRight`/`LandscapeLeft`). |
| [`programs/ipad2/ipad2-app.json`](./programs/ipad2/ipad2-app.json) | Descriptor de aplicación externa con los 9 campos obligatorios de `EXTERNAL_FIELDS` (`upstream-pocketjs/tools/ipodtouch4.ts`). |
| [`programs/ipad2/host-ipad2-adapter.patch`](./programs/ipad2/host-ipad2-adapter.patch) | Diff de referencia verificado línea por línea frente a `upstream-pocketjs/programs/ipodtouch4/host.c`, `Info.plist` y `tools/repack/ipod.ts` (sin tocar `ios6/manifest.json`). |
| [`src/main.tsx`](./src/main.tsx) | Punto de entrada nativo PocketJS (`render(App)` desde `@pocketjs/framework/solid`). |
| [`src/app.tsx`](./src/app.tsx) | Interfaz nativa PocketJS (`View`, `Text`, `onFrame`, `virtualNow`, `simulationHz`, `reportAppAction`) en lienzo `1024×768` densidad 1. |
| [`src/calendar/civil-time.ts`](./src/calendar/civil-time.ts) | Cálculo puro de fecha/hora civil en `America/Guayaquil` (`UTC-05:00`), semanas ISO (Lunes–Domingo), detección de medianoche civil y separación `DualClockState`. |
| [`src/calendar/fictitious-data.ts`](./src/calendar/fictitious-data.ts) | Conjunto de 21 eventos **100 % ficticios** etiquetados con `isFictitious: true` y `badge: "[FICTICIO]"`. |
| [`src/calendar/calendar-model.ts`](./src/calendar/calendar-model.ts) | Construcción del modelo de vista semanal de 7 columnas (`714px`) + panel lateral «Hoy» (`310px`). |
| [`tests/calendar.test.ts`](./tests/calendar.test.ts) | Suite de pruebas repetibles en TypeScript (fechas civiles + contrato `ipad2-ios9-dev`). |
| [`tests/run-tests.ps1`](./tests/run-tests.ps1) | Suite de pruebas repetibles para Windows PowerShell (`9/9` pruebas superadas localmente). |
| [`demo/index.html`](./demo/index.html) | Previsualización visual HTML/CSS/JS de `1024×768` densidad 1, explícitamente separada de la validación nativa iOS. |
| [`Resultado.md`](./Resultado.md) | Informe de evidencias, explicación de diffs entre fases, resultados reales de pruebas, supuestos, pendientes y bloqueos. |

---

## 2. Resumen de Viabilidad iOS 9.3.5 (`ipad2-ios9-dev`)

Consulta el análisis completo en [`docs/INFORME_VIABILIDAD_IOS9_IPAD2.md`](./docs/INFORME_VIABILIDAD_IOS9_IPAD2.md):

1. **Se conserva el backend ARMv7 / QuickJS y el renderer UIKit / OpenGL ES 1.1 (`host.c`, `runtime.c`, `libc.c`)**:
   - El SoC Apple A5 del iPad 2 (`iPad2,1`–`iPad2,4`) ejecuta código Mach-O `armv7` de 32 bits en iOS 9.3.5 (`13G36`) y soporta `EAGLContext` (`initWithAPI: 1`) sobre `CAEAGLLayer` y `CADisplayLink` a 60 Hz.
   - [`programs/ipodtouch4/libc.c`](./upstream-pocketjs/programs/ipodtouch4/libc.c) (`clock_gettime` sobre `gettimeofday` y `memset_pattern16`) **sigue siendo obligatorio en iOS 9.3.5** porque Apple recién añadió `clock_gettime` en iOS 10.0.
2. **Por qué NO se reutiliza el instalador privado de iOS 6 (`programs/ipodtouch4/installer.c`)**:
   - `installer.c` lee `/var/mobile/Library/Caches/com.apple.mobile.installation.plist` y asume un contenedor único `/var/mobile/Applications/<UUID>/<App>.app`. En iOS 8 e iOS 9.3.5, Apple eliminó ese plist y dividió los contenedores en `/var/containers/Bundle/Application/<UUID-A>` y `/var/mobile/Containers/Data/Application/<UUID-B>`.
3. **Insumos mínimos reales para enlazar `ipad2-ios9-dev` (sin repetir la búsqueda agotada de iOS 6)**:
   - **Opción A**: SDK oficial histórico de Apple **`iPhoneOS9.3.sdk`** (incluido en **Xcode 7.3.1**, descargable desde [`https://developer.apple.com/xcode/resources/`](https://developer.apple.com/xcode/resources/) con Apple Account gratuita, sin espejos de terceros).
   - **Opción B**: `dyld_shared_cache_armv7` propio del iPad 2 (`/System/Library/Caches/com.apple.dyld/dyld_shared_cache_armv7`) junto con `/System/Library/CoreServices/SystemVersion.plist` (`9.3.5` / `13G36`), extraído con `dyld-360.22` o `dsc_extractor.bundle` de Xcode.
4. **Enlace PIE y arranque `LC_MAIN` en iOS 9.3.5**:
   - Con `-iphoneos_version_min 9.3`, el enlazador debe usar **`-pie`** (en lugar de `-no_pie` de iOS 6) y emite `LC_MAIN` (haciendo innecesario `Csu-76` `crt1.3.1.o` y `-lgcc_s.1`).

---

## 3. Reproducción de Pruebas Automatizadas

### 3.1. En Windows (PowerShell, ejecutado localmente)
```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\tests\run-tests.ps1
```

### 3.2. En macOS (cuando el Mac esté online y revisado por el coordinador)
```bash
bun test ./tests/calendar.test.ts
```

Los comandos completos para generación determinista del manifiesto iOS 9.3.5, compilación del paquete `.pocket` y enlace Mach-O ARMv7 PIE en el Mac se detallan en la **Sección 6** de [`docs/INFORME_VIABILIDAD_IOS9_IPAD2.md`](./docs/INFORME_VIABILIDAD_IOS9_IPAD2.md).
