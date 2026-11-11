export interface Ventana { desde: string; hasta: string }
export declare const VERSION_CONTRATO: number;
export declare const ZONA_CONTRATO: string;
export declare const VENTANA: { maxDias: number };
export declare const DIAS_CONSULTA: number;
export declare const TOPES: Record<string, number>;
export declare function ventanaConsulta(hoy: string, inicioVista: string, mes: { anio: number; mes: number }, cuadricula?: { inicio: string; dias: number }): Ventana;
export declare function instanteRfc3339(t: string): number;
export declare function cubre(cubierta: Ventana | null | undefined, desde: string, hasta: string): boolean;
export declare function urlConsulta(base: string, v: Ventana): string;
export declare function aGlifos(texto: string): string;
export declare function normalizarEvento(x: unknown): Record<string, unknown>;
export declare function normalizarRespuesta(entrada: unknown): { desde: string; hasta: string; generadoMs: number; fallidos: string[]; eventos: Record<string, unknown>[]; descartados: number };
