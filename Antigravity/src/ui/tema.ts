// Tema sobrio y minimalista (1024x768, densidad 1) con cabecera de 80 px, 3 columnas (656 px) y barra inferior (32 px).
// Todas las clases viven aquí como literales completos para el compilador de PocketJS.

export const PALETA = Object.freeze({
  papel: "#FAFAFA",
  panel: "#FFFFFF",
  cabecera: "#F4F4F5",
  pie: "#F4F4F5",
  linea: "#E5E5E5",
  tinta: "#18181B",
  tintaSuave: "#71717A",
  tintaCabecera: "#52525B",
  terciario: "#A1A1AA",
  acento: "#2563EB",
  acentoOscuro: "#1D4ED8",
  acentoClaro: "#EFF6FF",
  error: "#DC2626",
  errorTexto: "#B91C1C",
  aviso: "#D97706",
  velo: "#3F3F46",
  blanco: "#FFFFFF",
});

export const CLASES = Object.freeze({
  raiz: "w-[1024] h-[768] flex-col bg-[#FAFAFA]",
  errorCaja: "w-full h-full flex-col items-center justify-center gap-4 bg-[#FAFAFA]",
  errorTitulo: "text-2xl font-bold text-[#B91C1C]",
  errorAviso: "text-lg text-[#71717A]",
  contenido: "w-full h-full flex-col",
  contenidoItem: "w-full flex-col gap-2",
  tarjetaTextos: "flex-1 flex-col",

  // Cabecera 80 px: izquierda fecha de hoy (número grande + día, mes año / diasTexto), centro píldoras 44 px, derecha hora en grande.
  cabecera: "w-full h-[80] flex-row items-center gap-4 px-4 border border-[#E5E5E5] bg-[#F4F4F5]",
  cabeceraBloque: "flex-1 h-full flex-row items-center gap-3",
  hoyNumero: "text-5xl font-bold text-[#18181B]",
  cabeceraTextos: "flex-1 flex-col justify-center",
  hoyDetalle: "text-xl font-bold text-[#18181B]",
  semanaTexto: "text-sm text-[#52525B]",
  pildoras: "flex-row items-center gap-2",
  pildora: "w-[104] h-[44] rounded-lg border border-[#E5E5E5] items-center justify-center bg-[#FFFFFF] active:bg-[#E4E4E7]",
  pildoraTexto: "text-sm font-bold text-[#18181B]",
  pildoraHoyFuera: "w-[104] h-[44] rounded-lg items-center justify-center bg-[#2563EB] active:bg-[#1D4ED8]",
  pildoraHoyTexto: "text-sm font-bold text-[#FFFFFF]",
  cabeceraHora: "w-[160] text-5xl font-bold text-right text-[#18181B]",

  // Cuerpo 656 px: izquierda 30% (307) + centro 40% (410) + derecha 30% (307) = 1024 px.
  cuerpo: "w-full h-[656] flex-row",
  panel: "w-[307] h-full flex-col p-2 gap-1 border border-[#E5E5E5] bg-[#FFFFFF]",
  columnaHoy: "w-[410] h-full flex-col gap-2 px-3 pt-3 pb-2 border border-[#E5E5E5] bg-[#FFFFFF]",
  columna: "w-[307] h-full flex-col gap-2 px-3 pt-3 pb-2 border border-[#E5E5E5] bg-[#FFFFFF]",
  columnaCabecera: "w-full h-[56] flex-row items-center gap-3",
  columnaTextos: "flex-1 flex-col",
  columnaDia: "text-lg font-bold text-[#18181B]",
  columnaDiaHoy: "text-lg font-bold text-[#2563EB]",
  columnaEtiqueta: "text-sm text-[#71717A]",
  circuloHoy: "w-[40] h-[40] rounded-full items-center justify-center bg-[#2563EB]",
  circuloOtro: "w-[40] h-[40] rounded-full items-center justify-center bg-[#F4F4F5]",
  numeroHoy: "text-xl font-bold text-[#FFFFFF]",
  numeroOtro: "text-xl font-bold text-[#18181B]",
  columnaLista: "w-full h-[544] overflow-hidden",
  columnaPista: "w-full h-[20] flex-row items-center",
  columnaPistaTexto: "text-sm font-bold text-[#71717A]",
  columnaVacio: "w-full flex-col pt-2",
  columnaVacioTexto: "text-base text-[#71717A]",
  pulgar: "rounded-sm bg-[#71717A]",
  detalleLista: "w-full overflow-hidden",

  // Panel flotante de detalle (blanco con borde #E5E5E5 y velo oscuro sólido).
  capa: "absolute inset-0 z-50 flex-col items-center justify-center",
  velo: "absolute inset-0 flex-col items-center justify-end pb-6 bg-[#3F3F46]",
  veloTexto: "text-base text-[#FFFFFF]",
  cerrar: "w-[44] h-[44] rounded-full border border-[#E5E5E5] items-center justify-center bg-[#F4F4F5] active:bg-[#E4E4E7]",
  cerrarTexto: "text-2xl font-bold text-[#18181B]",
  espaciador: "flex-1",

  detalle: "w-[600] flex-col gap-3 p-6 rounded-xl border border-[#E5E5E5] bg-[#FFFFFF]",
  detalleCabecera: "w-full flex-row items-center gap-2",
  detalleTitulo: "text-2xl font-bold text-[#18181B]",
  detalleBloque: "w-full flex-col",
  detalleFila: "w-full flex-row gap-3",
  detalleRotulo: "w-[104] text-sm font-bold text-[#71717A]",
  detalleValores: "flex-1 flex-col",
  detalleValor: "text-lg text-[#18181B]",
  detalleCuerpo: "text-base text-[#18181B]",
  detalleCalendario: "text-xs text-[#71717A]",

  // Dos meses apilados en la columna izquierda (307 x 656): 316 + 4 + 316 = 636 <= 640.
  mesPanel: "w-full h-[316] flex-col",
  mesCabecera: "w-full h-[26] flex-row items-center justify-center",
  mesTitulo: "text-base font-bold text-center text-[#18181B]",
  mesFila: "w-full flex-row",
  mesInicial: "w-[40] text-xs font-bold text-center text-[#71717A]",
  celda: "w-[40] h-[44] flex-col items-center justify-center gap-1 rounded-md bg-[#FFFFFF]",
  celdaVista: "w-[40] h-[44] flex-col items-center justify-center gap-1 rounded-md bg-[#EFF6FF]",
  celdaCirculoHoy: "w-[26] h-[26] rounded-full items-center justify-center bg-[#2563EB]",
  celdaNumeroHoy: "text-sm font-bold text-[#FFFFFF]",
  celdaNumero: "text-sm text-center text-[#18181B]",
  puntoVarios: "w-[6] h-[6] rounded-full bg-[#71717A]",

  // Barra inferior (32 px): izquierda sincronización / "Datos de ejemplo", derecha batería real.
  pie: "w-full h-[32] flex-row items-center justify-between px-4 border border-[#E5E5E5] bg-[#F4F4F5]",
  sync: "flex-row items-center gap-2",
  syncTexto: "text-xs text-[#52525B]",
  syncTextoError: "text-xs font-bold text-[#B91C1C]",
  pieEjemplo: "text-xs font-bold text-[#1D4ED8]",
  bateriaTexto: "text-xs font-bold text-[#18181B]",
  syncPuntoOk: "w-[8] h-[8] rounded-full bg-[#2563EB]",
  syncPuntoEnCurso: "w-[8] h-[8] rounded-full bg-[#D97706]",
  syncPuntoError: "w-[8] h-[8] rounded-full bg-[#DC2626]",
  syncPuntoApagado: "w-[8] h-[8] rounded-full bg-[#71717A]",
});

