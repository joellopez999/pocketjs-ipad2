// Textos en español (Ecuador). Archivo en UTF-8: tildes y eñe literales, sin escapes.
import { numeroDeClave, diaSemanaDeNumero, fechaDeNumero, semanaISO, aCivil } from "./civil.js";

export const DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
export const DIAS_CORTOS = ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"];
export const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

export const TEXTOS = {
  hoy: "Hoy",
  semana: "Semana",
  todoElDia: "Todo el día",
  sinEventos: "Sin eventos",
  // Fase 4l: panel del día actual.
  sinEventosHoy: "Sin eventos hoy",
  hoyFuera: "Toca Hoy para ver los eventos de hoy",
  aviso: "DATOS FICTICIOS — demostración, no son eventos reales",
  // Fase 5: pie cuando lo visible viene del backend de solo lectura, e indicador de sincronización.
  // Fase 5 «calendarios reales»: tres calendarios; marca discreta «Sin conexión, datos de HH:MM».
  avisoRemoto: "Calendarios reales — solo lectura",
  syncSinRed: "Sin red",
  syncSinBackend: "Sin backend",
  syncEnCurso: "Sincronizando…",
  sinConexion: "Sin conexión",
  claveRechazada: "Clave rechazada",
  errorServidor: "Error del servidor",
  sinRespuesta: "Sin respuesta",
  respuestaInvalida: "Respuesta inválida",
  datosDe: ", datos de ",
  sinDatos: ", sin datos todavía",
  sinActualizar: " sin actualizar",
  zona: "Hora de Ecuador (Guayaquil, UTC−5)",
  anio: "año",
  manana: "Mañana",
};

export function mayuscula(s) {
  return s.length ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

function dos(v) {
  return v < 10 ? "0" + v : "" + v;
}

/** "domingo, 8 de noviembre de 2026" */
export function fechaLarga(c) {
  const n = numeroDeClave(c);
  const f = fechaDeNumero(n);
  return DIAS[diaSemanaDeNumero(n) - 1] + ", " + f.dia + " de " + MESES[f.mes - 1] + " de " + f.anio;
}

/** "dom 8" */
export function cabeceraDia(c) {
  const n = numeroDeClave(c);
  return DIAS_CORTOS[diaSemanaDeNumero(n) - 1] + " " + fechaDeNumero(n).dia;
}

/** "08:05" (24 h, hora civil de Guayaquil) */
export function horaCorta(ms) {
  const c = aCivil(ms);
  return dos(c.hora) + ":" + dos(c.minuto);
}

/** "Semana 45 · 2–8 de noviembre de 2026" o con meses/años distintos. */
export function tituloSemana(claves) {
  const a = fechaDeNumero(numeroDeClave(claves[0]));
  const b = fechaDeNumero(numeroDeClave(claves[6]));
  const s = semanaISO(claves[0]).semana;
  let rango;
  if (a.anio !== b.anio) {
    rango = a.dia + " de " + MESES[a.mes - 1] + " de " + a.anio + " – " + b.dia + " de " + MESES[b.mes - 1] + " de " + b.anio;
  } else if (a.mes !== b.mes) {
    rango = a.dia + " de " + MESES[a.mes - 1] + " – " + b.dia + " de " + MESES[b.mes - 1] + " de " + b.anio;
  } else {
    rango = a.dia + "–" + b.dia + " de " + MESES[b.mes - 1] + " de " + b.anio;
  }
  return TEXTOS.semana + " " + s + " · " + rango;
}

/**
 * Rango compacto de la cabecera (Fase 4h; cabe en ~350 px a text-lg):
 * "9–15 de noviembre", "30 de noviembre – 6 de diciembre", "28 dic 2026 – 3 ene 2027".
 */
export function rangoSemana(claves) {
  const a = fechaDeNumero(numeroDeClave(claves[0]));
  const b = fechaDeNumero(numeroDeClave(claves[6]));
  if (a.anio !== b.anio) return a.dia + " " + MESES_CORTOS[a.mes - 1] + " " + a.anio + " – " + b.dia + " " + MESES_CORTOS[b.mes - 1] + " " + b.anio;
  if (a.mes !== b.mes) return a.dia + " de " + MESES[a.mes - 1] + " – " + b.dia + " de " + MESES[b.mes - 1];
  return a.dia + "–" + b.dia + " de " + MESES[b.mes - 1];
}

/** "Noviembre 2026": mes y año del jueves de la semana (el que fija la semana ISO). */
export function mesAnioSemana(claves) {
  const j = fechaDeNumero(numeroDeClave(claves[3]));
  return mayuscula(MESES[j.mes - 1]) + " " + j.anio;
}

// ---- Fase 4i: escritorio (reloj grande, vista de 3 días, detalle de evento, selector mensual) ----

/** Iniciales L–D del selector mensual (X = miércoles, como en los calendarios en español). */
export const INICIALES_DIAS = ["L", "M", "X", "J", "V", "S", "D"];

/** "lunes 9 de noviembre de 2026" (sin coma: la fecha completa bajo el reloj y en el detalle). */
export function fechaCompleta(c) {
  const n = numeroDeClave(c);
  const f = fechaDeNumero(n);
  return DIAS[diaSemanaDeNumero(n) - 1] + " " + f.dia + " de " + MESES[f.mes - 1] + " de " + f.anio;
}

/** "9 de noviembre de 2026" (línea bajo el día de la semana en el panel). */
export function diaMesAnio(c) {
  const f = fechaDeNumero(numeroDeClave(c));
  return f.dia + " de " + MESES[f.mes - 1] + " de " + f.anio;
}

/** Rango compacto de la vista de días: "9–11 de noviembre", "30 nov – 2 dic", "31 dic 2026 – 2 ene 2027". */
export function rangoDias(claves) {
  const a = fechaDeNumero(numeroDeClave(claves[0]));
  const b = fechaDeNumero(numeroDeClave(claves[claves.length - 1]));
  if (a.anio !== b.anio) return a.dia + " " + MESES_CORTOS[a.mes - 1] + " " + a.anio + " – " + b.dia + " " + MESES_CORTOS[b.mes - 1] + " " + b.anio;
  if (a.mes !== b.mes) return a.dia + " " + MESES_CORTOS[a.mes - 1] + " – " + b.dia + " " + MESES_CORTOS[b.mes - 1];
  return a.dia + "–" + b.dia + " de " + MESES[b.mes - 1];
}

/**
 * Mes y año del PRIMER día visible: "Noviembre 2026". Cabe en los 300 px de la cabecera a text-4xl
 * (máximo "Septiembre 2026"); el rango (rangoDias) ya nombra el otro mes cuando la vista lo cruza.
 */
export function mesAnioDias(claves) {
  const a = fechaDeNumero(numeroDeClave(claves[0]));
  return mayuscula(MESES[a.mes - 1]) + " " + a.anio;
}

/** "Noviembre 2026" para el selector mensual. */
export function mesAnio(anio, mes) {
  return mayuscula(MESES[mes - 1]) + " " + anio;
}

/** Duración legible: "45 min", "1 h", "1 h 30 min", "1 día", "2 días". */
export function duracionTexto(minutos) {
  if (minutos % 1440 === 0 && minutos >= 1440) {
    const d = minutos / 1440;
    return d === 1 ? "1 día" : d + " días";
  }
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  if (h === 0) return m + " min";
  return m === 0 ? h + " h" : h + " h " + m + " min";
}
