// Hora civil America/Guayaquil (Ecuador continental), sin Intl ni métodos locales de Date.
// Motivo: el runtime JS del host PocketJS en iOS 9 no está verificado; Intl y la zona
// del sistema pueden faltar o diferir. Solo se usan Date.UTC y getUTC*.
//
// Reglas (tzdb, zona America/Guayaquil):
//   - Desde 1993-02-05: UTC-5 fijo, sin horario de verano.
//   - 1992-11-28 00:00 (-5) -> 01:00 (-4) hasta 1993-02-05 00:00 (-4) -> 1993-02-04 23:00 (-5).
// Rango soportado: años 1970-2199. Fuera de él se lanza RangeError.

export const ZONA = "America/Guayaquil";
export const MIN = 60000;
export const HORA = 3600000;
export const DIA = 86400000;

const DST_INI = Date.UTC(1992, 10, 28, 5, 0, 0); // 00:00 local -5
const DST_FIN = Date.UTC(1993, 1, 5, 4, 0, 0);   // 00:00 local -4
const MS_MIN = Date.UTC(1970, 0, 1);
const MS_MAX = Date.UTC(2200, 0, 1);

export function offsetMinutos(ms) {
  return ms >= DST_INI && ms < DST_FIN ? -240 : -300;
}

function exigirInstante(ms) {
  if (typeof ms !== "number" || !isFinite(ms)) throw new TypeError("instante inválido");
  if (ms < MS_MIN || ms >= MS_MAX) throw new RangeError("instante fuera de rango 1970-2199");
}

// 1 = lunes ... 7 = domingo (ISO 8601)
function isoDow(jsDow) {
  return jsDow === 0 ? 7 : jsDow;
}

/** Descompone un instante (ms UTC) en fecha y hora civil de Guayaquil. */
export function aCivil(ms) {
  exigirInstante(ms);
  const off = offsetMinutos(ms);
  const d = new Date(ms + off * MIN);
  return {
    anio: d.getUTCFullYear(),
    mes: d.getUTCMonth() + 1,
    dia: d.getUTCDate(),
    hora: d.getUTCHours(),
    minuto: d.getUTCMinutes(),
    segundo: d.getUTCSeconds(),
    diaSemana: isoDow(d.getUTCDay()),
    offsetMin: off,
  };
}

function exigirFecha(anio, mes, dia) {
  if (![anio, mes, dia].every((v) => Number.isInteger(v))) throw new TypeError("fecha inválida");
  if (anio < 1970 || anio > 2199) throw new RangeError("año fuera de rango 1970-2199");
  const d = new Date(Date.UTC(anio, mes - 1, dia));
  if (d.getUTCFullYear() !== anio || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) {
    throw new RangeError("fecha inexistente: " + anio + "-" + mes + "-" + dia);
  }
}

/** Número de día civil (días desde 1970-01-01). Aritmética de fechas sin zonas. */
export function numeroDia(anio, mes, dia) {
  exigirFecha(anio, mes, dia);
  return Math.floor(Date.UTC(anio, mes - 1, dia) / DIA);
}

export function fechaDeNumero(n) {
  const d = new Date(n * DIA);
  return { anio: d.getUTCFullYear(), mes: d.getUTCMonth() + 1, dia: d.getUTCDate() };
}

/** 1970-01-01 fue jueves (4). */
export function diaSemanaDeNumero(n) {
  return ((((n + 3) % 7) + 7) % 7) + 1;
}

function dos(v) {
  return v < 10 ? "0" + v : "" + v;
}

export function clave(f) {
  return f.anio + "-" + dos(f.mes) + "-" + dos(f.dia);
}

export function claveDeNumero(n) {
  return clave(fechaDeNumero(n));
}

const RE_CLAVE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function numeroDeClave(c) {
  const m = RE_CLAVE.exec(c);
  if (!m) throw new TypeError("clave de fecha inválida: " + c);
  return numeroDia(+m[1], +m[2], +m[3]);
}

/** Clave YYYY-MM-DD del día civil que contiene el instante. */
export function claveCivilDe(ms) {
  return clave(aCivil(ms));
}

/** Convierte hora civil de Guayaquil a instante UTC. En un hueco devuelve el inicio de la transición. */
export function civilAInstante(anio, mes, dia, hora = 0, minuto = 0) {
  const n = numeroDia(anio, mes, dia);
  if (!Number.isInteger(hora) || hora < 0 || hora > 23) throw new RangeError("hora inválida");
  if (!Number.isInteger(minuto) || minuto < 0 || minuto > 59) throw new RangeError("minuto inválido");
  const base = n * DIA + (hora * 60 + minuto) * MIN;
  const a = base + 300 * MIN;
  if (offsetMinutos(a) === -300) return a;
  const b = base + 240 * MIN;
  if (offsetMinutos(b) === -240) return b;
  return a; // hora civil inexistente (hueco de 1992-11-28)
}

/** Primer instante del día civil n. */
export function inicioDiaCivil(n) {
  const f = fechaDeNumero(n);
  return civilAInstante(f.anio, f.mes, f.dia, 0, 0);
}

/** Milisegundos hasta el próximo cambio de fecha civil. */
export function msHastaCambioDeDia(ms) {
  const n = numeroDeClave(claveCivilDe(ms));
  return inicioDiaCivil(n + 1) - ms;
}

/** Número de día del lunes de la semana (ISO, lunes a domingo) que contiene n. */
export function lunesDeSemana(n) {
  return n - (diaSemanaDeNumero(n) - 1);
}

/** Las 7 claves de la semana (lunes a domingo) que contiene la clave dada. */
export function semanaDe(c) {
  const lunes = lunesDeSemana(numeroDeClave(c));
  const r = [];
  for (let i = 0; i < 7; i++) r.push(claveDeNumero(lunes + i));
  return r;
}

/** Semana ISO 8601: { anio, semana }. */
export function semanaISO(c) {
  const n = numeroDeClave(c);
  const jueves = n - diaSemanaDeNumero(n) + 4;
  const anio = fechaDeNumero(jueves).anio;
  const semana = Math.floor((jueves - numeroDia(anio, 1, 1)) / 7) + 1;
  return { anio, semana };
}
