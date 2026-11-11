// Tipos de src/ui/navegacion.js para el chequeo TypeScript que hace `pocket compile`.
export type AccionNavegacion = "dias.anterior" | "dias.siguiente" | "dias.hoy";
export declare const PASO_DIAS: number;
export declare const ACCIONES: { readonly anterior: "dias.anterior"; readonly siguiente: "dias.siguiente"; readonly hoy: "dias.hoy" };
export declare const ACCIONES_PANEL: {
  readonly eventoAbrir: "evento.abrir"; readonly eventoCerrar: "evento.cerrar";
  readonly mesElegir: "calendario.elegir";
  readonly mesAnterior: "calendario.mes_anterior"; readonly mesSiguiente: "calendario.mes_siguiente";
};
export declare const LIMITE_DIAS: number;
export declare const LIMITE_MESES: number;
export declare function navegar(dias: number, accion: AccionNavegacion): number;
export declare function diasHasta(hoy: string, dia: string): number;
export declare function claveInicio(hoy: string, dias: number): string;
export declare function textoRelativo(dias: number): string;
export declare function claveSemanaMostrada(hoy: string, semanas: number): string;
export declare function textoRelativoSemanas(semanas: number): string;
