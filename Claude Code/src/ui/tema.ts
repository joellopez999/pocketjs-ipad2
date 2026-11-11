// Tema cálido del calendario (Fase 4h; ampliado en la Fase 4i, 2026-11-09: escritorio de 3 días,
// tarjetas pulsables y detalle de evento flotante; Fase 4j: hora en la cabecera de 80 px, mes fijo y
// 3 días siguientes en el panel izquierdo, sin selector mensual flotante; Fase 4l: el día actual en su lugar). TODAS las clases de la vista viven aquí como
// literales completos: el compilador de PocketJS convierte en registro de estilo cualquier literal
// cuyos tokens sean todos utilities (styling.md, «all-or-nothing rule»), aunque no esté en un
// atributo `class`. OJO: el paso 1 de tools/build.ts solo recorre módulos .ts/.tsx (resolveImport),
// por eso este archivo es .ts y no .js: en un .js sus literales no se compilarían. app.tsx solo referencia estas constantes. tests/tema.test.ts comprueba contraste,
// categorías distintas, píldoras y que la compilación no rechaza ningún literal.
//
// Elección: modo CLARO cálido (papel crema) con acento terracota. Motivo: en el LCD del iPad 2 un
// fondo claro se lee mejor con luz de día, y no hace falta invertir los colores por categoría.
//
// Subset usado (todo de site/content/docs/styling.md, sin texturas nuevas):
//   colores hex `bg-[#…]` / `text-[#…]` / `border-[#…]`; `rounded-sm|md|lg|xl`; `rounded-full` solo con
//   w/h fijos en el mismo literal; `border` / `border-2`; UN degradado cardinal (`bg-gradient-to-r`)
//   en la cabecera; `active:` en píldoras, tarjetas y celdas; tamaños de texto del subset (xs…5xl) y
//   `font-bold`. Fase 4i: `absolute` + `inset-0` + `z-50` para los paneles flotantes; el fondo
//   atenuado es un COLOR SÓLIDO OPACO (un solo rectángulo), nunca `opacity-*` sobre un subárbol.
// Descartado por coste en GLES1 (engine/core/src/draw.rs: esquinas y sombras se emiten como tiras de
// rectángulos con alfa, los degradados como quads con color por vértice): sombras, opacidad sobre
// subárboles, degradados en cada tarjeta, animaciones/transiciones, imágenes y `rounded-full` en
// cajas de tamaño variable (el compilador lo rechaza).

/** Paleta base (hex sin alfa). Las clases de abajo usan estos mismos valores literalmente. */
export const PALETA = Object.freeze({
  papel: "#FBF6EE",
  panel: "#F4E8D8",
  hoyColumna: "#FDEBD3",
  linea: "#EADCC8",
  tinta: "#3B2A20",
  tintaSuave: "#6B4F3A",
  acento: "#C2410C",
  acentoOscuro: "#7C2D12",
  acentoClaro: "#FFEDD5",
  acentoTexto: "#9A3412", // acento para TEXTO sobre papel/panel (#C2410C no llega a 4,5:1 ahí)
  pildora: "#FFF7ED",
  pildoraTexto: "#9A3412",
  pildoraActiva: "#FED7AA",
  hoyPildora: "#FBBF24",
  hoyPildoraActiva: "#F59E0B",
  pie: "#3B2A20",
  pieAviso: "#FDE68A",
  pieTexto: "#F4E8D8",
  blanco: "#FFFFFF",
});

