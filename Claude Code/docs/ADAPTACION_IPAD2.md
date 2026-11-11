# iPad 2 / iOS 9.3.5 frente al host verificado `ipodtouch4-dev`

> **Nota de la fase 3:** el perfil propuesto `ipad2-dev` de la §2 pasa a ser `perfiles/ipad2-ios9-dev/`. El análisis
> de insumos, extractor, Csu, libgcc y PIE está en [INFORME_IOS9.md](INFORME_IOS9.md). La §4 (pasos 3 y 5) mencionaba
> el render `web-app`; ese camino ya no se sigue, porque el encargo pide no desarrollar alternativas web.

Fuente: `upstream/pocketjs`, clon de solo lectura de https://github.com/pocket-nexus/pocketjs en el
commit **`fddc5f38696bfc835ec75f6a4d151d5dcf97783e`** (2026-11-08T20:54:01+08:00). Las rutas `archivo:línea`
de abajo se refieren a ese commit. **Nada de esto se ha probado en un iPad.** La compatibilidad y la
instalabilidad en iOS 9.3.5 siguen sin demostrarse.

## 1. Lo que el upstream comprueba de verdad

| Hecho | Evidencia |
|---|---|
| Hay un host privado `ipodtouch4-dev`: `iPod4,1`, iOS 6.1.6 `10B500`, UIKit + OpenGL ES 1.1, QuickJS. | `docs/IPODTOUCH4.md` |
| Viewports admitidos: solo `[320,480]` y `[480,320]`, `rasterDensity: 2`, panel `[640,960]`. | `hosts/ipodtouch4-dev/pocket.host.json` |
| El runtime genérico rechaza cualquier otro plan: «this panel is 320x480 or 480x320 at 2». | `programs/ipodtouch4/host.c:726-735` |
| El drawable GL debe medir exactamente lógico × densidad. | `host.c:877-878` |
| El horizontal se hace girando la vista 90° dentro de una ventana vertical. El plist declara solo vertical. | `host.c:1375-1416`, `programs/ipodtouch4/Info.plist` |
| `UIDeviceFamily = [1]` (iPhone/iPod) y `MinimumOSVersion 6.0`, fijos también en el repack. | `Info.plist`, `tools/repack/ipod.ts:100-106` |
| Iconos de 57/114 px y `Default@2x.png` / `Default-568h@2x.png`. Repack: «plan is not 320x480 or 480x320 at density 2». | `tools/repack/ipod.ts:45-51,114-135` |
| Compila para `armv7-apple-ios6.0` y enlaza con `-no_pie` usando `ld-classic`. | `tools/ipodtouch4.ts:740,896`, `tools/build/toolchains/ios6/manifest.json` |
| Sysroot: 7 archivos `.tbd` con SHA-256 fijados, sacados del shared cache del iPod4,1 6.1.6, con la identidad del cache fijada. | `tools/build/toolchains/ios6/manifest.json` |
| El sysroot solo se obtiene del dispositivo (`prepare-sysroot --device`) o de una copia existente del cache (`POCKETJS_IOS6_SHARED_CACHE`). | `docs/IPODTOUCH4.md`, `tools/ios6-setup.ts:135-145` |
| El despliegue exige `uname -m = iPod4,1`, AppSync Unified, SSH y `MobileInstallationInstall`. | `tools/ipodtouch4.ts:680`, `programs/ipodtouch4/installer.c:134` |
| Rust: estable `1.98.1` (`rust-toolchain.toml`) más `BUILD_STD_NIGHTLY = nightly-2026-07-02` para `-Zbuild-std`. | `tools/build/toolchains/rust.ts:2` |
| Bun fijado: `1.4.2`. | `.bun-version` |
| **El reloj de PocketJS es un contador de fotogramas** (`virtualNow = frame/hz`). `Date.now()` no está bloqueado, pero queda fuera del modelo determinista. | `framework/src/clock.ts:1-14`, `docs/DETERMINISM.md:215` |
| Los glifos se hornean en el build a partir de los literales y de `fonts.json` junto a la entrada. | `tools/build.ts:347-356`, `framework/compiler/font-config.ts` |
| **No existe un host iPad.** iPod Nano (`hosts/ipodnano`) es otro port y no tiene nada que ver con iOS. | `hosts/` |

Ejecutado en Windows contra este upstream:
`pocket check --host-config programs/ipodtouch4/pocket.host.config.ts` con la app de 1024x768 →
**`viewport.logicalUnsupported … target does not support logical viewport 1024x768`**. Hace falta un host nuevo.

## 2. Host `ipad2-dev` propuesto (no escrito en el upstream ni compilado)

