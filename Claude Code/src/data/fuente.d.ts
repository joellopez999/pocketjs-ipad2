export type ModoSync = "sin-red" | "sin-backend" | "sincronizando" | "al-dia" | "copia" | "error";
export interface EstadoSync { modo: ModoSync; texto: string; aviso: string }
export interface HttpHost {
  get(url: string, cabeceras: string): number;
  poll(handle: number): null | undefined | { status: number; body: string };
  cancel?(handle: number): void;
}
export interface ConfigBackend { url: string; token: string; intervaloMin: number }
export interface Almacen { leer(): string | null; escribir(texto: string): void }
export interface Fuente {
  readonly remota: boolean;
  eventos(inicio: string, n: number): unknown[];
  tick(ms: number, ventana: () => { desde: string; hasta: string }): boolean;
  estado(ms: number): EstadoSync;
  diagnostico(): { peticiones: number; fallos: number; error: string; pendiente: boolean; cache: null | { desde: string; hasta: string; n: number; descartados: number; syncMs: number } };
}
export declare const INTERVALO_MIN_DEFECTO: number;
export declare const TIEMPO_ESPERA_MS: number;
export declare const REINTENTO_MS: number;
export declare const SEPARACION_MIN_MS: number;
export declare function detectarHttp(g?: unknown): HttpHost | null;
export declare function leerConfig(g?: unknown): ConfigBackend | null;
export declare function serializarCache(c: { desde: string; hasta: string; syncMs: number; eventos: unknown[] }): string;
export declare function deserializarCache(texto: string): { desde: string; hasta: string; syncMs: number; eventos: unknown[]; descartados: number };
export declare function crearFuente(o: { http?: HttpHost | null; config?: ConfigBackend | null; ficticios: (inicio: string, n: number) => unknown[]; almacen?: Almacen | null }): Fuente;