export const CLASES = Object.freeze({
  raiz: "w-[1024] h-[768] flex-col bg-[#FBF6EE]",
  errorCaja: "w-full h-full flex-col items-center justify-center gap-4 bg-[#FBF6EE]",
  errorTitulo: "text-2xl font-bold text-[#B42318]",
  errorAviso: "text-lg text-[#6B4F3A]",
  contenido: "w-full h-full flex-col",
  contenidoItem: "w-full flex-col gap-2",
  tarjetaTextos: "flex-1 flex-col",

  // Cabecera 80 px (Fase 4j; antes 64): degradado cardinal terracota. Izquierda: mes/año grande y, debajo,
  // rango + relativa compactos. Centro: tres píldoras de 44 px. Derecha: la HORA (text-5xl, 65 px de línea).
  cabecera: "w-full h-[80] flex-row items-center gap-4 px-4 bg-gradient-to-r from-[#7C2D12] to-[#C2410C]",
  cabeceraBloque: "flex-1 h-full flex-col justify-center",
  mesAnio: "text-4xl font-bold text-[#FFFFFF]",
  cabeceraLinea: "flex-row items-center gap-2",
  rango: "text-base font-bold text-[#FFFFFF]",
  semanaTexto: "text-sm text-[#FFEDD5]",
  pildoras: "flex-row items-center gap-2",
  pildora: "w-[96] h-[44] rounded-full items-center justify-center bg-[#FFF7ED] active:bg-[#FED7AA]",
  pildoraTexto: "text-sm font-bold text-[#9A3412]",
  pildoraHoyFuera: "w-[96] h-[44] rounded-full items-center justify-center bg-[#FBBF24] active:bg-[#F59E0B]",
  pildoraHoyTexto: "text-sm font-bold text-[#3B2A20]",
  cabeceraHora: "w-[160] text-5xl font-bold text-right text-[#FFFFFF]",

  cuerpo: "w-full h-[656] flex-row",

  // Panel izquierdo (328 × 656, p-4 → 296 × 624): mes fijo (292) + 8 + día actual (298, Fase 4l) + 8 + zona (15).
  panel: "w-[328] h-full flex-col p-4 gap-2 bg-[#F4E8D8]",
  panelZona: "text-xs text-[#6B4F3A]",

  // Vista de 3 días (3 × 232 px) con cuadrícula fina.
  dias: "w-[696] h-full flex-row",
  columna: "w-[232] h-full flex-col gap-2 px-2 border border-[#EADCC8] bg-[#FBF6EE]",
  columnaHoy: "w-[232] h-full flex-col gap-2 px-2 border border-[#EADCC8] bg-[#FDEBD3]",
  columnaCabecera: "w-full h-[60] flex-row items-center gap-3",
  columnaTextos: "flex-col",
  columnaDia: "text-lg font-bold text-[#3B2A20]",
  columnaDiaHoy: "text-lg font-bold text-[#9A3412]",
  columnaEtiqueta: "text-sm text-[#6B4F3A]",
  circuloHoy: "w-[40] h-[40] rounded-full items-center justify-center bg-[#C2410C]",
  circuloOtro: "w-[40] h-[40] rounded-full items-center justify-center bg-[#FBF6EE]",
  numeroHoy: "text-xl font-bold text-[#FFFFFF]",
  numeroOtro: "text-xl font-bold text-[#3B2A20]",
  // Fase 4k: lista desplazable (viewport overflow-hidden SIN transformar; el lienzo interior lleva translateY)
  // de 560 px y, debajo, una tira de 20 px con la pista «Desliza: N más abajo».
  columnaLista: "w-full h-[560] overflow-hidden",
  columnaPista: "w-full h-[20] flex-row items-center",
  columnaPistaTexto: "text-sm font-bold text-[#6B4F3A]",
  // Pulgar: sin barra nativa en PocketJS; rectángulo opaco cuyo alto/translateY vienen de style (desplazamiento.js).
  pulgar: "rounded-sm bg-[#9A3412]",
  hoyLista: "w-full h-[250] overflow-hidden",
  detalleLista: "w-full overflow-hidden",

  // Paneles flotantes (Fase 4i): capa a pantalla completa por encima de todo; dentro, el velo
  // (rectángulo opaco, pulsable: «toque fuera» = cerrar) y, como HERMANO posterior, el panel. Así un
  // toque dentro del panel no sube hasta el velo (cursorTarget solo recorre ancestros).
  capa: "absolute inset-0 z-50 flex-col items-center justify-center",
  velo: "absolute inset-0 flex-col items-center justify-end pb-6 bg-[#3B2A20]",
  veloTexto: "text-base text-[#F4E8D8]",
  cerrar: "w-[44] h-[44] rounded-full items-center justify-center bg-[#FFEDD5] active:bg-[#FED7AA]",
  cerrarTexto: "text-2xl font-bold text-[#9A3412]",
  espaciador: "flex-1",

  // Detalle de evento (600 px, centrado).
  detalle: "w-[600] flex-col gap-3 p-6 rounded-xl border-2 border-[#C2410C] bg-[#FBF6EE]",
  detalleCabecera: "w-full flex-row items-center gap-2",
  detalleTitulo: "text-2xl font-bold text-[#3B2A20]",
  detalleBloque: "w-full flex-col",
  detalleFila: "w-full flex-row gap-3",
  detalleRotulo: "w-[104] text-sm font-bold text-[#6B4F3A]",
  detalleValores: "flex-1 flex-col",
  detalleValor: "text-lg text-[#3B2A20]",
  detalleCuerpo: "text-base text-[#3B2A20]",
  detalleCalendario: "text-xs text-[#6B4F3A]",

  // Mes fijo del panel (Fase 4j; en la 4i era un flotante de 392 px): 44 + 20 + 6 × 38 = 292 px de alto,
  // 7 × 42 = 294 px de ancho. Botones « » de 44 × 44 (control de navegación).
  mesPanel: "w-full h-[292] flex-col",
  mesCabecera: "w-full h-[44] flex-row items-center gap-2",
  mesBoton: "w-[44] h-[44] rounded-full items-center justify-center bg-[#FFEDD5] active:bg-[#FED7AA]",
  mesBotonTexto: "text-2xl font-bold text-[#9A3412]",
  mesTitulo: "flex-1 text-xl font-bold text-center text-[#3B2A20]",
  mesFila: "w-full flex-row",
  mesInicialCaja: "w-[42] h-[20] items-center justify-center",
  mesInicial: "text-sm font-bold text-[#6B4F3A]",
  celda: "w-[42] h-[38] flex-col items-center justify-center gap-1 rounded-md bg-[#FBF6EE] active:bg-[#FED7AA]",
  celdaVista: "w-[42] h-[38] flex-col items-center justify-center gap-1 rounded-md bg-[#FFEDD5] active:bg-[#FED7AA]",
  celdaVacia: "w-[42] h-[38]",
  celdaCirculoHoy: "w-[28] h-[28] rounded-full items-center justify-center bg-[#C2410C]",
  celdaCirculo: "w-[28] h-[28] items-center justify-center",
  celdaNumeroHoy: "text-base font-bold text-[#FFFFFF]",
  celdaNumero: "text-base text-[#3B2A20]",
  puntoVarios: "w-[6] h-[6] rounded-full bg-[#6B4F3A]",
  puntoNinguno: "w-[6] h-[6]",

  // Día actual (Fase 4l; sustituye a los 3 días siguientes de la 4j/4k): 298 px = título 22 + 4 + lista 250
  // + 4 + pista 18. Filas de 33 px (las mismas `fila` de categoría) cada 37.
  hoyPanel: "w-full h-[298] flex-col gap-1",
  // Título y pista: un solo nodo de texto cada uno, con su alto (presupuesto de nodos).
  hoyTitulo: "w-full h-[22] text-base font-bold text-[#9A3412]",
  hoyVacio: "w-full h-[250] flex-col px-2 pt-2",
  hoyVacioTexto: "text-sm text-[#6B4F3A]",
  hoyPista: "w-full h-[18] text-sm font-bold text-[#6B4F3A]",

  // Pie 32 px: aviso (datos ficticios o «solo lectura») + sincronización + leyenda de calendarios (Fase 5).
  pie: "w-full h-[32] flex-row items-center gap-4 px-4 bg-[#3B2A20]",
  pieAviso: "flex-1 text-sm font-bold text-[#FDE68A]",
  leyenda: "flex-row items-center gap-3",
  leyendaItem: "flex-row items-center gap-1",
  leyendaTexto: "text-xs text-[#F4E8D8]",
  // Fase 5: indicador discreto de sincronización (punto 8 px + texto corto) en el pie.
  sync: "flex-row items-center gap-2",
  syncTexto: "text-xs text-[#F4E8D8]",
  syncTextoError: "text-xs font-bold text-[#FCA5A5]",
  syncPuntoOk: "w-[8] h-[8] rounded-full bg-[#4ADE80]",
  syncPuntoEnCurso: "w-[8] h-[8] rounded-full bg-[#FDE68A]",
  syncPuntoError: "w-[8] h-[8] rounded-full bg-[#F87171]",
  syncPuntoApagado: "w-[8] h-[8] rounded-full bg-[#A8A29E]",
});