Contrato propuesto: [`ipad2/pocket.host.json`](../ipad2/pocket.host.json) (1024x768, densidad 1, panel 768x1024).
Hay que crear un programa hermano de `programs/ipodtouch4` en un fork local. **No se toca el upstream ni sus remotos.**

| # | Cambio | Dónde (commit fddc5f3) |
|---|---|---|
| 1 | Registrar el id `ipad2-dev` y su `pocket.host.json`. | `hosts/ids.ts:6`, `hosts/index.ts:17,34` |
| 2 | Admisión: aceptar `1024x768` (y `768x1024`) solo con densidad 1. | copia de `host.c:726-735` |
| 3 | Ventana por defecto antes de leer el plan: 768x1024 @1, no 320x480 @2. | copia de `host.c:74-94` |
| 4 | Con densidad 1 no se llama a `setContentScaleFactor:` (ya lo cubre `if (POCKET_RASTER_DENSITY > 1)`). Hay que cambiar el texto del error «Retina drawable». | `host.c:1036,1418` |
| 5 | Mantener **solo vertical** en el plist y la rotación manual de la vista. En iOS 8+ `UIScreen.bounds` depende de la orientación de la interfaz; con interfaz fija en vertical sigue siendo 768x1024 y el drawable de la vista girada sale 1024x768. **Probable, no probado.** | `host.c:1375-1416` |
| 6 | Info.plist y repack: `UIDeviceFamily = [2]`. Sin esto, iOS ejecuta la app en **modo compatibilidad iPhone** (320x480 ampliado). | `Info.plist`, `tools/repack/ipod.ts:101` |
| 7 | Iconos de iPad: 72 px (iOS 6) y 76 px (iOS 7+), más una imagen de arranque `Default-Portrait~ipad.png` de 768x1024. | `tools/repack/ipod.ts:45-51,114-118` |
| 8 | Herramientas de dispositivo: `uname -m` debe aceptar `iPad2,1`…`iPad2,4`. **No se implementa**, porque instalar en el iPad está fuera de este encargo. | `tools/ipodtouch4.ts:678-680` |

### Riesgos en iOS 9.3.5 que solo una prueba en el dispositivo puede resolver
- **`-no_pie`**: binario no PIE de 32 bits enlazado contra el SDK de iOS 6. iOS 9 lo carga en armv7 según mi
  conocimiento, sin verificar.
- **Arranque con Csu-76 y `crt1` de iOS 6** frente al dyld de iOS 9.
- **`MobileInstallationInstall`** (el installer del upstream) se retiró en iOS 8 según mi conocimiento, sin verificar.
  El camino de instalación del upstream no sirve tal cual en iOS 9. Cualquier alternativa necesita AppSync, SSH o
  `uicache`, cosas que este encargo prohíbe tocar.
- **OpenGL ES 1.1** en iOS 9: el framework sigue presente (no se retira hasta mucho después). El host exige el camino
  GLES1, que no se ha probado en el SGX543MP2.
- **CPU**: el target JSON usa `cpu: cortex-a8` (`tools/build/toolchains/ios/armv7-apple-ios.json`). El A5 es Cortex-A9,
  con el mismo ARMv7-A + NEON, así que debería ejecutarse sin cambios.
- **Hora de pared**: QuickJS saca `Date.now()` de `gettimeofday`, que el host ya usa (`host.c:272`). La app lo necesita;
  si diera 0 o NaN, muestra «Hora no disponible» en vez de una fecha falsa.

## 3. Sysroot: legitimidad y hashes

- **Camino A (recomendado):** reutilizar **el mismo** sysroot iOS 6.1.6 ya fijado, sin tocar ni un hash:
  los mismos 7 `.tbd`, `minimumVersion 6.0` y `ld-classic`. Las API que usa el host (UIKit, Foundation,
  CoreGraphics, OpenGLES, libSystem, libobjc) existen en iOS 9 y Apple mantiene la compatibilidad binaria hacia atrás
  para ellas. Origen legítimo: la copia del cache que Joel ya tiene en el Mac para el iPod touch 4. Se pasa con
  `POCKETJS_IOS6_SHARED_CACHE` o se queda en `~/.cache/pocket-nexus/ios6`. **No se lee del iPad** y **no se redistribuye**.
- `prepareSysroot` aborta si la identidad del cache no coincide con
  `e70b020bc82c1823c551e9359c446dc072940d26e889742db652c4eae3dfa5de` (`tools/ios6-setup.ts:145`). Ese control no se relaja.
