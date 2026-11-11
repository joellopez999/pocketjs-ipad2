# Calendario semanal PocketJS para iPad 2 (iOS 9.3.5)

App **PocketJS (Solid)** con vista semanal horizontal de 1024x768 a densidad 1, panel «Hoy» de letras grandes
(hora de 54 px, día de 36 px), textos en español con tildes y eñe, y hora civil de **America/Guayaquil (UTC−5)**.
Todos los eventos son **FICTICIOS**: llevan `ficticio: true` y el prefijo `[F]`, los datos sin esa marca se rechazan,
y en pantalla hay un aviso permanente. No hay Google, cuentas ni eventos reales.

> **Fase 4 (adaptación nativa, SDK iOS 9.3 real):** el fork del host UIKit/GLES 1.1 está en
> [`nativo/ipad2-ios9/`](nativo/ipad2-ios9/). Es `host.c`/`runtime.c` del iPod con un parche exacto contra `fddc5f3`:
> controlador raíz para iOS 9 y admisión 1024x768 @1. El build para el Mac
> ([`nativo/herramientas/ipad2-ios9.ts`](nativo/herramientas/ipad2-ios9.ts)) enlaza con ld-classic
> `-platform_version ios 9.0 9.3`, PIE y LC_MAIN contra el SDK 9.3 medido
> ([`toolchain.json`](perfiles/ipad2-ios9-dev/toolchain.json)). Solo empaqueta un Mach-O armv7 real.
> **Aún no se ha compilado ni enlazado PocketJS para iOS 9**: lo hará el coordinador en el Mac tras revisar
> [docs/NATIVO_IPAD2_IOS9.md](docs/NATIVO_IPAD2_IOS9.md). En Windows pasan 160 pruebas; ninguna ejecuta el host.
> La instalación sigue no soportada y no se declara compatibilidad con el iPad.
>
> **Fase 3 (solo PocketJS nativo):** el perfil independiente [`perfiles/ipad2-ios9-dev/`](perfiles/ipad2-ios9-dev/)
> (1024x768 @1) pasa el validador del upstream y produce `dist/ipad2-ios9-dev/calendario.pocket`. Hay contrato
> ejecutable de admisión, Info.plist con UIDeviceFamily 2, IPA e instalación (no soportada), y el informe de viabilidad
> está en [docs/INFORME_IOS9.md](docs/INFORME_IOS9.md). **Sigue sin haber binario, enlace UIKit ni ejecución en el
> iPad**: falta el insumo de sistema iOS 9 (SDK de Apple o cache propio). Desde esta fase no se desarrolla ninguna
> alternativa web. El `.pocket` `web-app` y `demo/` se conservan solo como contraejemplo e histórico.
>
> **Estado honesto** (detalle en [Resultado.md](Resultado.md)):
> - ✅ La app compila con el **compilador PocketJS real** (upstream `fddc5f3`) para el host `web-app` a 1024x768 @1.
> - ✅ `bun test`: 160 pasan en la fase 4 (69 en la fase 2). La lógica coincide con tzdata en 330 960 instantes.
> - ⚠️ El upstream no tiene host iPad (`ipodtouch4-dev` rechaza 1024x768). El fork propio `nativo/ipad2-ios9` existe como código, **sin compilar**.
> - ❌ No hay IPA, no se ha probado en el iPad y **no se declara compatibilidad ni instalabilidad con iOS 9.3.5**.

## Tres cosas distintas
| Qué | Dónde | Qué demuestra |
|---|---|---|
| **App PocketJS** | `app/calendario/` | Código PocketJS real que el compilador upstream acepta (tipos, clases y glifos). No demuestra que funcione en iOS. |
| **Demo web** | `demo/index.html` | Canvas del navegador con una escena equivalente. **No es PocketJS ni es nativa.** |
| **Host nativo** | `nativo/ipad2-ios9/` | Código C y build para el Mac. **Sin compilar ni enlazar todavía.** |
| **Prueba nativa** | — | **No existe.** Necesita el build del Mac y, para el iPad, una fase autorizada por Joel con un camino de instalación validado. |

