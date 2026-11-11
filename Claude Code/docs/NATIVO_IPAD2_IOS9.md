# Adaptación nativa `ipad2-ios9-dev`: host UIKit/GLES 1.1 + núcleo Rust + QuickJS

Fase 4 (2026-11-08). Base: pocket-nexus/pocketjs **`fddc5f38696bfc835ec75f6a4d151d5dcf97783e`**, sin modificar.
Insumo: **SDK iPhoneOS 9.3 de Xcode 7.3.1 (DMG)**, que el coordinador midió en el Mac M4. El SDK no salió del Mac.

> **Estado.** El host existe como código C y su build como código TypeScript, pero **no se ha compilado ni
> enlazado nada de PocketJS para iOS 9**. Ningún binario se ha ejecutado y no hay IPA real. La instalación
> sigue **NO soportada**. Lo único enlazado con el SDK 9.3 es el diagnóstico de 3 líneas del coordinador
> (`minimo.m`), que no es PocketJS.

## 1. Qué hay y dónde

| Pieza | Ruta | Qué es |
|---|---|---|
| Host UIKit/GLES 1.1 | `nativo/ipad2-ios9/host.c` | Fork de `programs/ipodtouch4/host.c`. La diferencia exacta está en `host.c.patch`. |
| Entrada del programa | `nativo/ipad2-ios9/runtime.c` | Fork de `programs/ipodtouch4/runtime.c`; solo cambia el nombre de un helper. Incluye el `host.c` del fork. |
| Build para el Mac | `nativo/herramientas/ipad2-ios9.ts` | `plan` (cualquier sistema) y `compilar` (solo macOS). |
| Lector de TBD | `nativo/herramientas/tbd.ts` | Lee los formatos v1 (Xcode 7), v2, v3 y v4; reexportaciones; símbolos por arquitectura. |
| Comprobador Mach-O | `nativo/herramientas/macho.ts` | Lee los bytes: armv7, PIE, LC_MAIN, versión mínima 9.0 y SDK 9.3, secciones del guest, firma y bibliotecas. |
| Empaquetado | `nativo/herramientas/empaquetar.ts` | Escribe el `.app` y el `.ipa` deterministas **solo si** el ejecutable pasa `macho.ts`. |
| Manifiesto del SDK | `perfiles/ipad2-ios9-dev/toolchain.json` | Hashes medidos y metadatos del DMG. Lo genera `nativo/herramientas/generar_toolchain.ts`. |
| Validador del manifiesto | `perfiles/ipad2-ios9-dev/manifiesto.ts` → `validarManifiestoSdk` | Devuelve errores, pendientes y `aprobado`. |
| Lista de transferencia | `nativo/TRANSFERENCIA.json` | Archivos, SHA-256 y commit base. La genera `nativo/herramientas/lista_transferencia.ts`. |
| Pruebas | `tests/nativo-ipad2-ios9.test.ts` y `tests/ayudas/macho-sintetico.ts` | 61 pruebas; los fixtures sintéticos están marcados como tales. |

## 2. Cambios del host respecto al iPod (`host.c.patch`, +82/−15 líneas)

1. **Admisión del package runtime:** solo `1024x768` @1. Antes eran `320x480`/`480x320` @2. Hasta leer el
   paquete, la ventana vale `768x1024` @1.
2. **Controlador raíz:** iOS 9 lanza `NSInternalInconsistencyException` si una app enlazada con SDK 9.x
   termina el arranque con una ventana sin `rootViewController`. El enlace declara `sdk 9.3`, así que el fork
   registra `PocketJSRuntimeViewController` en tiempo de ejecución, sin metadatos ObjC, igual que las demás clases:
   - `supportedInterfaceOrientations` devuelve `UIInterfaceOrientationMaskPortrait` (2, codificación `I@:`);
   - `shouldAutorotate` devuelve `NO` y `prefersStatusBarHidden` devuelve `YES`;
   - su `view` es un `UIView` de `768x1024`; la vista del runtime (`1024x768`) va dentro con el mismo cuarto de
     vuelta `{0,1,-1,0,0,0}` que el iPod, y se asigna antes de `makeKeyAndVisible`.
3. **Textos de estado:** `POCKETJS / IPAD 2 / IOS 9` y `1024x768`.

Sin cambios: el toque (`locationInView:` en el espacio de la vista girada), el drawable GL
(`1024x768`; densidad 1, así que no se llama a `setContentScaleFactor:`), CADisplayLink a 60 Hz, el registro
de estado y la captura.

## 3. Decisiones de compilación y enlace (en `toolchain.json`; las aplica `planDeComandos`)

| Tema | iPod (upstream) | `ipad2-ios9` | Base de la decisión |
|---|---|---|---|
| Destino | `armv7-apple-ios6.0` | `armv7-apple-ios9.0` | iPad 2 con 9.3.5; el SDK admite hasta 9.3.99 |
| Cabeceras | macOS SDK | macOS SDK (sin cambio) | El host declara sus propios prototipos. El SDK 9.3 no declara `clock_gettime`, que el shim de `libc.c` define |
| Sysroot de enlace | TBD v4 generados del cache iOS 6 | **TBD originales del SDK 9.3** (v1, multiarquitectura) | Hashes medidos |
| Versión en el binario | `-iphoneos_version_min 6.0` | `-platform_version ios 9.0 9.3` | El driver clang dejaba `sdk 9.0` e ignoraba `-sdk_version`. ld-classic directo dejó `sdk 9.3` (evidencia) |
| PIE | `-no_pie` | `-pie` | Diagnóstico mínimo PIE + LC_MAIN, exit 0 |
| Arranque | Csu-76 `start.s` + `dyld_glue`, `-e start` | **LC_MAIN**, sin Csu | iOS ≥ 6 acepta LC_MAIN; el mínimo enlazó así |
| `crt_globals.c` | sí | **no** (activable) | Solo hace falta con crt1/Csu. Se activa si `nm -u` pide `_environ` o `_NXArgc` |
| `libgcc_s.1` | sí | sí | El stub existe en el SDK 9.3 (armv7, armv7s); `informe-simbolos.json` dirá si algo depende solo de él |
| UUID | `-no_uuid` | se conserva | ld64 lo deriva del contenido; sirve para los informes de fallo |
| Firma | `ldid -S` | `codesign --force --sign - --timestamp=none` | La herramienta es de Apple y está en el Mac; no implica que se pueda instalar |
| Instalador | `installer.c` (MobileInstallation iOS 6) | **ninguno** | `INSTALACION.soportada = false` |

**Pendiente de prueba real:** que QuickJS (C), el `.a` de Rust con `compiler_builtins` y el host enlacen sin
símbolos indefinidos contra los TBD v1 del SDK 9.3 con LC_MAIN y PIE. El mínimo del coordinador no lo cubre.

## 4. Lo que se ejecutó en Windows (y qué demuestra)

- **`bun test ./tests`: 160 pass, 0 fail.** Son las 99 pruebas anteriores (lógica del calendario y contrato
  del perfil) y 61 nuevas. **Ninguna compila ni ejecuta el host.** Las nuevas cubren:
  - el parche aplicado con `git apply` sobre el blob del upstream da byte a byte el fork;
  - el código fuente: admisión, controlador, rotación, y que cada `extern`, clase y `dlsym` esté inventariado;
  - `toolchain.json` se regenera desde la evidencia; 16 variantes falsas se rechazan (XIP, SDK=firmware,
    placeholder, hash vacío, hash iOS 6, agente como revisor…);
  - el lector de TBD, sobre fixtures sintéticos con el formato de Xcode 7;
  - el comprobador Mach-O, sobre cabeceras sintéticas: rechaza texto, fat, arm64, armv7s, sin PIE, Csu,
    `sdk 9.0`, `6.0`, `LC_BUILD_VERSION`, sin guest, sin firma y dylibs no previstas;
  - el empaquetado: rechaza texto y Mach-O incorrectos; produce un ZIP determinista que Python valida;
    PNG con CRC correctos;
  - el plan de comandos y su dependencia de las decisiones del manifiesto;
  - **entradas reales**: plan, JS y PAK del `.pocket` real, y cabecera del perfil, con el código del
    upstream y de forma determinista.
- **`ipad2-ios9.ts plan`**: generó `build/ipad2-ios9/plan-comandos.sh` (17 pasos en la fase 4; 20 tras la corrección del §7, **no ejecutados**) y
  `entradas.json`.

## 5. Comandos para el Mac (para revisión del coordinador; NO ejecutados por mí)

```sh
# 0. Directorio de trabajo nuevo con los archivos de nativo/TRANSFERENCIA.json (CopyToBox).
cd "$TRABAJO"
bun --no-env-file nativo/herramientas/lista_transferencia.ts --check     # hashes de lo recibido

# 1. Upstream en el commit base, al lado (checkout propio existente o clon autorizado; sin push).
git -C upstream/pocketjs rev-parse HEAD     # debe imprimir fddc5f38696bfc835ec75f6a4d151d5dcf97783e
git -C upstream/pocketjs status --short     # debe salir vacío
(cd upstream/pocketjs && bun install --frozen-lockfile --ignore-scripts)

# 2. Regresión y comprobaciones sin compilar.
bun test --no-env-file ./tests                                   # se esperan 401 pass (… + 28 de escritorio §14/§16 + 18 de fuente §15/§19 + 11 del cierre N4g + 20 de red host + 14 de desplazamiento §17 + 14 de «dia actual y mes» §18 + 52 de «calendarios reales» §19, Resultado.md)
bun --no-env-file nativo/herramientas/generar_toolchain.ts --check

# 3. Compilación nativa (lo primero que crea un objeto de PocketJS para iOS 9).
SDK="$HOME/Library/Caches/PocketJS setup/SDK iOS 9.3/iPhoneOS9.3.sdk"
QJS="<checkout de quickjs-rs en ba5bdd0dc013518768e76cd9e05cd30ed53dd35b>"   # p. ej. el del iPod en ~/.cache/pocket-nexus/ios6/sources/
bun --no-env-file nativo/herramientas/ipad2-ios9.ts compilar --sdk "$SDK" --quickjs "$QJS" \
    --cargo-home "$HOME/.cache/pocket-nexus/ipodtouch4/build/cargo-home" --offline --out build/ipad2-ios9
```

