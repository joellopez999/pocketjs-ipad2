// Navegación de la app (corrección «toques sin efecto» → Fase 4i, 2026-11-09).
// Puro: no depende de PocketJS. Desde la Fase 4i la vista principal muestra 3 DÍAS (no la semana):
// la app guarda un desplazamiento en DÍAS respecto de HOY (reloj de pared, America/Guayaquil).
// « Anterior / Siguiente » mueven ±3 días, «Hoy» vuelve a 0 y el mes fijo del panel (Fase 4j) fija
// cualquier día de inicio. El reloj de pared sigue mandando sobre «hoy»: navegar solo cambia qué días se ven.
import { numeroDeClave, claveDeNumero, lunesDeSemana } from "../core/civil.js";

/** Días por paso de « Anterior / Siguiente » (= días visibles). */
export const PASO_DIAS = 3;

/**
 * Nombres de acción. Son también los nombres que la app reporta con reportAppAction de
 * @pocketjs/framework/host: deben cumplir /^[a-z][a-z0-9_.-]*$/ y caber en 63 bytes
 * (pocket_qjs_program.c valid_action_name, POCKETJS_ACTION_NAME_CAPACITY 64).
 */
export const ACCIONES = Object.freeze({
  anterior: "dias.anterior",
  siguiente: "dias.siguiente",
  hoy: "dias.hoy",
});

/**
 * Acciones del detalle flotante y del mes fijo. Mismo formato de nombre que ACCIONES. Fase 4j: sin
 * «calendario.abrir/cerrar» (el mes ya no es un panel flotante: siempre está a la vista).
 */
export const ACCIONES_PANEL = Object.freeze({
  eventoAbrir: "evento.abrir",
  eventoCerrar: "evento.cerrar",
  mesElegir: "calendario.elegir",
  mesAnterior: "calendario.mes_anterior",
  mesSiguiente: "calendario.mes_siguiente",
});

/** Tope de desplazamiento (±10 años): mantiene las fechas dentro del rango verificado de civil.js. */
export const LIMITE_DIAS = 3650;

/** Tope del desfase de « » en el mes fijo (Fase 4j): ±120 meses respecto del mes del primer día visible. */
export const LIMITE_MESES = 120;

const acotar = (n) => Math.max(-LIMITE_DIAS, Math.min(LIMITE_DIAS, n));

/** Nuevo desplazamiento en días tras una acción. Lanza con una acción desconocida. */
export function navegar(dias, accion) {
  const k = Number.isInteger(dias) ? dias : 0;
  let n;
  if (accion === ACCIONES.anterior) n = k - PASO_DIAS;
  else if (accion === ACCIONES.siguiente) n = k + PASO_DIAS;
  else if (accion === ACCIONES.hoy) n = 0;
  else throw new Error("acción de navegación desconocida: " + String(accion));
  return acotar(n);
}

/** Desplazamiento que hace EMPEZAR la vista en la clave `dia` (mes fijo del panel). */
export function diasHasta(hoy, dia) {
  return acotar(numeroDeClave(dia) - numeroDeClave(hoy));
}

/** Clave (AAAA-MM-DD) del primer día visible, a `dias` de `hoy`. */
export function claveInicio(hoy, dias) {
  return claveDeNumero(numeroDeClave(hoy) + dias);
}

/** Texto bajo el rango: dónde están los días visibles respecto de hoy. */
export function textoRelativo(dias) {
  if (dias === 0) return "Estos 3 días";
  if (dias === PASO_DIAS) return "Próximos 3 días";
  if (dias === -PASO_DIAS) return "3 días anteriores";
  if (dias === 1) return "Desde mañana";
  if (dias === -1) return "Desde ayer";
  return dias < 0 ? "Desde hace " + -dias + " días" : "Dentro de " + dias + " días";
}

// ---- Vista semanal (Fases 4g–4h). La app ya no la usa; se conserva para modeloVista y sus pruebas. ----

/** Clave del lunes de la semana a `semanas` de la semana de `hoy`. */
export function claveSemanaMostrada(hoy, semanas) {
  return claveDeNumero(lunesDeSemana(numeroDeClave(hoy)) + 7 * semanas);
}

/** "Esta semana", "Semana pasada", "Semana próxima", "Hace N semanas", "Dentro de N semanas". */
export function textoRelativoSemanas(semanas) {
  if (semanas === 0) return "Esta semana";
  if (semanas === -1) return "Semana pasada";
  if (semanas === 1) return "Semana próxima";
  return semanas < 0 ? "Hace " + -semanas + " semanas" : "Dentro de " + semanas + " semanas";
}
