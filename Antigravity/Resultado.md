# Resultado de la Entrega — Calendario Semanal PocketJS para iPad 2 (iOS 9.3.5 ARMv7)

## 1. Resumen Ejecutivo y Declaración de Honestidad

1. **Continuación en la misma sesión conservando el trabajo previo**:
   - Se conservaron íntegros todos los archivos de la entrega inicial (fuentes nativas PocketJS en [`src/`](./src/), manifiesto [`pocket.app.json`](./pocket.app.json), contrato [`hosts/ipad2-ios9-dev/pocket.host.json`](./hosts/ipad2-ios9-dev/pocket.host.json), maqueta separada [`demo/index.html`](./demo/index.html) y registros del directorio).
   - Se elaboró el **Informe de Viabilidad y Especificación Técnica para iOS 9.3.5** en:
     - **[`docs/INFORME_VIABILIDAD_IOS9_IPAD2.md`](./docs/INFORME_VIABILIDAD_IOS9_IPAD2.md)**
2. **Honestidad sobre estado de ejecución, hardware y Mac offline**:
   - **No se afirma ni promete compatibilidad ni instalabilidad comprobadas en el iPad 2 físico.**
   - **El Mac se encuentra actualmente offline**, y las versiones de herramientas mencionadas previamente (`Bun 1.4.2`, `Rust nightly-2026-07-02`, `ldid`, `CLT`, `ld-classic`) no constituyen prueba de estado actual ni de ejecución en Mac. **Ningún comando fue ejecutado en el Mac ni en el iPad.**
   - **Las pruebas ejecutadas realmente en esta sesión (`9/9 PASS` en Windows PowerShell)** validan la lógica de fechas civiles en `America/Guayaquil` (`UTC-05:00`), los eventos ficticios en español y el contrato estático aislado `ipad2-ios9-dev`, pero **no prueban la compilación de objetos ARMv7, ni el enlace contra UIKit, ni la ejecución del runtime nativo en el iPad 2**.

---

## 2. Explicación del Diff Aplicado en Esta Fase (Verificación Frente a Upstream)

Tras contrastar nuestros archivos preliminares de `programs/ipad2/` contra el código real de [`upstream-pocketjs/`](./upstream-pocketjs/) (sin hacer nuevos clones ni tocar `tools/build/toolchains/ios6/manifest.json`), se aplicaron los siguientes cambios aislados:

1. **Nuevo informe técnico iOS 9.3.5 ([`docs/INFORME_VIABILIDAD_IOS9_IPAD2.md`](./docs/INFORME_VIABILIDAD_IOS9_IPAD2.md))**:
   - Documenta por qué se conservan el backend **ARMv7 / QuickJS** (`quickjs-rs` + `pocket_qjs_program.c` + `programs/native/runtime` con `gles1` + `libc.c`) y el renderer **UIKit / OpenGL ES 1.1** (`programs/ipodtouch4/host.c` y `runtime.c`) bajo un perfil independiente `ipad2-ios9-dev`.
   - Demuestra por qué el instalador privado de iOS 6 ([`upstream-pocketjs/programs/ipodtouch4/installer.c`](./upstream-pocketjs/programs/ipodtouch4/installer.c) y [`tools/ipodtouch4-installation.ts`](./upstream-pocketjs/tools/ipodtouch4-installation.ts)) **NO es compatible con iOS 9.3.5**: en iOS 8/9 desapareció `/var/mobile/Library/Caches/com.apple.mobile.installation.plist` y las apps `User` ya no residen en `/var/mobile/Applications/<UUID>/<App>.app`, sino en contenedores separados (`/var/containers/Bundle/Application/<UUID-A>` y `/var/mobile/Containers/Data/Application/<UUID-B>`).
   - Define los **insumos mínimos reales** para `ipad2-ios9-dev` (sin repetir la búsqueda agotada del firmware de iPod/iOS 6):
     - **Opción A**: SDK oficial histórico de Apple `iPhoneOS9.3.sdk` (Xcode 7.3.1 desde `developer.apple.com/xcode/resources/`, cuenta gratuita de Apple, sin espejos de terceros).
     - **Opción B**: `/System/Library/Caches/com.apple.dyld/dyld_shared_cache_armv7` + `/System/Library/CoreServices/SystemVersion.plist` (`9.3.5` build `13G36`) propios del iPad 2, extraídos con `dyld-360.22` o `dsc_extractor.bundle` de Xcode.
   - Analiza la tabla completa de símbolos de `UIKit`, `Foundation`, `CoreGraphics`, `OpenGLES`, `libSystem.B.dylib` y `libobjc.A.dylib`, la obligatoriedad de `libc.c` (`clock_gettime` no existe en iOS 9.3.5), el paso a `-pie` (`MH_PIE`) y el uso de `LC_MAIN` con `-iphoneos_version_min 9.3` (que elimina la dependencia de `Csu-76` `crt1.3.1.o` y `-lgcc_s.1`).