`compilar` se detiene en el primer fallo y no oculta los avisos de clang ni de ld. Orden:
1. valida `toolchain.json` y comprueba los SHA-256 del SDK y la revisión de QuickJS;
2. prepara las entradas del `.pocket`;
3. compila;
4. escribe `informe-simbolos.json` antes de enlazar;
5. enlaza;
6. comprueba el binario SIN firmar (`macho.ts`, `otool-sin-firmar` y el contraste entre los dos);
7. firma ad hoc y vuelve a comprobar: `codesign --verify`, `codesign -d`, `otool-firmado` y que la firma solo añadió `LC_CODE_SIGNATURE` (§8);
8. escribe el .app, firma el BUNDLE con codesign, lo comprueba y arma el .ipa; extrae el .ipa con ditto y lo vuelve a verificar (§9).

Deja `comandos-ejecutados.sh`, `nm-*.txt`, `otool-sin-firmar.txt`, `otool-firmado.txt`, `codesign-*.txt`, `firma-comparacion.json`, `native/enlace.map` y `resumen.json`. Si `--offline`
falla porque faltan crates en ese `CARGO_HOME`, quitar `--offline` descarga de crates.io con `--locked`:
decide el coordinador.

Revisión manual tras compilar: `informe-simbolos.json` (`sinResolver` debe estar vacío; mirar `soloEnLibgcc`
y `reexportsSinDocumento`), `otool-firmado.txt` (`LC_VERSION_MIN_IPHONEOS version 9.0 sdk 9.3`, `LC_MAIN`, sin
`LC_UNIXTHREAD`) y que ningún aviso de ld hable de plataforma o SDK incompatibles.

## 6. Pendientes exactos

1. **Revisión humana** de `toolchain.json`: `revision.revisadoPor` es `null`, y un agente no cuenta como
   revisor. **Contrastar** `archivoSha256` del DMG con un digest oficial de Apple si existe; hoy hay solo
   `hdiutil verify` y `codesign` de Xcode.app.
2. **Nivel N1–N3 en el Mac:** objetos ARMv7, enlace completo, `informe-simbolos.json` sin símbolos sin
   resolver y Mach-O conforme.
3. Si `nm -u` pide `_environ` o `_NXArgc`, activar `crtGlobals.enlazar`. Si algo depende solo de
   `libgcc_s`, documentarlo; si nada depende, valorar quitarlo.
4. **N4** (arranque en el iPad, render 1024x768, toque y rotación): solo con fase y autorización expresas de
   Joel, y con un camino de instalación validado para Carbon/iocaste, que hoy no existe.
5. **Riesgos de runtime abiertos** (sin prueba posible aquí):
   - `CGContextSelectFont`/`ShowTextAtPoint`: el coordinador las encontró por texto en el TBD; solo se usan
     en la ventana de error;
   - comportamiento de EAGL ES1 en el A5 con iOS 9;
   - la ruta de `NSTemporaryDirectory` en el contenedor.

## 7. Corrección tras el intento de compilación del coordinador en el Mac (2026-11-08, «N4» en su registro)

Evidencia: `Evidencia fallo enlace minima/` (logs `N4-compilar.{out,err}.txt`, comando de enlace extraído).
QuickJS, los objetos C y `libpocket_native_program.a` se compilaron; no hay `PocketJSiPad2` ni IPA.

### 7.1 Causa del fallo: mi lector TBD, no ld

`/usr/lib/libSystem.B.dylib: exports para armv7k, que no está en archs` es un mensaje **en español** de
`nativo/herramientas/tbd.ts` (línea del `throw`), no de ld. `compilar` construía `informe-simbolos.json` justo
antes del paso de enlace y la excepción cortó el build: **ld-classic no llegó a ejecutarse** (en el stderr no
hay ninguna línea `ld:`). El `libSystem.B.dylib` del SDK 9.3 tiene en `exports` una sección que nombra
`armv7k` (watchOS) aunque el `archs:` del documento solo declara `armv7, armv7s, arm64`; ld64 usa solo las
secciones de la arquitectura que enlaza y no se queja. Mi lector era más estricto que ld.

Corrección (`tbd.ts`): una arquitectura **conocida** que aparece en `exports` y no en `archs` se ignora y queda
registrada en `archsSoloEnExports`. **No se asigna a armv7** (no se inventan símbolos). Una arquitectura
desconocida sigue siendo error. Además `compilar` lee ahora todos los TBD del SDK **al principio**, justo
después de comprobar los hashes, para que un fallo del lector cueste segundos y no un build completo.

### 7.2 Hipótesis del coordinador: rutas del Mac en el enlace

El comando tenía `-syslibroot $SDK -L/usr/lib -F/System/Library/Frameworks`, heredado de
`tools/ipodtouch4.ts` del upstream. No causó este fallo (ld no corrió), pero el riesgo es real: con
`-syslibroot`, ld64 antepone el SDK a cada ruta absoluta y, **si esa ruta no existe dentro del SDK, usa la del
Mac**. `/usr/lib` y `/System/Library/Frameworks` existen en el SDK 9.3, pero las rutas por defecto que ld añade
(`/usr/local/lib` y `/Library/Frameworks`, esta última **antes** que `/System/Library/Frameworks`) caerían al
Mac. Esto lo describo según el comportamiento conocido de ld64; no lo he medido. Por eso la corrección se
comprueba con la salida de ld (ver abajo), no con esta explicación.

Comando propuesto (paso `enlace`; el resto igual):

```
$LD -v -t -arch armv7 -platform_version ios 9.0 9.3 -Z -syslibroot $SDK -L$SDK/usr/lib -F$SDK/System/Library/Frameworks -pie …
```

- `-Z` quita las rutas por defecto; `-L`/`-F` apuntan dentro del SDK. No queda ninguna ruta del Mac en el
  comando (lo comprueba una prueba).
- `-v` hace que ld imprima `Library search paths:` y `Framework search paths:`; `-t` imprime cada archivo
  que carga. `compilar` guarda `enlace-v.txt`, `enlace-traza.txt` y `enlace-rutas.json` y **falla** si:
  - una ruta de búsqueda está fuera del SDK;
  - un archivo cargado no es del SDK ni de `$OUT`;
  - no ve `libSystem` cargado desde el SDK;
  - ld no imprimió la sección de rutas.

  Compara en NFC porque macOS puede dar «integración» en NFD.

### 7.3 El aviso de Rust (pide 9.0, rustc usa 10.0)

`warning: deployment target in IPHONEOS_DEPLOYMENT_TARGET was set to 9.0, but the minimum supported by
rustc is 10.0`. rustc no compila para iOS por debajo de 10.0: los objetos del `.a` de Rust llevarán 10.0
como mínimo. El upstream tiene la misma situación con el iPod (pide 6.0) y su documentación
(`docs/IPODTOUCH4.md`) declara validación en un iPod4,1 con iOS 6.1.6. Eso lo afirma el upstream; yo no lo he
verificado.

Qué hago y qué no:
- **No** subo nada a 10.0: `MinimumOSVersion` y `LC_VERSION_MIN` del binario siguen en 9.0, que fija ld
  con `-platform_version`. Con 10.0 el iPad (9.3.5) rechazaría la app. **No** cambio APIs.
- **No** oculto el aviso: `IPHONEOS_DEPLOYMENT_TARGET` sigue en 9.0 y el aviso seguirá saliendo.
- Lo dejo registrado: `toolchain.json` → `compiler.rustDeploymentTarget` (pedido 9.0, mínimo de rustc 10.0,
  con el aviso como fuente). El recibo del paquete y `resumen.json` llevan `compatibilidad`, con la versión
  medida de los objetos Rust y la nota «compatibilidad con 9.3.5 NO demostrada».
- Lo mido en el siguiente build con tres pasos de diagnóstico nuevos:
  - `rust-deployment-target` (`rustc --print deployment-target`, opcional);
  - `otool-rust` (versión de cada objeto del `.a`);
  - `nm-rust-indefinidos`.

  Con ellos escribe `informe-rust.json`, que dice qué funciones externas pide Rust y si existen en los TBD del
  SDK 9.3.

Qué demuestra y qué no:
- Que ld resuelva todo contra el SDK 9.3 prueba que **cada función que pide Rust existe en iOS 9.3**.
- **No** prueba que el código generado por LLVM con mínimo 10.0 se comporte igual que con 9.0. No he revisado
  exhaustivamente qué decisiones de LLVM para armv7 dependen de la versión del sistema.
- Tampoco prueba que arranque. Eso solo se sabe ejecutándolo en el iPad, fase que no está autorizada.

Es normal que ld avise de objetos `built for newer iOS version (10.0) than being linked (9.0)`: es la misma
situación, y el aviso se deja visible.

### 7.4 Para el siguiente build en el Mac (lo lanza el coordinador tras revisar)

Archivos que cambian respecto a la transferencia anterior (copiar sobre el proyecto del Mac):

- `nativo/herramientas/tbd.ts`
- `nativo/herramientas/ipad2-ios9.ts`
- `nativo/herramientas/empaquetar.ts`
- `nativo/herramientas/generar_toolchain.ts`
- `nativo/herramientas/lista_transferencia.ts`
- `perfiles/ipad2-ios9-dev/toolchain.json`
- `tests/nativo-ipad2-ios9.test.ts`
- `nativo/TRANSFERENCIA.json`
- `docs/NATIVO_IPAD2_IOS9.md`