/**
 * Categorías: barra lateral (color fuerte), tarjeta (tinte suave) y tinta. Los eventos de todo el día
 * usan la tarjeta del color fuerte con texto blanco. Fase 4i: las tarjetas son pulsables (abren el
 * detalle), con estado `active:` visible (tinte `activo` / color `activoFuerte`), y cada categoría
 * tiene su `punto` para el mes fijo y su `fila` compacta para el panel del día actual (Fase 4l; en la 4j, los 3 días siguientes).
 */
export const CATEGORIAS_TEMA = Object.freeze({
  trabajo: Object.freeze({
    nombre: "Trabajo",
    colores: { barra: "#1D4ED8", suave: "#E6EDFC", tinta: "#1E3A8A", activo: "#CCDAF8", activoFuerte: "#1E40AF" },
    tarjetaPanel: "w-full flex-row gap-2 p-2 rounded-lg bg-[#E6EDFC] active:bg-[#CCDAF8]",
    tarjetaPanelAhora: "w-full flex-row gap-2 p-2 rounded-lg border-2 border-[#C2410C] bg-[#E6EDFC] active:bg-[#CCDAF8]",
    tarjetaPanelTodoDia: "w-full flex-row gap-2 p-2 rounded-lg bg-[#1D4ED8] active:bg-[#1E40AF]",
    tarjetaColumna: "flex-row gap-2 p-2 rounded-lg bg-[#E6EDFC] active:bg-[#CCDAF8]",
    tarjetaColumnaTodoDia: "flex-row gap-2 p-2 rounded-lg bg-[#1D4ED8] active:bg-[#1E40AF]",
    barra: "w-[4] rounded-sm bg-[#1D4ED8]",
    etiqueta: "text-sm font-bold text-[#1D4ED8]",
    texto: "text-lg text-[#1E3A8A]",
    textoColumna: "text-base text-[#1E3A8A]",
    muestra: "w-[10] h-[10] rounded-sm bg-[#1D4ED8]",
    punto: "w-[6] h-[6] rounded-full bg-[#1D4ED8]",
    // Fila compacta (Fase 4j; Fase 4l: panel del día actual): 33 px, una línea a text-sm.
    fila: "h-[33] flex-row items-center gap-2 px-2 rounded-md bg-[#E6EDFC] active:bg-[#CCDAF8]",
    filaTodoDia: "h-[33] flex-row items-center gap-2 px-2 rounded-md bg-[#1D4ED8] active:bg-[#1E40AF]",
    filaBarra: "w-[4] h-[21] rounded-sm bg-[#1D4ED8]",
    filaHora: "w-[44] text-sm font-bold text-[#1D4ED8]",
    filaTexto: "flex-1 text-sm text-[#1E3A8A]",
  }),
  clases: Object.freeze({
    nombre: "Clases",
    colores: { barra: "#0F766E", suave: "#DCF2EC", tinta: "#134E4A", activo: "#BDE6DA", activoFuerte: "#115E59" },
    tarjetaPanel: "w-full flex-row gap-2 p-2 rounded-lg bg-[#DCF2EC] active:bg-[#BDE6DA]",
    tarjetaPanelAhora: "w-full flex-row gap-2 p-2 rounded-lg border-2 border-[#C2410C] bg-[#DCF2EC] active:bg-[#BDE6DA]",
    tarjetaPanelTodoDia: "w-full flex-row gap-2 p-2 rounded-lg bg-[#0F766E] active:bg-[#115E59]",
    tarjetaColumna: "flex-row gap-2 p-2 rounded-lg bg-[#DCF2EC] active:bg-[#BDE6DA]",
    tarjetaColumnaTodoDia: "flex-row gap-2 p-2 rounded-lg bg-[#0F766E] active:bg-[#115E59]",
    barra: "w-[4] rounded-sm bg-[#0F766E]",
    etiqueta: "text-sm font-bold text-[#115E59]", // teal-800: #0F766E no llega a 4,5:1 sobre el tinte pulsado
    texto: "text-lg text-[#134E4A]",
    textoColumna: "text-base text-[#134E4A]",
    muestra: "w-[10] h-[10] rounded-sm bg-[#0F766E]",
    punto: "w-[6] h-[6] rounded-full bg-[#0F766E]",
    // Fila compacta (Fase 4j; Fase 4l: panel del día actual): 33 px, una línea a text-sm.
    fila: "h-[33] flex-row items-center gap-2 px-2 rounded-md bg-[#DCF2EC] active:bg-[#BDE6DA]",
    filaTodoDia: "h-[33] flex-row items-center gap-2 px-2 rounded-md bg-[#0F766E] active:bg-[#115E59]",
    filaBarra: "w-[4] h-[21] rounded-sm bg-[#0F766E]",
    filaHora: "w-[44] text-sm font-bold text-[#115E59]",
    filaTexto: "flex-1 text-sm text-[#134E4A]",
  }),
  audiencias: Object.freeze({
    nombre: "Audiencias",
    colores: { barra: "#86198F", suave: "#F7E8F8", tinta: "#5B0F63", activo: "#EED2F0", activoFuerte: "#701A75" },
    tarjetaPanel: "w-full flex-row gap-2 p-2 rounded-lg bg-[#F7E8F8] active:bg-[#EED2F0]",
    tarjetaPanelAhora: "w-full flex-row gap-2 p-2 rounded-lg border-2 border-[#C2410C] bg-[#F7E8F8] active:bg-[#EED2F0]",
    tarjetaPanelTodoDia: "w-full flex-row gap-2 p-2 rounded-lg bg-[#86198F] active:bg-[#701A75]",
    tarjetaColumna: "flex-row gap-2 p-2 rounded-lg bg-[#F7E8F8] active:bg-[#EED2F0]",
    tarjetaColumnaTodoDia: "flex-row gap-2 p-2 rounded-lg bg-[#86198F] active:bg-[#701A75]",
    barra: "w-[4] rounded-sm bg-[#86198F]",
    etiqueta: "text-sm font-bold text-[#86198F]",
    texto: "text-lg text-[#5B0F63]",
    textoColumna: "text-base text-[#5B0F63]",
    muestra: "w-[10] h-[10] rounded-sm bg-[#86198F]",
    punto: "w-[6] h-[6] rounded-full bg-[#86198F]",
    // Fila compacta (Fase 4j; Fase 4l: panel del día actual): 33 px, una línea a text-sm.
    fila: "h-[33] flex-row items-center gap-2 px-2 rounded-md bg-[#F7E8F8] active:bg-[#EED2F0]",
    filaTodoDia: "h-[33] flex-row items-center gap-2 px-2 rounded-md bg-[#86198F] active:bg-[#701A75]",
    filaBarra: "w-[4] h-[21] rounded-sm bg-[#86198F]",
    filaHora: "w-[44] text-sm font-bold text-[#86198F]",
    filaTexto: "flex-1 text-sm text-[#5B0F63]",
  }),
  personal: Object.freeze({
    nombre: "Personal",
    colores: { barra: "#3F6212", suave: "#EDF5DF", tinta: "#2F4A09", activo: "#D9EBBD", activoFuerte: "#365314" },
    tarjetaPanel: "w-full flex-row gap-2 p-2 rounded-lg bg-[#EDF5DF] active:bg-[#D9EBBD]",
    tarjetaPanelAhora: "w-full flex-row gap-2 p-2 rounded-lg border-2 border-[#C2410C] bg-[#EDF5DF] active:bg-[#D9EBBD]",
    tarjetaPanelTodoDia: "w-full flex-row gap-2 p-2 rounded-lg bg-[#3F6212] active:bg-[#365314]",
    tarjetaColumna: "flex-row gap-2 p-2 rounded-lg bg-[#EDF5DF] active:bg-[#D9EBBD]",
    tarjetaColumnaTodoDia: "flex-row gap-2 p-2 rounded-lg bg-[#3F6212] active:bg-[#365314]",
    barra: "w-[4] rounded-sm bg-[#3F6212]",
    etiqueta: "text-sm font-bold text-[#3F6212]",
    texto: "text-lg text-[#2F4A09]",
    textoColumna: "text-base text-[#2F4A09]",
    muestra: "w-[10] h-[10] rounded-sm bg-[#3F6212]",
    punto: "w-[6] h-[6] rounded-full bg-[#3F6212]",
    // Fila compacta (Fase 4j; Fase 4l: panel del día actual): 33 px, una línea a text-sm.
    fila: "h-[33] flex-row items-center gap-2 px-2 rounded-md bg-[#EDF5DF] active:bg-[#D9EBBD]",
    filaTodoDia: "h-[33] flex-row items-center gap-2 px-2 rounded-md bg-[#3F6212] active:bg-[#365314]",
    filaBarra: "w-[4] h-[21] rounded-sm bg-[#3F6212]",
    filaHora: "w-[44] text-sm font-bold text-[#3F6212]",
    filaTexto: "flex-1 text-sm text-[#2F4A09]",
  }),
});