## Estructura
| Ruta | Contenido |
|---|---|
| `app/calendario/{main,app}.tsx` | App Solid: `View`/`Text` de `@pocketjs/framework/components`, `onFrame` de `@pocketjs/framework/lifecycle`. |
| `app/calendario/pocket.app.json` | Manifiesto `pocket: 2`, viewport fijo `[1024,768]` nativo, `requires: text.glyphs.baked`. |
| `app/calendario/fonts.json` | Glifos horneados: ASCII, Latin-1 (á é í ó ú ñ Ñ ü ¿ ¡) y – — · … −. |
| `src/core/` | Hora civil sin `Intl` (`civil.js`), eventos, reloj de pared y español. Tiene `.d.ts` para el chequeo TS. |
| `src/ui/modelo.js` | Modelo de vista puro que la app pinta (límites de texto, «+N más»). |
| `src/ui/escena.js` | Escena con primitivas que solo usa la demo web. |
| `src/data/ficticios.js` | Datos ficticios: juego fijo para las pruebas y generador semanal. |
| `tests/` | 8 archivos `bun:test` (160 pruebas) y `tests/ayudas/` (fixture Mach-O sintético). |
| `tools/validar.sh` | Repite toda la validación. |
| `tools/verificar_vectores.py`, `tools/barrido_js.mjs`, `tools/comparar_barrido.py` | Oráculo independiente con datetime y tzdata. |
| `ipad2/pocket.host.json` | Propuesta `ipad2-dev` de la fase 2, **sustituida** (ver `ipad2/LEEME.md`). |
| `perfiles/ipad2-ios9-dev/` | Perfil independiente: `pocket.host.json`, `contrato.ts`, `manifiesto.ts`, `toolchain.json` (SDK 9.3 medido; revisión humana pendiente) y `toolchain-requisitos.json` (histórico de la fase 3). |
| `nativo/ipad2-ios9/` | Fork del host: `host.c`, `runtime.c` y sus `.patch` contra `fddc5f3`. |
| `nativo/herramientas/` | Build del Mac (`ipad2-ios9.ts`), lector TBD, comprobador Mach-O, empaquetado, generadores de manifiesto, parches y lista de transferencia. |
| `nativo/TRANSFERENCIA.json` | 55 archivos con SHA-256 para la transferencia sancionada. Excluye SDK, upstream, `node_modules` y `.herramientas`. |
| `docs/NATIVO_IPAD2_IOS9.md` | Cambios del fork, decisiones de enlace, comandos del Mac (no ejecutados) y pendientes. |
| `docs/INFORME_IOS9.md` | Viabilidad iOS 9: niveles de evidencia, insumos, extractor, Csu/libgcc/PIE, comandos para el Mac. |
| `docs/ADAPTACION_IPAD2.md` | Hechos verificados del upstream con `archivo:línea`, cambios del host, sysroot y compilación en el Mac. |
| `upstream/pocketjs/` | Clon de solo lectura (commit `fddc5f3`), sin push y sin cambios de remotos. |
| `.herramientas/` | Bun 1.4.2 portable (SHA-256 verificado) y `tzdata` de Python, ambos locales. |

## Reproducir

### Windows (lo que se ejecutó)
```sh
# Git Bash, desde la raíz del proyecto
(cd upstream/pocketjs && ../../.herramientas/bun/bun-windows-x64/bun.exe install --frozen-lockfile --ignore-scripts)
PYTHONPATH="$PWD/.herramientas/py" bash tools/validar.sh
```
`tools/validar.sh` hace nueve pasos:
1. `pocket check` contra `ipodtouch4-dev`, donde **se espera el rechazo** del viewport.
2. `pocket compile` para `ipad2-ios9-dev`.
3. `pocket compile` para `web-app`, como contraejemplo.
4. `bun test ./tests`.
5. Oráculo Python.
6. Barrido de `civil.js` contra tzdata.
7. Lectura del Info.plist con plistlib.
8. Del fork nativo: `toolchain.json` contra la evidencia, el plan de comandos del Mac **sin ejecutar** y la lista de transferencia.
9. SHA-256 de los paquetes.

### Mac (fase posterior)
Ver [docs/NATIVO_IPAD2_IOS9.md §5](docs/NATIVO_IPAD2_IOS9.md): `nativo/herramientas/ipad2-ios9.ts compilar --sdk … --quickjs …`.
Esos comandos son para que el coordinador los revise; **no los he ejecutado**. La sección §4 de
[ADAPTACION_IPAD2.md](docs/ADAPTACION_IPAD2.md) es de la fase 2 y queda sustituida.

### Demo web (NO nativa, NO PocketJS)
```sh
python -m http.server 8000 --bind 127.0.0.1     # desde la raíz
# http://127.0.0.1:8000/demo/index.html?t=2026-11-09T02:00:00Z
```

## Decisiones de diseño (reversibles)
- **Reloj**: el reloj de PocketJS es un contador de fotogramas (`framework/src/clock.ts`). La fecha civil sale de
  `Date.now()` convertido a Guayaquil, y `onFrame` solo dispara la revisión. Es una salida deliberada del determinismo
  del upstream y está aislada en `fuenteReloj()`; `globalThis.__CALENDARIO_MS_FIJO` la fija para capturas.
- **Zona fija en código** (UTC−5, más el horario de verano de 1992-93), sin `Intl`, porque QuickJS en iOS no garantiza datos de zona.
- **Semana de lunes a domingo (ISO 8601)**. Eventos de día completo como fechas `[inicio, finExclusivo)`.
- **Texto pre-partido en líneas** (`envolver`) con una estimación de 0,55 em, para no depender del ajuste de línea del núcleo.
- **Host iPad con interfaz vertical y vista girada**, igual que el iPod, para evitar el cambio de `bounds` de iOS 8+. El
  controlador raíz solo admite la orientación vertical.
- **Enlace iOS 9**: LC_MAIN + PIE + `-platform_version ios 9.0 9.3`, sin Csu ni `crt_globals` (ver `toolchain.json`).