Los dos archivos de evidencia que leen las pruebas ya están en el Mac:
- `Evidencia fallo enlace minima/N4-compilar.err.txt`
- `Evidencia fallo enlace minima/comando-enlace-extraido.txt`

No cambian el host (`host.c`, `runtime.c`, parches), el contrato ni el upstream. Se puede reutilizar
`build/ipad2-ios9/` del intento anterior, aunque `compilar` borra y rehace `native/` (los objetos C se
recompilan; `rust-target/` se reutiliza por cargo).

## 8. Corrección tras el segundo intento en el Mac (N4b, 2026-11-08): «otool-classic no muestra LC_CODE_SIGNATURE»

Evidencia: `Evidencia firma N4b/`, sobre el binario `PocketJSiPad2` (sha `273d119f…7bf6`, 4 587 184 B):
- `otool -l` real: 19 comandos, el último `LC_CODE_SIGNATURE`;
- `codesign --verify`: exit 0;
- `codesign -dv`: thin armv7, ad hoc, VersionMin 9.0, VersionSDK 9.3.

### 8.1 Causa: orden de pasos en mi plan

1. El enlace lleva `-no_adhoc_codesign`, así que el binario recién enlazado **no** está firmado.
2. El plan ejecutaba `otool` (id `otool`) **antes** de `firma`, y guardaba esa salida.
3. Al final, `compilar` exigía `LC_CODE_SIGNATURE` en esa salida, que era la del binario aún sin firmar.

La firma estaba bien, y por eso la relectura posterior del coordinador sí la ve. Lo que fallaba era el
control, que miraba un otool de antes de firmar.

Esto concuerda con el log:
- llegó a `== firma`, luego el enlace y la comprobación de rutas del §7 pasaron;
- `comprobarEjecutable` sobre los bytes ya firmados se ejecutaba antes y no falló.

Comprobación posible en el Mac, solo lectura: el `build/ipad2-ios9/otool.txt` de N4b debería tener 0
apariciones de `LC_CODE_SIGNATURE`. No lo he visto; es una predicción.

Las otras hipótesis no hacen falta para explicar el fallo: captura de stdout, otool frente a otool-classic,
temporización o locale. La relectura con el mismo otool-classic sobre el mismo binario sí muestra la firma.

Además, el control buscaba subcadenas sueltas en todo el texto: `version 9.0` podía coincidir con
`current version …` de una dylib. Ese control era frágil y también se sustituye.

### 8.2 Corrección (sin quitar controles)

Pasos tras `enlace`: `otool-sin-firmar` → `nm-enlazado` → `firma` → `codesign-verificar` →
`codesign-mostrar` → `otool-firmado`.

- **Antes de firmar:** el binario debe cumplir el contrato y **no** llevar firma.
  - `comprobarEjecutable(…, firmado: false)` sobre los bytes.
  - `comprobarOtoolL` lee otool por comandos, no por subcadenas.
  - `contrastarOtoolConBytes` exige que otool y `macho.ts` vean la misma lista de comandos en el mismo
    archivo. Si un otool fuera de antes de firmar o de otro archivo, lo detectaría.
- **Después de firmar:**
  - `codesign --verify --strict` debe salir con 0. Es la validez criptográfica según Apple.
  - `codesign -d --verbose=4` debe dar thin armv7, `Signature=adhoc`, VersionPlatform 2, VersionMin
    9.0 y VersionSDK 9.3.
  - `otool-firmado` debe cumplir el mismo contrato con exactamente un `LC_CODE_SIGNATURE`, que sea el último
    comando. Se contrasta con los bytes, con el mismo `dataoff` y `datasize`.
  - `macho.ts` exige que `LC_CODE_SIGNATURE` apunte, dentro del archivo, a un SuperBlob `0xfade0cc0`. Es la
    forma de la firma, no su validez.
  - `compararAntesYDespuesDeFirmar` exige que la firma solo haya añadido `LC_CODE_SIGNATURE` al final y su
    blob en `__LINKEDIT`. Se rechaza si cambió algo de esto:
    - un byte de `__TEXT` o `__DATA` (incluido el guest embebido);
    - los flags;
    - las dylibs;
    - las versiones;
    - el contenido previo de `__LINKEDIT`.
  - Deja `firma-comparacion.json` con los SHA-256 sin firmar y firmado.
- Se conservan:
  - los hashes del SDK;
  - las rutas de enlace;
  - los imports, con las dylibs permitidas y obligatorias;
  - PIE, LC_MAIN, `-platform_version ios 9.0 9.3` y la ausencia de `LC_BUILD_VERSION`;
  - las secciones del guest;
  - `revision.revisadoPor = null`.

### 8.3 Pruebas nuevas (11)

- **Con salidas reales de Apple** (`03-otool-l-completo.txt`, `06-codesign-dv.txt`):
  - la lectura por comandos;
  - una reproducción exacta del error de N4b: la salida sin el último comando, exigida como firmada;
  - que la misma salida pasa con el orden nuevo;
  - el rechazo de versión, sdk, entrada y guest alterados;
  - el `codesign -dv` correcto y tres variantes falsas.
- **Sobre el plan:** el orden de los pasos, y que no queda un paso `otool` ambiguo ni la búsqueda de marcas
  en `salidas.otool`.
- **Con Mach-O sintéticos** (su «firma» es un SuperBlob vacío, solo con la forma):
  - firmado frente a no firmado;
  - un blob basura o fuera del archivo;
  - una firma que cambia un byte de `__TEXT`, los flags o las dylibs;
  - un otool de antes de firmar contrastado con los bytes firmados.

### 8.4 Pendiente que no cambia

El aviso de rustc (mínimo 10.0 frente a 9.3.5, §7.3) sigue igual: los metadatos no se suben a 10.0 y la
compatibilidad no está demostrada.

Riesgo menor: `codesign --verify` ahora lleva `--strict`. El coordinador lo ejecutó sin `--strict`, así que
con `--strict` no está probado. Si fallara solo por eso, es una decisión del coordinador, no algo que deba
quitar yo.

Archivos que cambian respecto a la entrega del §7:
- `nativo/herramientas/macho.ts`
- `nativo/herramientas/ipad2-ios9.ts`
- `nativo/herramientas/lista_transferencia.ts`
- `tests/nativo-ipad2-ios9.test.ts`
- `tests/ayudas/macho-sintetico.ts`
- `docs/NATIVO_IPAD2_IOS9.md`
- `nativo/TRANSFERENCIA.json`

Las pruebas leen además dos archivos de evidencia que ya están en el Mac:
- `Evidencia firma N4b/03-otool-l-completo.txt`
- `Evidencia firma N4b/06-codesign-dv.txt`

`toolchain.json`, el host, los parches y el upstream no cambian.

## 9. Corrección tras el tercer intento en el Mac (N4c, 2026-11-08): firma de recursos del .app / IPA

Evidencia (`Evidencia firma recursos N4c/`):
- El ejecutable suelto pasa `codesign --verify --strict` (sha `40276db8…dd25`).
- El `.app`, en disco y extraído del `.ipa`, da exit 1: `code has no resources but signature indicates they must be present`.
- `codesign -dv` del `.app` muestra `Info.plist=not bound`, `Sealed Resources=none` e
  `Identifier=PocketJSiPad2-5555…`.
- No existe `_CodeSignature/`.

### 9.1 Causa (confirma la hipótesis del coordinador)

1. Solo se firmaba el **ejecutable suelto**, en un directorio sin Info.plist, de modo que su CodeDirectory
   no liga Info.plist (slot 1 vacío) ni recursos (slot 3 vacío).
2. `empaquetar()` copiaba ese binario a un `.app` y lo metía en el `.ipa`. **Nadie firmaba el bundle**, así
   que no había `_CodeSignature/CodeResources`.
3. Dentro de un `.app`, codesign evalúa el ejecutable como ejecutable principal de un bundle y exige Info.plist
   y recursos sellados. El `.app` falla.

El identificador derivado (`PocketJSiPad2-<uuid>` en vez de `dev.local.calendario-ipad2`) lo confirma: codesign
no vio ningún Info.plist al firmar.

### 9.2 Corrección

**Firma del ejecutable** (sin cambios, §8): se firma y verifica suelto, y se comprueba contra el binario sin
firmar.

**Firma del bundle** (nueva). Después de `otool-firmado`:

| Paso | Qué hace |
|---|---|
| (TS) `prepararApp` | Escribe el `.app` sin `_CodeSignature`. El recibo no nombra el hash final del ejecutable, porque codesign lo cambia; ese hash va en `resumen.json` |
| `firma-bundle` | `codesign --force --sign - --timestamp=none <app>`, **sin `--deep`**: el ejecutable es el único código, y se rechaza cualquier otro Mach-O en el bundle |
| `codesign-verificar-bundle` | `codesign --verify --strict` del `.app`; exit distinto de 0 detiene el build |
| `codesign-mostrar-bundle` | Debe dar `Format=app bundle with Mach-O thin (armv7)`, `Identifier=dev.local.calendario-ipad2`, `Info.plist entries=N`, `Sealed Resources version=2 …`, ad hoc y VersionMin/SDK 9.0/9.3. Después corre la comprobación propia del `.app` (abajo) y la comparación antes/después del §8: la firma del bundle no pudo tocar el código ni los datos. Solo entonces `empaquetarIpa` arma el `.ipa` con el `.app` firmado, byte a byte, y lo relee |
| `ipa-extraer` | `ditto -x -k` del `.ipa`; lo extraído debe ser idéntico al `.app` firmado |
| `codesign-verificar-ipa` | `codesign --verify --strict` del `.app` extraído |

