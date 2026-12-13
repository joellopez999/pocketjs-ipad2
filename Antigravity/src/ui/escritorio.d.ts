// Tipos de src/ui/escritorio.js para el chequeo TypeScript estricto de `pocket compile`.
export type Calendario = "utm" | "despacho" | "personal";
export interface ItemDia { id: string; todoElDia: boolean; categoria: Calendario; etiqueta: string; lineas: string[]; top: number; alto: number }
export interface ColumnaDia { clave: string; diaNombre: string; fechaTexto: string; numero: string; etiqueta: string; esHoy: boolean; total: number; contenido: number; items: ItemDia[] }
export interface Renglon { key: string; tipo: "titulo" | "rotulo" | "valor" | "cuerpo" | "calendario"; texto: string; top: number; alto: number; x: number; ancho: number }
export interface EscritorioTresColumnas {
  hoy: string;
  dias: number;
  hoyNumero: string;
  hoyDetalle: string;
  diasTexto: string;
  hora: string;
  columnaHoy: ColumnaDia;
  columnaManana: ColumnaDia;
  zona: string;
}
export interface DetalleEvento {
  id: string; titulo: string; tituloLineas: string[]; categoria: Calendario; nombreCategoria: string;
  fecha: string[]; horario: string; duracion: string; ubicacion: string; descripcionLineas: string[];
  participantes: string[]; participantesLineas: string[]; calendario: string; ubicacionLineas: string[];
  renglones: Renglon[]; contenido: number; altoCuerpo: number;
}
export interface Mes { anio: number; mes: number }
export interface CeldaMes { clave: string; numero: string; delMes: boolean; esHoy: boolean; enVista: boolean; punto: "" | "varios" | Calendario }
export interface MesModelo { titulo: string; anio: number; mes: number; iniciales: string[]; semanas: { id: string; dias: CeldaMes[] }[] }
export type ModeloMes = MesModelo;
export declare const DISENO_ESCRITORIO: {
  ancho: number; alto: number; densidad: number; cabeceraAlto: number; pieAlto: number; cuerpoAlto: number;
  panelAncho: number; columnaHoyAncho: number; columnaMananaAncho: number;
  columnaCabecera: number; columnaLista: number; columnaPista: number; columnaHueco: number;
  pulgarHueco: number; mesUmbral: number; detalleCuerpoMax: number; detalleCabecera: number;
  detalleAncho: number; celdaMesAncho: number; celdaMesAlto: number;
};
export declare const CAR: { columnaHoy: number; columnaManana: number; detalleTitulo: number; detalleCuerpo: number; detalleValor: number };
export declare const LINEA: { xs: number; sm: number; base: number; lg: number; "2xl": number };
export declare function altoTarjeta(lineas: number): number;
export declare function renglonesDetalle(d: Omit<DetalleEvento, "renglones" | "contenido" | "altoCuerpo">): { renglones: Renglon[]; contenido: number };
export declare function modeloEscritorio(ms: number, eventos: readonly unknown[], dias?: number): EscritorioTresColumnas;
export declare function deslizarMes(dx: number, dy: number, umbral?: number): -1 | 0 | 1;
export declare function detalleEvento(eventos: readonly unknown[], id: string): DetalleEvento | null;
export declare function mesDe(clave: string): Mes;
export declare function moverMes(m: Mes, delta: number): Mes;
export declare function cuadriculaMes(anio: number, mes: number): { inicio: string; dias: number };
export declare function puntoDelDia(eventos: readonly unknown[], clave: string): "" | "varios" | Calendario;
export declare function modeloMes(hoy: string, m: Mes, eventos: readonly unknown[], inicioVista?: string): MesModelo;
export declare function valorMes(m: Mes): number;
