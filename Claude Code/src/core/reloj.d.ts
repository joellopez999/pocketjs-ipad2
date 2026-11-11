export interface TickReloj {
  ms: number; clave: string; cambioDeDia: boolean; cambioDeMinuto: boolean;
  relojAtras: boolean; primerTick: boolean; msHastaCambioDeDia: number;
}
export declare function crearReloj(ahoraMs: () => number): { tick(): TickReloj };