**Comprobación propia** (`nativo/herramientas/firma.ts`, lee los bytes): no sustituye a codesign, lo
contrasta.
- El SuperBlob y cada CodeDirectory (sha1 y sha256).
- El hash de **cada página** hasta `codeLimit`.
- El flag ad hoc y que el identificador sea el bundle id.
- El slot 2 coincide con el hash del blob de requisitos.
- El slot 1 coincide con `Info.plist` (Info.plist ligado).
- El slot 3 coincide con `_CodeSignature/CodeResources`.
- `CodeResources` (`files2`/`files`) sella con su sha256/sha1 cada recurso: iconos, arranque, `app.pocket`
  y `build-receipt.json`.

Corre sobre el `.app` en disco y otra vez sobre lo leído del `.ipa`. `leerZip` rechaza zip slip, compresión,
CRC erróneo y duplicados, y comprueba el modo 755 del ejecutable.

**Contrato:** `archivosIpa` incluye ahora `_CodeSignature/CodeResources`, y `archivosAppSinFirmar` es lo previo
a la firma del bundle.

**Se conservan:**
- todos los controles del §7 y el §8;
- los hashes del SDK;
- `revisadoPor = null`;
- el aviso de Rust (10.0 frente a 9.3.5, no demostrado);
- sin instalación ni iPad.

### 9.3 Pruebas nuevas (16)

**Con salidas reales de N4c:**
- la evidencia (`--strict` exit 1 en `.app` y `.app` extraído; no hay `_CodeSignature` en el `.ipa`);
- `comprobarCodesignDvBundle` rechaza el `codesign -dv` real de N4c: Info.plist sin ligar, sin recursos e
  identificador derivado;
- la misma salida corregida a la forma de un bundle firmado pasa.

**Sin Mac, con la firma SIMULADA** de `tests/ayudas/firma-sintetica.ts` (imita la estructura de codesign; solo
existe en pruebas):
- reproducción de N4c: el `.app` con el ejecutable firmado suelto no se empaqueta y no se escribe `.ipa`;
- con la firma de bundle, el `.app` y el `.app` leído del `.ipa` pasan, el ejecutable sigue siendo ARMv7 y el
  modo es 755;
- 7 manipulaciones tras firmar, todas rechazadas:
  - `app.pocket` cambiado;
  - `Info.plist` cambiado;
  - `CodeResources` cambiado;
  - un byte de código cambiado;
  - un recurso añadido sin sellar;
  - `CodeResources` borrado;
  - un segundo Mach-O en el bundle;
- `leerZip` (zip slip, ruta absoluta, CRC);
- el orden del plan, sin `--deep` y con `--strict` en `.app` y `.ipa`;
- el orden de los ganchos en `compilar`;
- el lector de plist.

### 9.4 Lo que queda por comprobar en el Mac

Que `codesign --verify --strict` dé exit 0 sobre el `.app` y sobre el `.app` extraído, y que la comprobación
propia acepte la firma **real** de Apple. Aquí solo está probada con la firma simulada, que sigue el formato
documentado. Si la comprobación propia rechazara una firma que codesign acepta, `compilar` se detiene con el
mensaje exacto. Eso es un fallo de mi verificador y lo corrijo yo; no se quita el control.

Archivos que cambian respecto a la entrega del §8:
- `nativo/herramientas/firma.ts` (nuevo)
- `nativo/herramientas/empaquetar.ts`
- `nativo/herramientas/ipad2-ios9.ts`
- `nativo/herramientas/lista_transferencia.ts`
- `perfiles/ipad2-ios9-dev/contrato.ts`
- `tests/nativo-ipad2-ios9.test.ts`
- `tests/perfil-ipad2-ios9.test.ts`
- `tests/ayudas/firma-sintetica.ts` (nuevo)
- `docs/NATIVO_IPAD2_IOS9.md`
- `nativo/TRANSFERENCIA.json`

Las pruebas leen además 5 archivos de evidencia que ya están en el Mac, en `Evidencia firma recursos N4c/`:
- `03-codesign-app-strict.txt`
- `04-codesign-app-dv.txt`
- `07-ipa-entries.txt`
- `11-codesign-app-from-ipa-strict.txt`
- `12-codesign-app-from-ipa-dv.txt`

No cambian el host, los parches, `toolchain.json`, `macho.ts` ni el upstream.

## 10. Primer arranque en el iPad (N4d, 2026-11-08): pantalla negra y «program allocation or configuration failed»

Evidencia (`Evidencia arranque iPad N4d/`; la instalación y la lectura las hizo el coordinador): `pocketjs.status`
con estos campos:
- `state=failed`, `renderer=none` y `drawable 0x0`;
- `guest_frames=0` y `clock=displaylink`;
- `error=PocketJS program allocation or configuration failed`.

El proceso sigue vivo y no hay crash. Yo no accedí al iPad.

### 10.1 Causa (deducida del código y de la disposición real del binario; falta confirmarla en el iPad)

1. **El host lee el guest con `getsectdata()`.** El host del iPod, y este fork hasta ahora, leía `__DATA,__pocket_js`
   y `__pocket_pak` con `getsectdata()`, que devuelve la dirección **escrita en el archivo**, sin el desplazamiento
   de ASLR.
2. **El iPod no lo nota; el fork sí.** El iPod enlaza con `-no_pie` y no tiene desplazamiento. **Este fork enlaza
   con `-pie`**, una decisión mía del §3, y no adapté esta lectura.
3. **En el iPad se lee otra zona de la imagen.** Según `03-otool-l-completo.txt` de N4b, la imagen ocupa
   0x4000–0x478000, `__pocket_js` está en 0x1b4d58 (199 495 B) y `__pocket_pak` en 0x1e589f (1 799 152 B). Con
   cualquier desplazamiento de 4 KiB a 1 MiB, la dirección sin desplazar **cae dentro de la propia imagen**: es
   memoria legible, así que no hay crash, pero son otros bytes. Una prueba lo comprueba con esas cifras.
4. **Rust rechaza esos bytes sin decir por qué.** `pocket_native_program_create_profile` recibe un «JS» y un
   «PAK» que no lo son. `embedded::encode` rechaza un JS con NUL interior (`InvalidJavaScript`), `create()`
   devuelve `NULL` sin causa y `pocket_qjs_program.c:311` pone el texto genérico.

   El JS real no tiene NUL interior: lo comprueba una prueba. Con bytes arbitrarios de la imagen, que
   tienen NUL, `encode` falla. Esto lo deduzco del código; no lo he observado en el iPad.
5. **La pantalla queda negra.** `fail_runtime()` llama a `setNeedsDisplay` sobre una vista con `CAEAGLLayer`, donde
   `drawRect:` no se muestra.

La advertencia de Rust (mínimo 10.0, §7.3) no explica este fallo, porque `create()` falla en validaciones, no
en llamadas al sistema. Sigue pendiente como riesgo, sin demostrar.

### 10.2 Corrección

- **`nativo/ipad2-ios9/arranque.h` (nuevo, sin libc).** `pocket_buscar_seccion` recorre los load commands de
  `_mh_execute_header`, que define el enlazador y desplaza dyld. Calcula el desplazamiento con `__TEXT` y
  devuelve la dirección real, comprobando que la sección cabe en su segmento. No añade símbolos del SDK, y
  `_getsectdata` sale del inventario. `pocket_comprobar_js` hace la misma comprobación de NUL que `encode`.
- **Comprobación previa en `host.c`, antes de llamar a Rust.** Replica lo que `create()`/`encode` validan y se
  ve desde C, con la causa concreta:
  - NUL en el JS, con su posición y los primeros bytes;
  - PAK vacío;
  - ABI del perfil, y el del host al compilar con `#error`;
  - id y densidad del perfil frente al target, y viewport lógico.
- **Etapas con nombre:**
  - `sections`, `preflight.*`, `qjs.create`, `rust.create`, `qjs.boot`, `gl.setup`, `gl.initialize` y `running`;
  - cada fallo da `boot stage <etapa>: <detalle> [js=… pak=… slide=0x… target=… abi=… 1024x768@1]`.

  Si la comprobación previa pasa y Rust aun así devuelve `NULL`, el mensaje lo dice (`rust.create … the
  upstream does not report which check failed`). Para saber qué comprobación interna falla habría que parchear
  `programs/native/runtime/src/program.rs` del upstream. **No lo he hecho**: requiere modificar el checkout del
  Mac, y lo decide Joel. Queda como opción si este arreglo no basta.
- **`pocketjs.status`, schema 3.** Campos nuevos: `boot_stage`, `image_slide`, `js_bytes`, `pak_bytes` y
  `error_view`. El buffer de mensaje pasa a 512 B y el registro a 1536 B.
- **Pantalla de error visible.** `fail_runtime()` añade encima de la vista GL una `PocketJSErrorView`, una
  `UIView` con `CALayer` normal cuyo `drawRect:` llama al mismo `draw_status`: fondo rojo oscuro, «Runtime
  stopped» y el mensaje. Hereda el cuarto de vuelta de la vista. Un paquete rechazado sigue usando su propia
  `CALayer`.
- **Prueba real en el Mac**, antes de firmar el bundle:
  - `prueba-arranque-compilar` + `prueba-arranque` compilan `nativo/ipad2-ios9/pruebas/prueba_arranque.c` con el
    clang del Mac y ejecutan **la misma función** sobre el ejecutable armv7 real;
  - simulan la carga con dos desplazamientos distintos y exigen recuperar byte a byte `app.js.bin` y `app.pak`,
    y que la dirección de `getsectdata()` no sea la buena;
  - si no, `compilar` se detiene.
- `host.c.patch` regenerado: +258/−27 frente al blob de `fddc5f3`. Upstream sin tocar.

### 10.3 Pruebas nuevas (10)

