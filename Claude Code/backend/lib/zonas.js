// Zonas horarias del backend (Fase 5 calendarios reales). Sin dependencias: usa Intl, que en el runtime
// Node de Vercel (y en Bun para las pruebas) trae los datos IANA completos.
//
// Convención: una "hora local" es { y, m, d, h, mi, s } (m 1–12). Para hacer aritmética de calendario
// sobre horas locales se usan "milisegundos de pared": Date.UTC(y, m-1, d, h, mi, s), como si la hora
// local fuera UTC. Solo `instanteDeLocal` convierte de pared a instante real.

export const ZONA_SALIDA = "America/Guayaquil";
/** America/Guayaquil: UTC−5 fijo, sin horario de verano desde 1993. */
export const DESFASE_SALIDA_MIN = -300;

const formatos = new Map();

/** ¿Es una zona IANA que Intl conoce? */
export function zonaValida(zona) {
  if (typeof zona !== "string" || !zona) return false;
  try {
    formato(zona);
    return true;
  } catch (_e) {
    return false;
  }
}

function formato(zona) {
  let f = formatos.get(zona);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: zona,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatos.set(zona, f);
  }
  return f;
}

/** Desfase de `zona` respecto a UTC, en minutos, en el instante `ms` (Guayaquil → −300). */
export function desfaseMin(zona, ms) {
  const p = {};
  for (const x of formato(zona).formatToParts(new Date(ms))) p[x.type] = x.value;
  const pared = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
  const base = Math.floor(ms / 1000) * 1000;
  return Math.round((pared - base) / 60000);
}

/** Milisegundos de pared de una hora local. */
export function pared(l) {
  return Date.UTC(l.y, l.m - 1, l.d, l.h || 0, l.mi || 0, l.s || 0);
}

/** Hora local de unos milisegundos de pared. */
export function dePared(p) {
  const f = new Date(p);
  return { y: f.getUTCFullYear(), m: f.getUTCMonth() + 1, d: f.getUTCDate(), h: f.getUTCHours(), mi: f.getUTCMinutes(), s: f.getUTCSeconds() };
}

/**
 * Hora local en una zona → instante UTC (ms).
 * `zona`: nombre IANA, o un número = desfase fijo en minutos (VTIMEZONE no IANA con un único desfase).
 * Horas que no existen (salto de primavera) avanzan con el salto; las ambiguas (otoño) toman la primera.
 */
export function instanteDeLocal(zona, l) {
  const p = pared(l);
  if (typeof zona === "number") return p - zona * 60000;
  const o1 = desfaseMin(zona, p);
  const t1 = p - o1 * 60000;
  const o2 = desfaseMin(zona, t1);
  if (o2 === o1) return t1;
  const t2 = p - o2 * 60000;
  return desfaseMin(zona, t2) === o2 ? Math.min(t1, t2) : Math.max(t1, t2);
}

const dos = (n) => (n < 10 ? "0" : "") + n;

/** Instante → "AAAA-MM-DDTHH:MM:SS-05:00" en la hora de Guayaquil. */
export function isoSalida(ms) {
  const l = dePared(ms + DESFASE_SALIDA_MIN * 60000);
  return l.y + "-" + dos(l.m) + "-" + dos(l.d) + "T" + dos(l.h) + ":" + dos(l.mi) + ":" + dos(l.s) + "-05:00";
}

/** { y, m, d } → "AAAA-MM-DD". */
export function claveFecha(l) {
  return l.y + "-" + dos(l.m) + "-" + dos(l.d);
}

/** "AAAA-MM-DD" → milisegundos de pared de su medianoche; lanza si no es una fecha real. */
export function paredDeClave(k) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(k));
  if (!m) throw new RangeError("fecha inválida: " + k);
  const p = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  if (claveFecha(dePared(p)) !== k) throw new RangeError("fecha inexistente: " + k);
  return p;
}

/** Inicio (instante) del día civil de Guayaquil "AAAA-MM-DD". */
export function inicioDiaSalida(k) {
  return paredDeClave(k) - DESFASE_SALIDA_MIN * 60000;
}