export const CATEGORIAS_TEMA = Object.freeze({
  trabajo: Object.freeze({
    nombre: "Trabajo",
    colores: { barra: "#0891B2", suave: "#ECFEFF", tinta: "#18181B", activo: "#CFFAFE", activoFuerte: "#0E7490" },
    tarjetaColumna: "flex-row gap-2 p-2 rounded-lg bg-[#ECFEFF] active:bg-[#CFFAFE]",
    tarjetaColumnaTodoDia: "flex-row gap-2 p-2 rounded-lg bg-[#0E7490] active:bg-[#155E75]",
    barra: "w-[4] rounded-sm bg-[#0891B2]",
    etiqueta: "text-sm font-bold text-[#0E7490]",
    textoColumna: "text-base text-[#18181B]",
    punto: "w-[6] h-[6] rounded-full bg-[#0891B2]",
  }),
  clases: Object.freeze({
    nombre: "Clases",
    colores: { barra: "#7C3AED", suave: "#F5F3FF", tinta: "#18181B", activo: "#EDE9FE", activoFuerte: "#6D28D9" },
    tarjetaColumna: "flex-row gap-2 p-2 rounded-lg bg-[#F5F3FF] active:bg-[#EDE9FE]",
    tarjetaColumnaTodoDia: "flex-row gap-2 p-2 rounded-lg bg-[#7C3AED] active:bg-[#6D28D9]",
    barra: "w-[4] rounded-sm bg-[#7C3AED]",
    etiqueta: "text-sm font-bold text-[#7C3AED]",
    textoColumna: "text-base text-[#18181B]",
    punto: "w-[6] h-[6] rounded-full bg-[#7C3AED]",
  }),
  audiencias: Object.freeze({
    nombre: "Audiencias",
    colores: { barra: "#BE185D", suave: "#FDF2F8", tinta: "#18181B", activo: "#FCE7F3", activoFuerte: "#9D174D" },
    tarjetaColumna: "flex-row gap-2 p-2 rounded-lg bg-[#FDF2F8] active:bg-[#FCE7F3]",
    tarjetaColumnaTodoDia: "flex-row gap-2 p-2 rounded-lg bg-[#BE185D] active:bg-[#9D174D]",
    barra: "w-[4] rounded-sm bg-[#BE185D]",
    etiqueta: "text-sm font-bold text-[#9D174D]",
    textoColumna: "text-base text-[#18181B]",
    punto: "w-[6] h-[6] rounded-full bg-[#BE185D]",
  }),
  personal: Object.freeze({
    nombre: "Personal",
    colores: { barra: "#16A34A", suave: "#F0FDF4", tinta: "#18181B", activo: "#DCFCE7", activoFuerte: "#15803D" },
    tarjetaColumna: "flex-row gap-2 p-2 rounded-lg bg-[#F0FDF4] active:bg-[#DCFCE7]",
    tarjetaColumnaTodoDia: "flex-row gap-2 p-2 rounded-lg bg-[#15803D] active:bg-[#166534]",
    barra: "w-[4] rounded-sm bg-[#16A34A]",
    etiqueta: "text-sm font-bold text-[#15803D]",
    textoColumna: "text-base text-[#18181B]",
    punto: "w-[6] h-[6] rounded-full bg-[#16A34A]",
  }),
});