**Con evidencia real:**
- el `pocketjs.status` del iPad;
- las direcciones de `03-otool-l-completo.txt` y PIE en `02-otool-hv.txt`;
- el modelo de desplazamiento de 4 KiB a 1 MiB con esa disposición;
- el JS real del calendario sin NUL interior;
- los textos del upstream que se replican.

**Sobre el código:**
- ya no hay llamadas a `getsectdata` y se usa `arranque.h`;
- el orden del plan;
- el contenido de `prueba_arranque.c`;
- schema 3 y etapas;
- la comprobación previa antes de Rust;
- la vista de error sin `layerClass` y antes de escribir el status.

**Sin compilador C aquí**, el código C nuevo **no se ha compilado ni ejecutado**. Lo compila `compilar` en el Mac
con `-Wall -Wextra -Werror`, y `prueba-arranque` ejecuta `arranque.h` sobre el binario real.

### 10.4 Lo que queda por confirmar

- **Compilación.** Que `host.c` y `arranque.h` compilen para armv7 con `-Werror`, y que `prueba-arranque` dé
  «todo OK».
- **En el iPad,** con la autorización de Joel:
  - que el status pase de `boot_stage=rust.create` a `running`, o que muestre una etapa concreta;
  - que la pantalla muestre el calendario o el error, no negro.

  No compilo, no transfiero y no instalo nada.

Archivos que cambian respecto a la entrega del §9:
- `nativo/ipad2-ios9/host.c` y `host.c.patch`
- `nativo/ipad2-ios9/arranque.h` (nuevo)
- `nativo/ipad2-ios9/pruebas/prueba_arranque.c` (nuevo)
- `nativo/herramientas/ipad2-ios9.ts`
- `nativo/herramientas/lista_transferencia.ts`
- `perfiles/ipad2-ios9-dev/manifiesto.ts`
- `tests/nativo-ipad2-ios9.test.ts`
- `docs/NATIVO_IPAD2_IOS9.md`
- `nativo/TRANSFERENCIA.json`

Las pruebas leen además dos archivos de evidencia:
- `Evidencia firma N4b/02-otool-hv.txt`
- `Evidencia arranque iPad N4d/pocketjs.status`

No cambian `toolchain.json`, la firma de bundle (§9), `macho.ts`, `firma.ts` ni el upstream.

## 11. Fallo de compilación N4e (2026-11-08): `g_package_error` fuera de su `#ifdef`

Evidencia (`Evidencia fallo N4e/`): `clang -target armv7-apple-ios9.0 … -Wall -Wextra -Werror -c runtime.c` →
`host.c:1302:49: error: use of undeclared identifier 'g_package_error'` y `1 error generated.`

### 11.1 Causa

`g_package_error` solo existe dentro de `#ifdef POCKET_PACKAGE_RUNTIME`, el modo de un solo ejecutable con
`app.pocket`. El build del iPad no define esa macro. `show_error_view()`, que añadí en N4d (§10), lo leía sin esa
guarda. Es un error mío y el compilador hizo bien en pararlo.

Clang informó **un solo error** en toda la unidad `runtime.c` + `host.c` + `arranque.h`. Con `-Werror`, cualquier
aviso habría salido también como error, así que el resto del código de N4d **ya pasó** ese compilador hasta ese
punto. Siguen sin compilarse ni ejecutarse el resto de las etapas y `prueba_arranque.c`.

### 11.2 Corrección

- `show_error_view()` consulta `g_package_error` solo bajo `#ifdef POCKET_PACKAGE_RUNTIME`; en ese modo, un
  paquete rechazado ya se dibuja con su `CALayer`. `host.c.patch` está regenerado.
- **Antes del Mac (Windows/CI):** `nativo/herramientas/alcance_c.ts` analiza el alcance de `#ifdef`/`#ifndef`/
  `#if defined`/`#else`. Señala todo nombre declarado (`static`/`extern`) solo dentro de un condicional y usado
  donde ese condicional no rige. **No es una compilación**: aquí no hay compilador C. Ignora macros, que pueden
  venir por `-D`, comentarios y cadenas. Lo ejecuta `tools/validar.sh`, en el paso 8.
  - Sobre el `host.c` de N4e señala exactamente `g_package_error` en la línea 1302.
  - Sobre los archivos corregidos y el `host.c` original del iPod no señala nada.
- **En el Mac:** el **primer** paso del plan es `runtime-sintaxis`. Es el comando exacto de `runtime` (mismos
  `-target armv7-apple-ios9.0`, `-Wall -Wextra -Werror`, `-include`, `-D` e `-I`) con `-fsyntax-only`, y falla
  en segundos, antes de QuickJS y Rust. `prueba-arranque-compilar` pasa también al principio. `-Werror` no se
  relaja.

### 11.3 Pruebas nuevas (6)

**Con evidencia real:**
- el error de clang y el contexto de la línea 1302;
- la reproducción con `alcance_c` sobre el `host.c` de N4e, derivado del real con esa línea.

**Sin falsos positivos:**
- `host.c`, `runtime.c` y `arranque.h` corregidos;
- el `host.c` del iPod en `fddc5f3`.

**Del propio análisis:**
- casos de `#else`, `#ifndef`, `#if defined`, comentarios y cadenas;
- que `runtime-sintaxis` sea el primer paso y repita el comando de `runtime`;
- que `validar.sh` lo ejecute.

Archivos que cambian respecto a la entrega del §10:
- `nativo/ipad2-ios9/host.c` y `host.c.patch`
- `nativo/herramientas/alcance_c.ts` (nuevo)
- `nativo/herramientas/ipad2-ios9.ts`
- `nativo/herramientas/lista_transferencia.ts`
- `tools/validar.sh`
- `tests/nativo-ipad2-ios9.test.ts`
- `docs/NATIVO_IPAD2_IOS9.md`
- `nativo/TRANSFERENCIA.json`

Las pruebas leen además dos archivos de evidencia:
- `Evidencia fallo N4e/N4e-compilar.err`
- `Evidencia fallo N4e/host.c-1302-context.txt`

Sin cambios:
- la firma de bundle (sin `--deep`), el empaquetado, `macho.ts`, `firma.ts` y `toolchain.json`;
- los hashes del SDK y `revisadoPor = null`;
- el aviso Rust 10.0 frente a 9.3.5 (no demostrado);
- el upstream.

## 12. Toques sin efecto visible (N4e2, 2026-11-09): la UI era de solo lectura

Evidencia: `Evidencia toques sin efecto/` (status del iPad de las 05:36). No toqué iPad ni Mac.

**Diagnóstico:** el pipeline de toques funciona. El status muestra `touch_sequences=19`,
`completed_touch_sequences=19`, `last_touch_hit=147` (el guest hizo hit-test) y `action_sequence=0`.
`app/calendario/app.tsx` no tenía ningún `onPress`: solo redibujaba al cambiar el minuto o el día. Un
toque no podía cambiar nada.

**Cambio (solo app; host, firma y toolchain sin tocar):**
- `src/ui/navegacion.js` (nuevo, puro): desplazamiento en semanas respecto de la semana de hoy; acciones
  `semana.anterior`, `semana.siguiente`, `semana.hoy`; tope ±520 semanas.
- `src/ui/modelo.js`: `modeloVista(ms, eventos, semanas = 0, eventosSemana = eventos)` y campos `semanas`
  y `relativa`. Con 2 argumentos se comporta como antes. El panel izquierdo sigue siendo HOY según el
  reloj de pared; las columnas muestran la semana navegada y `esHoy` solo marca el día real.
- `app/calendario/app.tsx`: la cabecera tiene el título, debajo «Esta semana» / «Semana próxima» / «Hace N
  semanas», y tres botones `View focusable onPress` de 112×44: `« Anterior`, `Hoy` (ámbar cuando no estás
  en la semana actual) y `Siguiente »`. API verificada en upstream: `components.md` y
  `framework/src/touch-activation.ts` (un toque en un focusable llama a `pressNode` → `onPress`).
- Cada pulsación llama a `reportAppAction(acción, desplazamiento)` de `@pocketjs/framework/host`. En el
  iPad llega a `ui.__reportAppAction` (`pocket_qjs_program.c`) y el host la escribe en `pocketjs.status`:
  `action_name=semana.siguiente`, `action_value=1`, `action_sequence` sube en cada pulsación.
- Las etiquetas usan solo glifos ya horneados (`«`, `»`, `ó` están en U+00A0–00FF); `fonts.json` no cambia.

**Pruebas (`tests/navegacion.test.ts`, 11):**
- Modelo puro: navegación, límites, cruce de año, nombres de acción válidos según `valid_action_name`.
- **Bundle compilado de verdad** (`pocket compile` a un directorio temporal) ejecutado en Bun por
  `tests/ayudas/arnes-toques.ts` con un `ui` simulado. Los toques entran por `globalThis.frame` en el formato
  ancho del framework (`__packTouchWide`) con el hit fact del nodo, como hace el host. Comprueba que
  Siguiente, Siguiente, Hoy y Anterior cambian el título en pantalla (semanas 47, 48, 46 y 45) y reportan
  4 acciones; que tocar texto no focusable no hace nada; y el paso de la semana 53 de 2026 a la semana 1 de 2027.
- Límite honesto: el arnés no tiene el núcleo Rust, así que no prueba el layout ni el mapeo
  coordenadas → nodo. Eso lo hace el host en el iPad, y el status de N4e2 ya demuestra que funciona
  (`last_touch_hit=147`).

**Qué mirar en el iPad (cuando Joel lo autorice):** tras tocar `Siguiente »`, el título pasa a la
semana siguiente y el status muestra `action_name=semana.siguiente`, `action_value=1` y `action_sequence=1`.

**Paquete:** `dist/ipad2-ios9-dev/calendario.pocket` cambia (sha256 `5fb3daaf…`); el `build_id` del binario
cambiará al recompilar. Sin cambios: firma del bundle (sin `--deep`), toolchain, hashes del SDK,
`revisadoPor = null`, aviso Rust 10.0.