/** Texto sobre las tarjetas de todo el día (fondo del color fuerte de la categoría). */
export const TEXTO_TODO_DIA = Object.freeze({
  etiqueta: "text-sm font-bold text-[#FFFFFF]",
  texto: "text-lg font-bold text-[#FFFFFF]",
  textoColumna: "text-base font-bold text-[#FFFFFF]",
  fila: "flex-1 text-sm font-bold text-[#FFFFFF]",
  filaBarra: "w-[4] h-[21] rounded-sm bg-[#FFFFFF]",
});

export const ORDEN_CATEGORIAS: readonly Categoria[] = Object.freeze(["trabajo", "clases", "audiencias", "personal"] as const);

export type Categoria = "trabajo" | "clases" | "audiencias" | "personal";
export type TemaCategoria = (typeof CATEGORIAS_TEMA)[Categoria];

/**
 * Fase 5 «calendarios reales»: un color por CALENDARIO, con tres paletas de la 4h que ya pasan la prueba de
 * contraste: UTM = verde azulado («clases»), Despacho = azul («trabajo»), Personal = la de «personal».
 */
export type Calendario = "utm" | "despacho" | "personal";
export const CALENDARIOS_TEMA = Object.freeze({
  utm: Object.freeze({ ...CATEGORIAS_TEMA.clases, nombre: "UTM" }),
  despacho: Object.freeze({ ...CATEGORIAS_TEMA.trabajo, nombre: "Despacho" }),
  personal: CATEGORIAS_TEMA.personal,
});
export const ORDEN_CALENDARIOS: readonly Calendario[] = Object.freeze(["utm", "despacho", "personal"] as const);