export const TEXTO_TODO_DIA = Object.freeze({
  etiqueta: "text-sm font-bold text-[#FFFFFF]",
  textoColumna: "text-base font-bold text-[#FFFFFF]",
});

export const ORDEN_CATEGORIAS: readonly Categoria[] = Object.freeze(["trabajo", "clases", "audiencias", "personal"] as const);
export type Categoria = "trabajo" | "clases" | "audiencias" | "personal";
export type TemaCategoria = (typeof CATEGORIAS_TEMA)[Categoria];

export type Calendario = "utm" | "despacho" | "personal";
export const CALENDARIOS_TEMA = Object.freeze({
  utm: Object.freeze({ ...CATEGORIAS_TEMA.clases, nombre: "UTM" }),
  despacho: Object.freeze({ ...CATEGORIAS_TEMA.trabajo, nombre: "Despacho" }),
  personal: CATEGORIAS_TEMA.personal,
});
export const ORDEN_CALENDARIOS: readonly Calendario[] = Object.freeze(["utm", "despacho", "personal"] as const);

export function temaCategoria(categoria: string): TemaCategoria {
  return (CALENDARIOS_TEMA as unknown as Record<string, TemaCategoria>)[categoria] ?? (CATEGORIAS_TEMA as Record<string, TemaCategoria>)[categoria] ?? CATEGORIAS_TEMA.personal;
}

export function paresDeContraste(): [string, string, string][] {
  const C = CLASES;
  const pulsado = (clase: string) => clase.replace(/bg-\[#[0-9A-F]{6}\] active:/, "");
  const pares: [string, string, string][] = [
    ["cabecera número hoy", C.cabecera, C.hoyNumero],
    ["cabecera detalle hoy", C.cabecera, C.hoyDetalle],
    ["cabecera semana", C.cabecera, C.semanaTexto],
    ["cabecera hora", C.cabecera, C.cabeceraHora],
    ["píldora", C.pildora, C.pildoraTexto],
    ["píldora pulsada", pulsado(C.pildora), C.pildoraTexto],
    ["píldora Hoy fuera", C.pildoraHoyFuera, C.pildoraHoyTexto],
    ["píldora Hoy fuera pulsada", pulsado(C.pildoraHoyFuera), C.pildoraHoyTexto],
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
    ["mes día", C.celda, C.celdaNumero],
    ["mes día en vista", C.celdaVista, C.celdaNumero],
    ["mes hoy", C.celdaCirculoHoy, C.celdaNumeroHoy],
    ["pie ejemplo", C.pie, C.pieEjemplo],
    ["pie sync", C.pie, C.syncTexto],
    ["pie sync error", C.pie, C.syncTextoError],
    ["pie batería", C.pie, C.bateriaTexto],
    ["error", C.errorCaja, C.errorTitulo],
    ["error aviso", C.errorCaja, C.errorAviso],
  ];
  for (const k of ORDEN_CATEGORIAS) {
    const t = CATEGORIAS_TEMA[k];
    pares.push([k + " texto columna", t.tarjetaColumna, t.textoColumna]);
    pares.push([k + " texto columna pulsado", pulsado(t.tarjetaColumna), t.textoColumna]);
    pares.push([k + " hora columna", t.tarjetaColumna, t.etiqueta]);
    pares.push([k + " todo el día columna", t.tarjetaColumnaTodoDia, TEXTO_TODO_DIA.textoColumna]);
    pares.push([k + " categoría en el detalle", C.detalle, t.etiqueta]);
  }
  return pares;
}