## 13. Diseño cálido (Fase 4h, 2026-11-09)

Solo cambia la app; host, firma y toolchain siguen igual. No toqué iPad ni Mac.

**Tema:** claro y cálido, con fondo papel `#FBF6EE`, panel `#F4E8D8`, tinta `#3B2A20` y acento terracota `#C2410C`. Para texto sobre fondo claro se usa `#9A3412`. Lo elegí claro porque se lee mejor en el LCD del iPad 2 con luz de día. Todas las clases están en `src/ui/tema.ts`; `app.tsx` no tiene literales propios.

**Importante:** el paso 1 de `tools/build.ts` solo recorre módulos `.ts`/`.tsx` (`resolveImport`). Un tema en `.js` compila sin avisar pero se queda sin estilos: llegué a ver 7 registros en lugar de 93. Por eso el tema es `.ts`, y una prueba exige que cada literal suyo esté en la tabla de estilos compilada.

**Layout (1024×768, mismas alturas 64/672/32):**
- **Cabecera:** degradado cardinal `bg-gradient-to-r` de `#7C2D12` a `#C2410C`. Muestra el mes y año (`text-4xl`), el rango compacto («9–15 de noviembre»; «28 dic 2026 – 3 ene 2027») y «Semana 46 · Esta semana». A la derecha, tres píldoras `w-[96] h-[40] rounded-full` con `active:`. «Hoy» se vuelve ámbar fuera de la semana actual.
- **Panel HOY:** etiqueta, día y fecha, más un chip «Ahora 10:00». Las tarjetas son `rounded-lg` con una barra lateral de 4 px del color de la categoría. Una línea «ahora» (punto + hora + 2 px) va antes del primer evento que no ha terminado, o al final si ya terminaron todos. El evento en curso lleva `border-2` del acento.
- **Columnas:** cuadrícula `border` `#EADCC8`. La cabecera muestra el día corto y el número; hoy lleva un círculo terracota `w-[28] h-[28] rounded-full` además del tinte de la columna.
- **Pie:** aviso de datos ficticios y leyenda de las cuatro categorías.

**Categorías:** el campo `categoria` es opcional y se valida; si falta, cuenta como `personal`.
- trabajo: azul `#1D4ED8`
- clases: verde azulado `#0F766E`
- audiencias: ciruela `#86198F`
- personal: oliva `#3F6212`

Se añadieron 4 eventos ficticios con `[F]` para que las cuatro categorías aparezcan cada semana.

**Utilities usadas:**
- colores hex `bg-[#…]`, `text-[#…]` y `border-[#…]`
- `rounded-sm|md|lg|xl`, y `rounded-full` solo con w/h fijos en el mismo literal
- `border`, `border-2`
- un único `bg-gradient-to-r from-… to-…`
- `active:bg-…`
- `text-xs…text-4xl`, `font-bold`, `tracking-wide`
- flex, `gap`, `p*`, `w-[…]`/`h-[…]`

**Descartadas por coste en GLES1:** `engine/core/src/draw.rs` dibuja las esquinas redondeadas y las sombras como tiras de rectángulos con alfa, y los degradados como quads con color por vértice. Por eso no uso:
- sombras
- `opacity-*`, que multiplica el alfa del subárbol
- degradados por tarjeta
- `animate-*`, `transition-*` y transformaciones
- imágenes o sprites
- `text-5xl`, que no hace falta y añadiría otro slot de fuente al pak, que baja de 1,8 MB a 1,0 MB

**Pruebas:** 15 nuevas en `tests/tema.test.ts`:
- WCAG ≥ 4,5:1 en más de 50 pares texto/fondo, contra cada parada del degradado
- categorías distintas entre sí y del acento (distancia RGB > 100)
- píldoras y círculo de hoy
- indicador «ahora»
- rango compacto ≤ 35 caracteres en 2026–2028
- sin efectos caros
- `pocket compile` sin literales rechazados

El arnés de toques cuenta ahora 288 nodos montados, con un presupuesto de 320 en la prueba. Las 3 pruebas de toque de §12 se adaptaron a los textos nuevos de la cabecera; comprueban la misma lógica.

**Sin captura:** el simulador de upstream necesita `platforms/web/pocketjs.wasm`, que no está compilado, y aquí no hay Rust. No generé ninguna imagen del diseño; la primera imagen real será la del iPad.

**Paquete:** `dist/ipad2-ios9-dev/calendario.pocket` pasa a sha256 `2f75c335…`.

## 14. Escritorio: detalle de evento, reloj grande, 3 días y selector mensual (Fase 4i, 2026-11-09)

> **Fase 4j:** el reloj del panel, el panel de HOY y el selector mensual flotante de esta sección ya no existen. El diseño vigente está en §16.

Solo cambian la app, los datos ficticios, las pruebas y la documentación. No toqué host, `runtime.c`, `arranque.h`, firma, empaquetado, toolchain, iPad ni Mac. Se mantiene el estilo cálido de §13.

**Vista principal: 3 días.** Hoy y los dos días siguientes, en 3 columnas de 232 px (panel de 328 px + 3 × 232 = 1024).
- « Anterior / Siguiente » mueven ±3 días y «Hoy» vuelve al desplazamiento 0. Las acciones pasan a `dias.anterior`, `dias.siguiente` y `dias.hoy`.
- Textos relativos: «Estos 3 días», «Próximos 3 días», «3 días anteriores», «Dentro de N días»…
- La cabecera muestra el mes y año del primer día visible, el rango compacto («9–11 de noviembre», «30 nov – 2 dic») y «Semana N · relativa».
- El texto de las columnas sube a `text-base` (21 caracteres por línea).
- Lógica nueva: `agendaTresDias` en `src/core/eventos.js` y `src/ui/escritorio.js`. La vista semanal (`modeloVista`) se conserva con sus pruebas, pero la app ya no la usa.

**Reloj de escritorio:** `HH:MM` a `text-5xl` (54 px, la mayor ranura horneada), en negrita y terracota oscuro. Debajo van el día a `text-2xl` y «9 de noviembre de 2026» a `text-xl`.
- Está sobre terracota suave `#FFEDD5` arriba del panel de HOY y sustituye al chip «Ahora».
- Sin parpadeos ni animaciones: solo cambia cuando cambia el minuto.
- El slot de 54 px añade 709 426 bytes al pak, que pasa a 1 845 696 bytes. Es del orden del pak de N4e2 (1 799 152 bytes), que corrió a ~60 fps en el iPad.

**Detalle de evento.** Toda tarjeta, del panel o de una columna, es `focusable onPress` y tiene `active:` con un tinte más oscuro de su categoría. Al tocarla se abre un panel flotante centrado de 600 px con:
- categoría (muestra + nombre en su color) y título completo
- fecha completa en español (y «Desde el … / hasta el …» si dura varios días)
- horas («23:00 – 01:30 (día siguiente)» si cruza la medianoche, o «Todo el día»)
- duración, lugar, notas, participantes y calendario, si los tiene

Se cierra con × o tocando fuera.

**Selector mensual.** La píldora «Mes» lleva un icono de calendario hecho con dos Views. Abre un panel flotante de 392 px con:
- cuadrícula L–D de 6 semanas fijas y flechas « / » para cambiar de mes
- hoy en un círculo terracota y los 3 días visibles con fondo suave
- un punto en cada día con eventos: color de la categoría dominante, o neutro si hay empate

Tocar un día cierra el selector y hace que la vista empiece en ese día (desplazamiento en días respecto de hoy).

**Paneles flotantes en el subset GLES1:**
- Una capa `absolute inset-0 z-50`. Dentro, el velo `absolute inset-0` de color sólido opaco `#3B2A20`: un rectángulo, sin `opacity-*` ni alfa.
- El panel es hermano posterior del velo, no su hijo. Como `cursorTarget` (`framework/src/input.ts`) solo sube por ancestros, un toque dentro del panel no lo cierra y un toque en el velo sí.
- Hay una sola señal `flotante`, así que solo puede haber un panel abierto a la vez.
- Acciones reportadas: `evento.abrir` / `evento.cerrar`, `calendario.abrir` / `calendario.cerrar` / `calendario.elegir` y `calendario.mes_anterior` / `calendario.mes_siguiente`. El valor es `AAAAMM` o el desplazamiento.

**Modelo preparado para Google (Fase 5), sin red:** `validarEvento` acepta, sin exigirlos, `calendarId`, `ubicacion`, `descripcion`, `colorId` (texto) y `participantes` (lista de textos).
- Varios ficticios los llevan, todos inventados: los `calendarId` no son correos.
- `ficticiosParaRango(inicio, n)` junta las semanas que toca un rango y añade `~lunes` a cada id para que no se repitan.

**Uso continuo:** ningún fondo es blanco puro (lo comprueba una prueba). La pantalla encendida ya depende de `-DPOCKET_KEEP_AWAKE` (`nativo/herramientas/ipad2-ios9.ts:142`, `host.c:1531-1535`, `setIdleTimerDisabled:`), que no he modificado. El `pocketjs.status` de N4e2 no tiene ningún campo de idle, así que desde la evidencia no se puede verificar en el dispositivo. Si la pantalla se apagara, habría que anotarlo como hallazgo.

**Presupuesto de nodos** (vistas + textos montados, medido con el arnés):

| Pantalla | Nodos | Tope en las pruebas |
|---|---|---|
| Vista de 3 días | 175 | 200 (antes 288 / 320 con 7 columnas) |
| Detalle abierto | 231 | 260 |
| Selector mensual abierto | ~388 | 420 |

Las celdas no pintan nada salvo el círculo de hoy y el punto, que es de 6 px.

