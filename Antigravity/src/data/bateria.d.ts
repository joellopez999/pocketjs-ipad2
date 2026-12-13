export interface LecturaBateria {
  porcentaje: number;
  estado: number;
}

export declare const INTERVALO_BATERIA_MS: number;
export declare function leerBateria(g?: unknown): LecturaBateria | null;
export declare function formatearBateria(lectura: LecturaBateria | null | undefined): string;
