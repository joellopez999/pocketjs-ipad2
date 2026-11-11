// Tipos de src/ui/modelo.js para el chequeo TypeScript que hace `pocket compile`.
export type Categoria = "trabajo" | "clases" | "audiencias" | "personal";
export interface ItemPanel { id: string; todoElDia: boolean; categoria: Categoria; lineaAntes: boolean; enCurso: boolean; etiqueta: string; lineas: string[] }
export interface ItemColumna { id: string; todoElDia: boolean; categoria: Categoria; hora: string; lineas: string[] }
export interface DiaVista { clave: string; cabecera: string; diaCorto: string; numero: string; esHoy: boolean; items: ItemColumna[]; mas: string }
export interface Vista {
  hoy: string;
  titulo: string;
  /** Desplazamiento en semanas de la semana visible respecto de la de hoy. */
  semanas: number;
  /** "Esta semana", "Semana pasada", "Dentro de 3 semanas"… */
  relativa: string;
  /** Fase 4h: "Noviembre 2026", "9–15 de noviembre", "Semana 46 · Esta semana". */
  mesAnio: string;
  rango: string;
  semanaTexto: string;
  panel: {
    etiqueta: string; diaSemana: string; fecha: string; anio: string; hora: string;
    vacio: string; items: ItemPanel[]; mas: string;
    /** La línea «ahora» va tras el último elemento (todos los eventos con hora ya terminaron). */
    lineaAlFinal: boolean;
  };
  dias: DiaVista[];
  aviso: string;
  zona: string;
}
export interface VistaError { error: string; aviso: string }
export declare const DISENO: {
  ancho: number; alto: number; densidad: number; cabeceraAlto: number; pieAlto: number;
  panelAncho: number; columnaAncho: number; margen: number; maxItemsPanel: number; maxItemsColumna: number;
};
export declare function modeloVista(ms: number, eventos: readonly unknown[], semanas?: number, eventosSemana?: readonly unknown[]): Vista;
export declare function modeloSinHora(): VistaError;