**Utilities nuevas:** `absolute`, `inset-0`, `z-50`, `justify-end`, `pb-6`, `text-5xl`, `active:` en tarjetas y celdas, y `rounded-full` con w/h fijos (40, 32 y 6 px).

**Descartadas:** las mismas de §13, más:
- un velo translúcido (`opacity-*` o `bg-[#…AA]`): el encargo pide un color sólido
- flechas `‹ ›` (U+2039/203A), que no están horneadas; uso « »
- InterDisplay o una ranura mayor de 54 px, que no hizo falta

**Pruebas:** 265 pass.
- `tests/escritorio.test.ts` (nuevo, 22 pruebas): reloj, 3 columnas, modelo ampliado, detalle, selector mensual, tema de los paneles, y 4 pruebas e2e con el bundle compilado. Las e2e cubren abrir y cerrar el detalle con × y con el velo, que un toque dentro no lo cierra, tarjetas de panel y de columna, flechas de mes, y que elegir un día mueve el inicio.
- `tests/navegacion.test.ts` se reescribió para días (11 pruebas).
- En `tests/tema.test.ts` se actualizaron 2 expectativas (círculo de 40 px y la expresión de la píldora «Hoy»). Los pares de contraste suben a 92, incluidos los estados pulsados.
- La etiqueta de «clases» usa `#115E59`, porque `#0F766E` no llegaba a 4,5:1 sobre su tinte pulsado.
- El arnés ahora mueve de verdad los nodos en `insertBefore` y acepta `^texto` para tocar la última aparición de un texto.

## 15. Fuente remota de solo lectura: Google Calendar UTM vía backend (Fase 5, 2026-11-09)

El contrato completo, el mapeo, el encargo HOST y la recomendación de backend están en [CONTRATO_BACKEND_CALENDARIO.md](CONTRATO_BACKEND_CALENDARIO.md).

**Qué cambia en la app:**
- **Fuente de eventos:** `src/data/fuente.js` usa la fuente remota, luego la caché y luego los ficticios. Solo intenta la red si el host publica `globalThis.http` (`get`/`poll`) y `__CALENDARIO_BACKEND`.
- **El host del iPad 2 no tiene ninguna de las dos cosas:**
  - el perfil no declara red;
  - el status dice `svc=absent`;
  - `host.c` no usa NSURLSession.

  Por eso en el dispositivo la app se comporta igual que en la 4i: ficticios y un pie con «Sin red».
- **Indicador discreto en el pie:** un punto de 8 px y un texto corto: «Sin red», «Sincronizando…», «Sync HH:MM» o «… · copia HH:MM». Con datos remotos, el aviso pasa de «DATOS FICTICIOS» a «Calendario UTM — solo lectura».
- **Validación por origen:** `validarLista(lista, { origen: "remoto" })` para los eventos del backend. La validación por defecto sigue exigiendo `ficticio: true`, así que las dos clases nunca se mezclan.
- **Backend stub:** `backend/manejador.js` y `backend/google.js`, puros y con `listarEventos` y el token inyectados. Sin red, sin Google y sin secretos.

**Requiere un encargo HOST aparte (no hecho):**
- `NSURLSession` en `host.c` con la API `http.get/poll/cancel`.
- Configuración del backend fuera del bundle firmado.
- Excepción ATS solo si se usa HTTP en la LAN.
- Campos `http_*` en el status.
- Opcionalmente, `data.fs` para persistir la caché.

**Pruebas:**
- `tests/fuente.test.ts` (nuevo, 19 pruebas): contrato con fixtures ficticias, el stub contra la fixture exacta, la fuente con un host `http` simulado (errores, reintentos, timeout, ventanas, almacén) y 3 e2e del bundle compilado.
- Las e2e cubren tres casos: sin `http`, backend 200 con detalle de un evento remoto, y 401.
- Hay además un barrido de que no hay credenciales en el repo ni en el `.pocket`.
- Total: **284 pass**. Nodos de la vista principal: 168, con el indicador incluido (tope 200).

## 16. Nuevo diseño de escritorio (Fase 4j, 2026-11-09)

El esquema con medidas, escrito antes de implementar, está en Resultado.md, en «Nuevo diseño Fase 4j».
- Solo cambian la app, el tema, el modelo de escritorio, la navegación, la ventana de consulta, las pruebas y la documentación.
- No toqué host.c, firma, empaquetado, toolchain, Info.plist ni la red del host.

**Qué sustituye a §14:**
- **Cabecera de 80 px** (antes 64): mes y año grandes, y debajo el rango y la relativa compactos. Las píldoras «« Anterior», «Hoy» y «Siguiente »» miden ahora 44 px de alto. La **hora** va a la derecha en `text-5xl`, con el reloj de pared de America/Guayaquil.
- **Ya no hay panel de HOY ni reloj en el panel.** Desaparecen el indicador «ahora» y la fecha larga de hoy.
- **Panel izquierdo (328 × 656):**
  - El **mes fijo** (292 px): « título », iniciales L–D y 6 filas de celdas de 42 × 38, con hoy en un círculo de 28 px, los 3 días visibles con fondo suave y un punto por categoría.
  - Los **3 días siguientes** a los visibles (3 × 94 px): título «Jueves 12 nov» (con el año si no es el de hoy), hasta 2 filas de 33 px de una línea, «+N más» y «Sin eventos». Tocar una fila abre el mismo detalle.
  - La zona horaria.
- **Mes mostrado:** el del primer día visible + un desfase que solo cambian « » (±120 meses como máximo).
  - «Anterior», «Hoy», «Siguiente» y elegir un día ponen el desfase a 0.
  - Hojear meses no mueve la vista de 3 días.
- **Fuera:** la píldora «Mes», el flotante del mes, `calendario.abrir` / `calendario.cerrar` y las clases `pildoraMes`, `iconoMes*`, `mes`, `mesAyuda` y `reloj*`. Se mantienen `calendario.elegir`, `calendario.mes_anterior` y `calendario.mes_siguiente`.
- **Datos:**
  - Una sola lista de la fuente cubre los 6 días que empiezan en el primer día visible (`DIAS_CONSULTA`). Así nunca se mezclan remotos y ficticios.
  - La cuadrícula del mes pide la suya.
  - `ventanaConsulta` incluye siempre los 6 días y la cuadrícula.

**Nodos montados** (arnés):

| Pantalla | Nodos | Tope en las pruebas |
|---|---|---|
| Vista base, con el mes fijo | 377–388 según el mes | 420 (el tope del selector abierto de la 4i) |
| Detalle abierto | 440 | 460 |

Es el pico más alto hasta ahora. Hay que mirar los fps en el iPad con el detalle abierto.

**Pak:** 1 751 360 bytes. Bajan las ranuras de 20 y 24 px regulares, que ya no se usan.

**Pruebas:** 321 pass.
- `tests/escritorio.test.ts` pasa a 28 pruebas: cabecera y presupuesto de alto, días siguientes con cruces de mes, año y bisiesto, mes fijo y presupuesto del panel, y 6 e2e.
- Las e2e cubren la vista inicial, el detalle desde un día siguiente y desde una columna, hojear el mes, elegir un día y la sincronía con Anterior / Hoy / Siguiente.
- Se adaptaron `navegacion`, `tema`, `fuente`, `red-host` (ventana con el mes) y las 3 e2e de `cierre-n4g`, que ahora estresan el mes fijo en lugar del selector.

## 17. Desplazamiento vertical en columnas, días siguientes y detalle (Fase 4k, 2026-11-10)

El esquema con medidas, escrito antes de implementar, está en Resultado.md, en «Scroll vertical Fase 4k».
- Solo cambian el invitado (app, modelo, tema), las pruebas y la documentación.
- No toqué host.c, firma, empaquetado, toolchain, `fuente.js` ni la red del host.

**Contrato:** el de `framework/src/virtual-list.ts` del upstream.
- Viewport `overflow-hidden` sin transformar y lienzo absoluto con `translateY: -offset()` (solo pintura, sin relayout).
- `createScroller` (`@pocketjs/framework/kinetics`): fling 0,998/ms y banda elástica. `step()` se llama en `onFrame`.
- `createGesture` (`@pocketjs/framework/gesture`) con `region` = viewport y `axis: "y"`.
- El componente es `app/calendario/desplazable.tsx`. Difiere de `VirtualList` solo en que admite alturas por ítem, porque las tarjetas miden 54 o 74 px.
- El gesto **no tiene `onTap`**. El toque sigue el camino de `touch-activation.ts` → `pressNode` → `onPress`, y un arrastre de más de 6 px reclama el contacto.

**Viewports:**

| Lista | Viewport | Ítem / paso | Pista |
|---|---|---|---|
| Columna | 560 px | 54–74 / +8 | «Desliza: N más abajo» en una tira de 20 px |
| Día siguiente | 70 px | 33 / 37 | «N más abajo» junto al título |
| Cuerpo del detalle | min(contenido, 520) | renglones de 15–29 px | (solo el pulgar) |

- El pulgar es un rectángulo `#9A3412` de 4 px (3 px en los días siguientes), con alto h²/contenido (mínimo 16) y `translateY` proporcional al offset.
- Solo se montan los ítems que cortan el viewport ± overscan (60 px; una fila en los días siguientes).

**Datos sin recorte:**
- Columnas y días siguientes exponen todos los eventos, con `top`, `alto`, `total` y `contenido`.
- El detalle envuelve completos el título, el lugar, las notas y los participantes, en `renglones` posicionados.
- `modelo.js` (vista semanal antigua, sin uso en la app) conserva su recorte.

**Estado del desplazamiento:**
- Columnas y días siguientes van en `<Index>`, así que la actualización del minuto no corta un arrastre.
- El offset vuelve a 0 al cambiar de día y se acota si el contenido encoge.
- Un detalle nuevo empieza arriba.

