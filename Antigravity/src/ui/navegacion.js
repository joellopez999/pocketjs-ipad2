// Navegación de la app.
import { numeroDeClave, claveDeNumero, lunesDeSemana } from "../core/civil.js";

export const PASO_DIAS = 3;

export const ACCIONES = Object.freeze({
  anterior: "dias.anterior",
  siguiente: "dias.siguiente",
  hoy: "dias.hoy",
});

export const ACCIONES_PANEL = Object.freeze({
  eventoAbrir: "evento.abrir",
  eventoCerrar: "evento.cerrar",
  mesElegir: "calendario.elegir",
  mesAnterior: "calendario.mes_anterior",
  mesSiguiente: "calendario.mes_siguiente",
});

export const LIMITE_DIAS = 3650;
export const LIMITE_MESES = 120;

const acotar = (n) => Math.max(-LIMITE_DIAS, Math.min(LIMITE_DIAS, n));

export function navegar(dias, accion) {
  const k = Number.isInteger(dias) ? dias : 0;
  let n;
  if (accion === ACCIONES.anterior) n = k - PASO_DIAS;
  else if (accion === ACCIONES.siguiente) n = k + PASO_DIAS;
  else if (accion === ACCIONES.hoy) n = 0;
  else throw new Error("acción de navegación desconocida: " + String(accion));
  return acotar(n);
}

export function diasHasta(hoy, dia) {
  return acotar(numeroDeClave(dia) - numeroDeClave(hoy));
}

export function claveInicio(hoy, dias) {
  return claveDeNumero(numeroDeClave(hoy) + dias);
}

export function textoRelativo(dias) {
  if (dias === 0) return "Estos 3 días";
  if (dias === PASO_DIAS) return "Próximos 3 días";
  if (dias === -PASO_DIAS) return "3 días anteriores";
  if (dias === 1) return "Desde mañana";
  if (dias === -1) return "Desde ayer";
  return dias < 0 ? "Desde hace " + -dias + " días" : "Dentro de " + dias + " días";
}

export function claveSemanaMostrada(hoy, semanas) {
  return claveDeNumero(lunesDeSemana(numeroDeClave(hoy)) + 7 * semanas);
}

export function textoRelativoSemanas(semanas) {
  if (semanas === 0) return "Esta semana";
  if (semanas === -1) return "Semana pasada";
  if (semanas === 1) return "Semana próxima";
  return semanas < 0 ? "Hace " + -semanas + " semanas" : "Dentro de " + semanas + " semanas";
}