2. **Nuevo módulo de contrato aislado ([`programs/ipad2/ipad2-ios9-contract.ts`](./programs/ipad2/ipad2-ios9-contract.ts)) y plantilla sin hashes inventados ([`programs/ipad2/ios9-manifest.unverified.json`](./programs/ipad2/ios9-manifest.unverified.json))**:
   - Implementa [`admitIpad2Surface`](./programs/ipad2/ipad2-ios9-contract.ts#L80-L119) (`1024×768@1` y `768×1024@1`, rechazando `320×480@2` y cualquier dimensión `> 1024`), [`validateExternalAppDescriptor`](./programs/ipad2/ipad2-ios9-contract.ts#L125-L138) y [`verifyIos9SysrootManifest`](./programs/ipad2/ipad2-ios9-contract.ts#L181-L218) (que rechaza explícitamente placeholders `UNVERIFIED_...` y prohíbe reutilizar el hash de iOS 6.1.6).
3. **Corrección de [`programs/ipad2/ipad2-app.json`](./programs/ipad2/ipad2-app.json)**:
   - Actualizado para incluir los 9 campos obligatorios de `EXTERNAL_FIELDS` exigidos por [`readExternalIPodTouch4App`](./upstream-pocketjs/tools/ipodtouch4.ts#L117-L215) (`id`, `manifest`, `bundleId`, `bundleName`, `executable`, `title`, `scheme`, `receiptSlug`, `actionName`).
4. **Corrección de [`programs/ipad2/pocket.host.config.ts`](./programs/ipad2/pocket.host.config.ts), [`programs/ipad2/Info.plist`](./programs/ipad2/Info.plist) y [`programs/ipad2/host-ipad2-adapter.patch`](./programs/ipad2/host-ipad2-adapter.patch)**:
   - `pocket.host.config.ts` usa ahora `defineHostConfig({ host: "../../hosts/ipad2-ios9-dev/pocket.host.json" })` igual que upstream.
   - `Info.plist` declara `UIDeviceFamily = [2]`, `MinimumOSVersion = 9.3`, `CFBundleURLTypes` y orientación horizontal (`UIInterfaceOrientationLandscapeRight`, `UIInterfaceOrientationLandscapeLeft`).
   - `host-ipad2-adapter.patch` fue alineado exactamente con las líneas reales de `upstream-pocketjs/programs/ipodtouch4/host.c` (`g_package.view_width`, `g_package.view_height`, `g_package.raster_density`) y `tools/repack/ipod.ts` (`SURFACES`), sin tocar ningún hash de `ios6/manifest.json`.

---

## 3. Pruebas Realmente Ejecutadas y Resultados Obtenidos

Se ejecutó localmente en Windows PowerShell el script [`tests/run-tests.ps1`](./tests/run-tests.ps1):

```text
Comando ejecutado:
powershell -NoProfile -ExecutionPolicy Bypass -File "C:\Users\lopez\OneDrive\Desktop\Temporal\Calendario iPad\Antigravity\tests\run-tests.ps1"

Salida real:
=== EJECUCION DE PRUEBAS AUTOMATIZADAS: CALENDARIO POCKETJS iPad 2 ===
(Nota: Estas pruebas validan logica civil y contratos estaticos; NO sustituyen la prueba de runtime nativo en iPad 2)
[PASS] 1. Conversion exacta de epoch UTC a hora civil America/Guayaquil (UTC-05:00)
[PASS] 2. Transicion exacta de dia civil a medianoche de America/Guayaquil (05:00:00Z UTC)
[PASS] 3. Calculo de semana civil ISO (Lunes a Domingo), cruces de mes y anos bisiestos
[PASS] 4. Eventos de dia completo (un dia y multi-dia) y eventos por horas
[PASS] 5. Separacion estricta entre reloj por fotogramas (60 Hz) y reloj civil (America/Guayaquil)
[PASS] 6. Etiquetado explicito de DATOS FICTICIOS (21 eventos) y glifos en espanol con tildes y eñe
[PASS] 7. Contrato PocketJS: 1024x768 densidad 1, protocolo tactil 10 bits (<= 1024) e Info.plist UIDeviceFamily=2
[PASS] 8. Validacion de tokens Tailwind de PocketJS en src/app.tsx y separacion de demo/index.html
[PASS] 9. Contrato ipad2-ios9-dev: EXTERNAL_FIELDS, orientacion horizontal, ios6 intacto y rechazo de placeholders iOS 9
=== RESULTADO FINAL: 9/9 PRUEBAS SUPERADAS SIN ERRORES ===
```

---

## 4. Archivos Producidos y Conservados

- **Informe de Viabilidad iOS 9.3.5 (Nuevo en Fase 2)**:
  - [`docs/INFORME_VIABILIDAD_IOS9_IPAD2.md`](./docs/INFORME_VIABILIDAD_IOS9_IPAD2.md)
- **Contratos y Adaptación `ipad2-ios9-dev` (Actualizados y verificados en Fase 2)**:
  - [`hosts/ipad2-ios9-dev/pocket.host.json`](./hosts/ipad2-ios9-dev/pocket.host.json)
  - [`programs/ipad2/ipad2-ios9-contract.ts`](./programs/ipad2/ipad2-ios9-contract.ts)
  - [`programs/ipad2/ios9-manifest.unverified.json`](./programs/ipad2/ios9-manifest.unverified.json)
  - [`programs/ipad2/pocket.host.config.ts`](./programs/ipad2/pocket.host.config.ts)
  - [`programs/ipad2/Info.plist`](./programs/ipad2/Info.plist)
  - [`programs/ipad2/ipad2-app.json`](./programs/ipad2/ipad2-app.json)
  - [`programs/ipad2/host-ipad2-adapter.patch`](./programs/ipad2/host-ipad2-adapter.patch)
- **Código Fuente PocketJS Nativo y Lógica Civil `America/Guayaquil` (Conservados)**:
  - [`pocket.app.json`](./pocket.app.json), [`package.json`](./package.json), [`tsconfig.json`](./tsconfig.json)
  - [`src/main.tsx`](./src/main.tsx), [`src/app.tsx`](./src/app.tsx)
  - [`src/calendar/civil-time.ts`](./src/calendar/civil-time.ts), [`src/calendar/fictitious-data.ts`](./src/calendar/fictitious-data.ts), [`src/calendar/calendar-model.ts`](./src/calendar/calendar-model.ts)
- **Pruebas Repetibles y Demo Visual Separada**:
  - [`tests/calendar.test.ts`](./tests/calendar.test.ts)
  - [`tests/run-tests.ps1`](./tests/run-tests.ps1)
  - [`demo/index.html`](./demo/index.html)

---

## 5. Pendientes Exactos y Bloqueos Actuales

1. **Insumo propietario real de iOS 9.3.5 ausente en este entorno Windows**:
   - No se dispone aquí de `iPhoneOS9.3.sdk` oficial de Apple (Xcode 7.3.1) ni del archivo `/System/Library/Caches/com.apple.dyld/dyld_shared_cache_armv7` + `SystemVersion.plist` del iPad 2 (`9.3.5` / `13G36`).
   - Conforme a las reglas del encargo, [`programs/ipad2/ios9-manifest.unverified.json`](./programs/ipad2/ios9-manifest.unverified.json) mantiene el requisito explícito `UNVERIFIED_REQUIRES_REAL_IOS9_3_5_...` sin inventar hashes ni aceptar placeholders como validación.
2. **Mac offline y verificación de herramientas en macOS**:
   - Cuando el coordinador disponga del Mac online y de uno de los dos insumos reales (Opción A o B de [`docs/INFORME_VIABILIDAD_IOS9_IPAD2.md`](./docs/INFORME_VIABILIDAD_IOS9_IPAD2.md)), deberá:
     1. Generar y fijar los hashes SHA-256 reales de los 6 `.tbd` de iOS 9.3.5.
     2. Ejecutar `bun test ./tests/calendar.test.ts`.
     3. Compilar el paquete `.pocket` (`1024×768@1`) y enlazar el binario Mach-O `armv7` con `-iphoneos_version_min 9.3 -pie`.
     4. Probar la instalación y el renderizado `CAEAGLLayer` (`1024×768@1`) en el iPad 2 físico con iOS 9.3.5 (`13G36`).