**Nodos** (arnés):
- Ficticios: vista base 399 y detalle 444.
- Días de 14 y 5 eventos: base 408 y detalle 439.

**Arnés:** `«~etiqueta:dy»` arrastra con el gesto y el scroller reales del bundle (12 fotogramas de movimiento y 240 para asentar). El dedo se queda dentro de 0–767: una coordenada negativa se envolvería en el empaquetado de toques.

**Pruebas:** 335 pass.
- `tests/desplazamiento.test.ts` (14 pruebas nuevas):
  - matemática pura;
  - modelo con un día de 14 eventos y un día siguiente de 5, más cruces de mes y de año;
  - detalle de 848 caracteres de notas;
  - reglas GLES1 y del contrato;
  - 5 e2e de arrastre: revelar y abrir «Evento 14» y «Jueves 05», detalle largo con × y velo, y vuelta arriba al cambiar de día.
- Fixture nueva: `tests/fixtures/respuesta-muchos-v2.json`, todo ficticio.

**Sin verificar en el dispositivo:**
- la sensación del arrastre y la inercia en el iPad 2;
- que el núcleo recorta con `overflow-hidden` dentro de una columna con borde;
- los fps con los 6 `step()` por fotograma.

## 18. Día actual, mes deslizable y giro de 180° (Fase 4l, 2026-11-11)

Esquema aprobado por Joel (opción A del giro, se mantienen « ») en Resultado.md, «Fase 4l». Cambian el invitado, el host (`host.c` y su parche), el inventario de clases (`manifiesto.ts`: `UIDevice`), las pruebas y la documentación. Firma, empaquetado, plist, toolchain y red: sin cambios.

**Panel del día actual** (sustituye a los 3 días siguientes de §16/§17):
- 298 px = título 22 + 4 + lista 250 + 4 + pista 18. Filas de 33 px cada 37, con el `Desplazable` de §17.
- El título y la pista son un solo nodo de texto cada uno, y el margen de montaje es de 4 px. Con un día de 14 eventos en el panel Y en la columna, la vista base monta 420 nodos (tope 420).
- Hoy es la fecha del dispositivo, no la de la vista. Los eventos se piden aparte (`listaHoy`: desde ayer, 2 días, para incluir lo que empezó anoche).
- El detalle busca el id en la lista de la vista y, si no está, en la de hoy.
- Sin eventos: «Sin eventos hoy». Si la caché remota no cubre hoy (vista más allá del tope de 120 días): «Toca Hoy para ver los eventos de hoy».

**Mes deslizable:**
- `createGesture` con `axis: "x"` y `region` = el bloque del mes, sin `onTap`.
- Al soltar, `deslizarMes(dx, dy)`: si |dx| > 40 y |dx| > |dy|, ±1 mes con el mismo `hojearMes` de « ».
- Un arrastre que pasa la holgura de 6 px cancela el toque del día.

**Corrección de la 4k:**
- `scrollerDeLista` pasa la clave por `createMemo`. Antes, `on(clave)` saltaba con cada recálculo de la vista (minuto, sincronización, navegar) y devolvía la lista arriba aunque el día no cambiara.

**Giro de 180° (host.c):**
- Antes de esta fase la app no giraba: plist solo Portrait, controlador Portrait con `shouldAutorotate = NO` y transform fijo de +pi/2 (botón de inicio a la derecha).
- Ahora el host sigue al dispositivo:
  - en `launch_application`, `[[UIDevice currentDevice] beginGeneratingDeviceOrientationNotifications]`;
  - en `pocket_tick`, cada 15 fotogramas y sin dedos en pantalla, lee `orientation`:
    - 3 (LandscapeLeft) → transform {0, 1, −1, 0};
    - 4 (LandscapeRight) → {0, −1, 1, 0};
    - cualquier otro valor se ignora: nunca vertical.
- UIKit no rota la interfaz, así que no cambian los bounds ni el drawable GL. `locationInView:` invierte el transform de la vista, y `logical_touch_point` y `visit_touches` quedan idénticos al upstream.
- El status añade `orientation=` (3/4) y `orientation_turns=`.
- El parche está regenerado (+976/−28 frente a `fddc5f3`) y `alcance_c` da 0 usos fuera de alcance.

**Por qué no la autorrotación de UIKit:**
- Declarar Landscape en el plist con un controlador Portrait lanza `UIApplicationInvalidInterfaceOrientation`.
- Pasar a autorrotación completa exigiría una imagen de arranque horizontal, cambiar `contrato.ts` y `verificar_plist.py`, y rehacer el renderbuffer en cada giro.

**Pruebas:** 350 pass. `tests/dia actual y mes.test.ts` (14 nuevas):
- `deslizarMes`;
- 4 e2e del mes: izquierda/derecha, umbral y eje dominante, el toque de un día tras deslizar, Hoy, cruce dic–ene con hoy = 30 dic;
- 4 e2e o estáticas del panel: 0, pocos y muchos eventos, y sin restos de los días siguientes;
- 5 comprobaciones estáticas del host.

El arnés suma `«↔etiqueta:dx[:dy]»` (arrastre horizontal) y `«~^etiqueta:dy»` (arrastre sobre la última aparición).

**Sin verificar en el dispositivo:**
- que al voltear el iPad la imagen gire 180° en ≤ 0,25 s (15 fotogramas) y que los toques acierten en las dos posiciones;
- la imagen de arranque (vertical, sin cambios);
- la sensación del deslizamiento del mes y del desplazamiento del panel.

## 19. Calendarios reales: UTM, despacho y personal (Fase 5 «calendarios reales», 2026-11-11)

El esquema y su aprobación están en `Resultado.md`, en «Calendarios reales Fase 5». El contrato v2 y los pasos de Joel en Google y Vercel están en `docs/CONTRATO_BACKEND_CALENDARIO.md`. Joel aprobó la ruta A (dirección secreta iCal) y los cambios de host a, b y c.

**Backend (`backend/`, raíz del proyecto de Vercel, sin dependencias npm):**
- `lib/ical.js` analiza el .ics y `lib/recurrencia.js` expande RRULE, EXDATE, RDATE y RECURRENCE-ID.
- `lib/zonas.js` convierte la TZID con `Intl` y `lib/normalizar.js` produce el JSON v2.
- `lib/manejador.js` lleva la clave, el rango, la caché de 5 min por calendario (con una copia buena de menos de 1 h si Google falla) y el presupuesto de 480 KiB.
- `api/calendario.js` y `api/salud.js` son las funciones Node de Vercel.
- `google.js` (ruta B) queda en reserva y `.vercelignore` lo excluye.

**App:**
- **Contrato v2:** `calendario`, y `inicio`/`fin` en RFC 3339 o fecha.
- **Color:** un color por calendario (`CALENDARIOS_TEMA`), con su leyenda en el pie.
- **Ventana:** el mes mostrado ± 1 mes.
- **Refresco:** al abrir, al volver de segundo plano (salto de reloj de más de 5 s), al cambiar de mes y cada 15 min.
- **Sin ficticios con configuración:** si hay configuración, no se muestran ficticios.
- **Sin conexión:** el pie muestra «Sin conexión, datos de HH:MM».

**host.c, cambios justificados:**

| Cambio | Qué hace | Por qué hace falta |
|---|---|---|
| a) `globalThis.cacheCalendario = { leer, escribir }` | `/var/mobile/Library/Caches/dev.local.calendario-ipad2.eventos.json`. Al leer: `O_NOFOLLOW`, archivo regular, del usuario, permisos 600, como mucho 1 MiB. Al escribir: temporal 600, `fsync` y `rename` (escritura atómica). | El runtime nativo no monta `fs`, así que el guest no puede persistir nada. |
| b) `x-vercel-protection-bypass` | Campo opcional `bypass` del mismo archivo de configuración: de 16 a 128 caracteres; si no es válido, `config-invalida`. Solo va como cabecera; nunca llega al guest ni al status, y se borra al cerrar. | La protección de los despliegues *preview* de Vercel. |
| c) Status | `http=pendiente\|ok\|error` (con configuración válida), `http_ultima_sync=HH:MM`, `cache_disco=sin-archivo\|ok\|error` y `cache_disco_bytes`. `record` pasa de 1536 a 2048. | El encargo lo pide. |

Solo usa POSIX (`fchmod`, `fsync`, `rename`, `unlink`, `localtime_r`, `strftime`), sin clases ObjC nuevas. No cambian ni `Info.plist`, ni la firma, ni el empaquetado, ni `toolchain.json`, ni `runtime.c`. **Hay que recompilar en el Mac**: `runtime-sintaxis` con `-Werror` es la primera comprobación real.

**TLS medido desde Windows (no desde el iPad):**
- La cadena de `*.vercel.app` es Google Trust Services WR1 → GTS Root R1 → firma cruzada de **GlobalSign Root CA**, una raíz de 1998 presente en iOS 9. Esa firma cruzada vence el 2028-01-28.
- Acepta TLS 1.2 con ECDHE-RSA-AES-GCM y curvas P-256 y P-384.
- Joel lo confirmó en Safari del iPad el 2026-11-11 (G4).

**Pruebas nuevas:**
- `tests/ical recurrentes.test.ts` (11);
- `tests/ical zonas y todo el dia.test.ts` (16, con 3 de la UTM libre/ocupado);
- `tests/backend calendarios.test.ts` (13);
- `tests/calendarios reales.test.ts` (12).

`tests/fuente.test.ts` está reescrita para v2 (18). La suite completa da 401 pass.

**Ajuste del 2026-11-11 (decisión de Joel):** la UTM usa su dirección iCal pública (solo libre/ocupado). Sus eventos salen como «Ocupado», sin lugar ni notas (`backend/lib/normalizar.js`, `SOLO_OCUPADO`). El TLS a `*.vercel.app` está confirmado en Safari del iPad.
