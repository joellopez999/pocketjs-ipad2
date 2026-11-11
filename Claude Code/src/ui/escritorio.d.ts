// Tipos de src/ui/escritorio.js para el chequeo TypeScript que hace `pocket compile`.
/** Fase 5 «calendarios reales»: el color de cada ítem es el de su calendario. */
export type Calendario = "utm" | "despacho" | "personal";
/** Fase 4k: todos los ítems llevan su posición en el lienzo desplazable (px lógicos). */
export interface ItemDia { id: string; todoElDia: boolean; categoria: Calendario; etiqueta: string; lineas: string[]; top: number; alto: number }
/** Fila del panel del día actual (Fase 4l). */
export interface ItemHoy { id: string; todoElDia: boolean; categoria: Calendario; hora: string; linea: string; top: number; alto: number }
export interface PanelHoy { clave: string; titulo: string; vacio: string; total: number; contenido: number; items: ItemHoy[] }
export interface ColumnaDia { clave: string; diaNombre: string; numero: string; etiqueta: string; esHoy: boolean; total: number; contenido: number; items: ItemDia[] }
export interface Renglon { key: string; tipo: "titulo" | "rotulo" | "valor" | "cuerpo" | "calendario"; texto: string; top: number; alto: number; x: number; ancho: number }
export interface Escritorio {
  hoy: string;
  /** Desplazamiento en días del primer día visible respecto de hoy. */
  dias: number;
  relativa: string;
  mesAnio: string;
  rango: string;
  diasTexto: string;
  /** HH:MM del reloj de pared (cabecera, Fase 4j). */
  hora: string;
  /** Panel izquierdo (Fase 4l): el día actual según el dispositivo. */
  hoyPanel: PanelHoy;
  columnas: ColumnaDia[];
  aviso: string;
  zona: string;
}
export interface DetalleEvento {
  id: string; titulo: string; tituloLineas: string[]; categoria: Calendario; nombreCategoria: string;
  fecha: string[]; horario: string; duracion: string; ubicacion: string; descripcionLineas: string[];
  participantes: string[]; participantesLineas: string[]; calendario: string; ubicacionLineas: string[];
  /** Cuerpo desplazable (Fase 4k). */
  renglones: Renglon[]; contenido: number; altoCuerpo: number;
}
export interface Mes { anio: number; mes: number }
export interface CeldaMes { clave: string; numero: string; delMes: boolean; esHoy: boolean; enVista: boolean; punto: "" | "varios" | Calendario }
export interface ModeloMes { titulo: string; anio: number; mes: number; iniciales: string[]; semanas: { id: string; dias: CeldaMes[] }[] }
export declare const DISENO_ESCRITORIO: {
  ancho: number; alto: number; densidad: number; cabeceraAlto: number; pieAlto: number; panelAncho: number;
  columnaAncho: number; columnas: number; cuerpoAlto: number; detalleAncho: number; celdaMesAncho: number; celdaMesAlto: number;
  columnaCabecera: number; columnaLista: number; columnaPista: number; columnaHueco: number; hoyPanel: number; hoyCabecera: number; hoyLista: number;
  hoyPista: number; hoyFila: number; hoyHueco: number; pulgarHueco: number; mesUmbral: number; detalleCuerpoMax: number; detalleCabecera: number;
};
export declare const CAR: { hoy: number; hoyTodoDia: number; columna: number; detalleTitulo: number; detalleCuerpo: number; detalleValor: number };
export declare const LINEA: { xs: number; sm: number; base: number; lg: number; "2xl": number };
export declare function altoTarjeta(lineas: number): number;
export declare function renglonesDetalle(d: Omit<DetalleEvento, "renglones" | "contenido" | "altoCuerpo">): { renglones: Renglon[]; contenido: number };
export declare function modeloEscritorio(ms: number, eventos: readonly unknown[], dias?: number, eventosHoy?: readonly unknown[], hoyCubierto?: boolean): Escritorio;
export declare function deslizarMes(dx: number, dy: number, umbral?: number): -1 | 0 | 1;
export declare function panelHoy(eventos: readonly unknown[], hoy: string, cubierto?: boolean): PanelHoy;
export declare function tituloHoy(hoy: string): string;
export declare function mesMostrado(hoy: string, dias: number, desfase: number): Mes;
export declare function detalleEvento(eventos: readonly unknown[], id: string): DetalleEvento | null;
export declare function mesDe(clave: string): Mes;
export declare function moverMes(m: Mes, delta: number): Mes;
export declare function cuadriculaMes(anio: number, mes: number): { inicio: string; dias: number };
export declare function puntoDelDia(eventos: readonly unknown[], clave: string): "" | "varios" | Calendario;
export declare function modeloMes(hoy: string, m: Mes, eventos: readonly unknown[], inicioVista?: string): ModeloMes;
export declare function valorMes(m: Mes): number;
