// Tipos de src/ui/desplazamiento.js para el chequeo TypeScript que hace `pocket compile`.
export interface ItemDesplazable { top: number; alto: number }
export declare const OVERSCAN: number;
export declare const PULGAR_MINIMO: number;
export declare function apilar(altos: readonly number[], hueco: number): { tops: number[]; contenido: number };
export declare function maximo(contenido: number, alto: number): number;
export declare function ventanaVisible<T extends ItemDesplazable>(items: readonly T[], offset: number, alto: number, overscan?: number): T[];
export declare function masAbajo(items: readonly ItemDesplazable[], offset: number, alto: number): number;
export declare function pulgar(offset: number, alto: number, contenido: number, minimo?: number): { alto: number; y: number } | null;
