# Resultado — Cabecera N5 restaurada y paleta minimalista (3 columnas)

## 1. Cabecera superior de 80 px y navegación ±1 día
- [app.tsx](file:///C:/Users/lopez/OneDrive/Desktop/Temporal/Calendario%20iPad/Antigravity/app/calendario/app.tsx): restaurado el bloque `C.cabecera` (`80 px`) encima de las 3 columnas con `mesAnio`, `rango` + `diasTexto` a la izquierda, píldoras de `44 px` (`DiasAnterior`, `DiasHoy`, `DiasSiguiente`) al centro y `cabeceraHora` a la derecha.
- `« Anterior` y `Siguiente »` desplazan ±1 día el par centro/derecha; `Hoy` vuelve a hoy/mañana y restablece `desfaseMes = 0`; el botón `Hoy` se resalta (`C.pildoraHoyFuera`) cuando `dias !== 0`, reportando cada acción con `reportAppAction`.
- [escritorio.js](file:///C:/Users/lopez/OneDrive/Desktop/Temporal/Calendario%20iPad/Antigravity/src/ui/escritorio.js) y [escritorio.d.ts](file:///C:/Users/lopez/OneDrive/Desktop/Temporal/Calendario%20iPad/Antigravity/src/ui/escritorio.d.ts): `cabeceraAlto: 80`, `cuerpoAlto: 656` (`768 - 80 - 32`), `columnaLista: 544`, `celdaMesAlto: 44`; `modeloEscritorio(ms, eventos, dias)` expone `dias`, `mesAnio`, `rango`, `diasTexto`, `hora` y etiquetas dinámicas por columna (`Hoy`, `Mañana`, `Ayer` o mes).

## 2. Paleta sobria y minimalista (`src/ui/tema.ts`)
- [tema.ts](file:///C:/Users/lopez/OneDrive/Desktop/Temporal/Calendario%20iPad/Antigravity/src/ui/tema.ts):
  - Fondo general `#FAFAFA`, paneles/columnas `#FFFFFF` con borde `#E5E5E5`, cabecera y barra inferior `#F4F4F5` con borde `#E5E5E5`.
  - Tinta principal `#18181B`, secundaria `#71717A` (`#52525B` sobre `#F4F4F5` para cumplir WCAG AA ≥ 4,5:1).
  - Acento único `#2563EB` (círculo hoy, botón `Hoy` resaltado, día en vista `#EFF6FF`, punto de sync al día); error `#DC2626` / `#B91C1C`, sincronizando `#D97706`.
  - Calendarios: UTM `#7C3AED` (`#F5F3FF`), Despacho `#0891B2` (`#ECFEFF`, todo el día `#0E7490` para ≥ 4,5:1), Personal `#16A34A` (`#F0FDF4`, todo el día `#15803D` para ≥ 4,5:1), Audiencias `#BE185D` (`#FDF2F8`).
  - Detalle blanco `#FFFFFF` con borde `#E5E5E5` y velo oscuro sólido opaco `#3F3F46` (sin `opacity-*` sobre subárbol en GLES1, contraste 10,6:1).

## 3. Presupuesto de nodos (límites 420 / 460 intactos)
- **Vista inicial (`LUNES_9`, ficticios)**: **286 nodos** estimados (`272 + 14` de cabecera) `≤ 420`.
- **Con detalle abierto (`LUNES_9`, ficticios)**: **311 nodos** estimados `≤ 460`.

## 4. Pruebas actualizadas y verificación local (sin compilar)
- Actualizadas [tema.test.ts](file:///C:/Users/lopez/OneDrive/Desktop/Temporal/Calendario%20iPad/Antigravity/tests/tema.test.ts), [escritorio.test.ts](file:///C:/Users/lopez/OneDrive/Desktop/Temporal/Calendario%20iPad/Antigravity/tests/escritorio.test.ts), [desplazamiento.test.ts](file:///C:/Users/lopez/OneDrive/Desktop/Temporal/Calendario%20iPad/Antigravity/tests/desplazamiento.test.ts), [navegacion.test.ts](file:///C:/Users/lopez/OneDrive/Desktop/Temporal/Calendario%20iPad/Antigravity/tests/navegacion.test.ts) y [calendarios reales.test.ts](file:///C:/Users/lopez/OneDrive/Desktop/Temporal/Calendario%20iPad/Antigravity/tests/calendarios%20reales.test.ts).
- En Windows (Node.js v26.13.1): pasan **9/9** suites ejecutables localmente (`cambio-dia` 8/8, `eventos` 12/12, `fechas` 16/16, `semana` 13/13, `escena` 8/8, `modelo` 12/12, `tema` 13/13, `escritorio` 6/6, `dia actual y mes` 8/8).
- **Pendiente en la Mac**: ejecutar `bun test --no-env-file ./tests`.