- **Camino B (solo si A falla en el iPad):** un perfil `iphoneos-9.3.5` **aparte**, con su propio manifiesto. El origen
  sería el shared cache del IPSW oficial del iPad 2 (9.3.5). En 32 bits el rootfs de ese IPSW suele estar cifrado y usar
  claves de terceros es decisión de Joel. El otro origen posible es el `iPhoneOS9.3.sdk` de Xcode 7.3.1, que se descarga
  con Apple ID; eso implica una cuenta, así que tampoco se hace aquí.

## 4. Compilación futura en el Mac (M4, macOS 26.6.2)

En Windows se ejecutó el paso **2** (y el `compile` de `web-app`). Los demás pasos están sin ejecutar.

```sh
cd "<carpeta del proyecto>"
# 0. Versiones (sin instalar nada global)
bun --version                                  # 1.4.2 (= upstream/.bun-version)
rustup toolchain list                          # nightly-2026-07-02 (BUILD_STD_NIGHTLY) y 1.98.1 (rust-toolchain.toml)
rustup component list --toolchain nightly-2026-07-02 | grep 'rust-src (installed)'
ldid 2>&1 | head -1                            # 2.1.5-procursus7
# Si falta la 1.98.1 estable, rustup la descargará al entrar en upstream/: hay que pedir permiso antes.

# 1. Upstream fijado (ya clonado en Windows; en el Mac se clona igual, sin push)
git -C upstream/pocketjs rev-parse HEAD        # fddc5f38696bfc835ec75f6a4d151d5dcf97783e
(cd upstream/pocketjs && bun install --frozen-lockfile --ignore-scripts)

# 2. Lógica y app (lo mismo que se ejecutó en Windows)
bun test ./tests
bun upstream/pocketjs/tools/pocket.ts check   --manifest app/calendario/pocket.app.json --project-root . --target web-app
bun upstream/pocketjs/tools/pocket.ts compile --manifest app/calendario/pocket.app.json --project-root . --target web-app \
    --outdir .pocket-build/web-app --output dist/web-app/calendario.pocket

# 3. Render con el núcleo PocketJS real en navegador (sigue siendo DEMO, no prueba nativa): Rust 1.98.1 + wasm32
bun upstream/pocketjs/tools/pocket.ts build --target web-app --pocket dist/web-app/calendario.pocket --out dist/web-runtime

# 4. Sysroot iOS 6.1.6 con hashes fijados (camino A)
(cd upstream/pocketjs && bun ipodtouch4 setup-sources)
(cd upstream/pocketjs && POCKETJS_IOS6_SHARED_CACHE=<copia legítima existente> bun ipodtouch4 prepare-sysroot)
(cd upstream/pocketjs && bun ipodtouch4 doctor)   # NOTA: doctor también intenta hablar con un iPod; sin dispositivo, informa

# 5. iPad: hace falta el fork ipad2-dev de la §2 (pendiente). Con él, el patrón documentado sería:
#    bun tools/pocket.ts build   --config programs/ipad2/pocket.host.config.ts --out dist/ipad2-runtime
#    bun tools/pocket.ts compile --manifest <app>/pocket.app.json --project-root <proyecto> \
#        --host-config programs/ipad2/pocket.host.config.ts --output dist/calendario-ipad2.pocket
#    bun tools/pocket.ts pack    --config programs/ipad2/pocket.host.config.ts --runtime dist/ipad2-runtime/runtime \
#        --pocket dist/calendario-ipad2.pocket --out dist/calendario-ipad2.ipa

# 6. Comprobaciones estáticas (sin dispositivo)
otool-classic -hv  <Payload/X.app/X>           # ARM V7, MH_EXECUTE, sin PIE
otool-classic -l   <binario> | grep -A3 LC_VERSION_MIN_IPHONEOS   # 6.0
lipo -info <binario>                           # solo armv7
codesign -d <binario>                          # Info.plist=not bound (firma ldid -S, como el iPod)
plutil -p <Payload/X.app/Info.plist>           # UIDeviceFamily = (2)
shasum -a 256 dist/calendario-ipad2.ipa
```

Instalar en el iPad (Carbon + untether iocaste) **no forma parte de este encargo**. Cuando Joel lo autorice, la prueba
nativa mínima será:
1. Abre a 1024x768 sin bandas ni modo compatibilidad.
2. Horizontal correcto.
3. Se ven tildes y eñe.
4. «Hoy» coincide con la fecha de Ecuador.
5. Paso de las 23:59 a las 00:00 con la app abierta.
6. Volver tras suspenderla al día siguiente.
7. Estado y captura con el equivalente de `status`/`capture`.