/** Clases de un calendario (o de una categoría 4h); uno desconocido cae en "personal" (el modelo ya lo valida). */
export function temaCategoria(categoria: string): TemaCategoria {
  return (CALENDARIOS_TEMA as unknown as Record<string, TemaCategoria>)[categoria] ?? (CATEGORIAS_TEMA as Record<string, TemaCategoria>)[categoria] ?? CATEGORIAS_TEMA.personal;
}

/**
 * Pares texto/fondo que se ven en pantalla, para la prueba de contraste: [qué, clase de fondo,
 * clase de texto]. El fondo de un degradado se comprueba contra cada parada.
 */
export function paresDeContraste(): [string, string, string][] {
  const C = CLASES;
  /** Fondo pulsado: quita el fondo normal para que quede solo el de `active:`. */
  const pulsado = (clase: string) => clase.replace(/bg-\[#[0-9A-F]{6}\] active:/, "");
  const pares: [string, string, string][] = [
    ["cabecera mes/año", C.cabecera, C.mesAnio],
    ["cabecera hora", C.cabecera, C.cabeceraHora],
    ["cabecera rango", C.cabecera, C.rango],
    ["cabecera relativa", C.cabecera, C.semanaTexto],
    ["píldora", C.pildora, C.pildoraTexto],
    ["píldora pulsada", pulsado(C.pildora), C.pildoraTexto],
    ["píldora Hoy fuera de hoy", C.pildoraHoyFuera, C.pildoraHoyTexto],
    ["píldora Hoy pulsada", pulsado(C.pildoraHoyFuera), C.pildoraHoyTexto],
    ["panel zona", C.panel, C.panelZona],
    ["hoy título", C.panel, C.hoyTitulo],
    ["hoy pista", C.panel, C.hoyPista],
    ["hoy vacío", C.panel, C.hoyVacioTexto],
    ["columna día", C.columna, C.columnaDia],
    ["columna hoy día", C.columnaHoy, C.columnaDiaHoy],
    ["columna etiqueta", C.columna, C.columnaEtiqueta],
    ["columna hoy etiqueta", C.columnaHoy, C.columnaEtiqueta],
    ["columna número", C.circuloOtro, C.numeroOtro],
    ["círculo hoy", C.circuloHoy, C.numeroHoy],
    ["columna pista", C.columna, C.columnaPistaTexto],
    ["columna hoy pista", C.columnaHoy, C.columnaPistaTexto],
    ["velo", C.velo, C.veloTexto],
    ["cerrar ×", C.cerrar, C.cerrarTexto],
    ["cerrar × pulsado", pulsado(C.cerrar), C.cerrarTexto],
    ["detalle título", C.detalle, C.detalleTitulo],
    ["detalle rótulo", C.detalle, C.detalleRotulo],
    ["detalle valor", C.detalle, C.detalleValor],
    ["detalle cuerpo", C.detalle, C.detalleCuerpo],
    ["detalle calendario", C.detalle, C.detalleCalendario],
    ["mes título", C.panel, C.mesTitulo],
    ["mes iniciales", C.panel, C.mesInicial],
    ["mes « »", C.mesBoton, C.mesBotonTexto],
    ["mes « » pulsado", pulsado(C.mesBoton), C.mesBotonTexto],
    ["mes día", C.celda, C.celdaNumero],
    ["mes día pulsado", pulsado(C.celda), C.celdaNumero],
    ["mes día en vista", C.celdaVista, C.celdaNumero],
    ["mes hoy", C.celdaCirculoHoy, C.celdaNumeroHoy],
    ["pie aviso", C.pie, C.pieAviso],
    ["pie leyenda", C.pie, C.leyendaTexto],
    ["pie sync", C.pie, C.syncTexto],
    ["pie sync error", C.pie, C.syncTextoError],
    ["error", C.errorCaja, C.errorTitulo],
    ["error aviso", C.errorCaja, C.errorAviso],
  ];
  for (const k of ORDEN_CATEGORIAS) {
    const t = CATEGORIAS_TEMA[k];
    pares.push([k + " etiqueta", t.tarjetaPanel, t.etiqueta]);
    pares.push([k + " etiqueta pulsada", pulsado(t.tarjetaPanel), t.etiqueta]);
    pares.push([k + " texto", t.tarjetaPanel, t.texto]);
    pares.push([k + " texto pulsado", pulsado(t.tarjetaPanel), t.texto]);
    pares.push([k + " texto columna", t.tarjetaColumna, t.textoColumna]);
    pares.push([k + " texto columna pulsado", pulsado(t.tarjetaColumna), t.textoColumna]);
    pares.push([k + " hora columna", t.tarjetaColumna, t.etiqueta]);
    pares.push([k + " todo el día", t.tarjetaPanelTodoDia, TEXTO_TODO_DIA.texto]);
    pares.push([k + " todo el día pulsado", pulsado(t.tarjetaPanelTodoDia), TEXTO_TODO_DIA.texto]);
    pares.push([k + " todo el día etiqueta", t.tarjetaPanelTodoDia, TEXTO_TODO_DIA.etiqueta]);
    pares.push([k + " todo el día columna", t.tarjetaColumnaTodoDia, TEXTO_TODO_DIA.textoColumna]);
    pares.push([k + " categoría en el detalle", C.detalle, t.etiqueta]);
    pares.push([k + " fila hora", t.fila, t.filaHora]);
    pares.push([k + " fila hora pulsada", pulsado(t.fila), t.filaHora]);
    pares.push([k + " fila texto", t.fila, t.filaTexto]);
    pares.push([k + " fila texto pulsado", pulsado(t.fila), t.filaTexto]);
    pares.push([k + " fila todo el día", t.filaTodoDia, TEXTO_TODO_DIA.fila]);
    pares.push([k + " fila todo el día pulsada", pulsado(t.filaTodoDia), TEXTO_TODO_DIA.fila]);
  }
  return pares;
}
