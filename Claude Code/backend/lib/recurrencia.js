// Expansión de RRULE (RFC 5545 §3.3.10) para la ruta A. Pura y sin red.
// Trabaja en "milisegundos de pared" (ver zonas.js): la regla se aplica a la hora LOCAL del evento, así que
// una reunión semanal a las 9:00 de New York sigue a las 9:00 de New York cuando allí cambia el horario.
//
// Admite lo que genera la interfaz de Google Calendar: FREQ=DAILY|WEEKLY|MONTHLY|YEARLY, INTERVAL, COUNT,
// UNTIL, BYDAY (con ordinal: 2TU, -1FR), BYMONTHDAY (también negativo), BYMONTH, BYSETPOS y WKST.
// Cualquier otra parte (BYHOUR, BYMINUTE, BYSECOND, BYWEEKNO, BYYEARDAY, FREQ=HOURLY…) → regla NO admitida:
// el llamador deja solo la primera instancia y suma un aviso. Nunca lanza.

const DIA = 86400000;
const CODIGOS = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
const FRECUENCIAS = ["DAILY", "WEEKLY", "MONTHLY", "YEARLY"];
const PARTES_ADMITIDAS = ["FREQ", "INTERVAL", "COUNT", "UNTIL", "BYDAY", "BYMONTHDAY", "BYMONTH", "BYSETPOS", "WKST"];

/** Tope de periodos recorridos por regla (después del salto inicial). */
export const MAX_PERIODOS = 10000;

const diaDe = (p) => Math.floor(p / DIA);
/** 0 = domingo … 6 = sábado (el día 0 de 1970 fue jueves). */
const semanaDe = (dia) => (((dia + 4) % 7) + 7) % 7;
const diasDelMes = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const diaNum = (y, m, d) => Date.UTC(y, m - 1, d) / DIA;

const enteros = (v) =>
  String(v)
    .split(",")
    .map((x) => parseInt(x, 10))
    .filter((n) => Number.isFinite(n) && n !== 0);

/** "FREQ=WEEKLY;BYDAY=MO,WE;COUNT=10" → regla, o { admitida: false }. */
export function leerRegla(texto) {
  const r = { admitida: true, freq: "", intervalo: 1, count: 0, until: null, byday: [], bymonthday: [], bymonth: [], bysetpos: [], wkst: 1 };
  for (const parte of String(texto).split(";")) {
    if (!parte) continue;
    const igual = parte.indexOf("=");
    const k = parte.slice(0, igual).toUpperCase();
    const v = parte.slice(igual + 1);
    if (PARTES_ADMITIDAS.indexOf(k) < 0) return { admitida: false };
    if (k === "FREQ") r.freq = v.toUpperCase();
    else if (k === "INTERVAL") r.intervalo = Math.max(1, parseInt(v, 10) || 1);
    else if (k === "COUNT") r.count = Math.max(0, parseInt(v, 10) || 0);
    else if (k === "UNTIL") r.until = v;
    else if (k === "BYMONTHDAY") r.bymonthday = enteros(v).filter((n) => n >= -31 && n <= 31);
    else if (k === "BYMONTH") r.bymonth = enteros(v).filter((n) => n >= 1 && n <= 12);
    else if (k === "BYSETPOS") r.bysetpos = enteros(v);
    else if (k === "WKST") r.wkst = CODIGOS[v.toUpperCase()] ?? 1;
    else if (k === "BYDAY") {
      for (const t of v.split(",")) {
        const m = /^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/i.exec(t.trim());
        if (!m) return { admitida: false };
        r.byday.push({ n: m[1] ? parseInt(m[1], 10) : 0, dia: CODIGOS[m[2].toUpperCase()] });
      }
    }
  }
  if (FRECUENCIAS.indexOf(r.freq) < 0) return { admitida: false };
  return r;
}

/** Días (números de día) de un mes que cumplen BYMONTHDAY / BYDAY (ordinal relativo al mes). */
function diasEnMes(y, m, r, diaInicio) {
  const largo = diasDelMes(y, m);
  const primero = diaNum(y, m, 1);
  let a = null;
  if (r.bymonthday.length) {
    a = new Set();
    for (const n of r.bymonthday) {
      const d = n > 0 ? n : largo + 1 + n;
      if (d >= 1 && d <= largo) a.add(primero + d - 1);
    }
  }
  let b = null;
  if (r.byday.length) b = new Set(diasPorSemana(primero, largo, r.byday));
  let out;
  if (a && b) out = [...a].filter((x) => b.has(x));
  else if (a) out = [...a];
  else if (b) out = [...b];
  else out = diaInicio <= largo ? [primero + diaInicio - 1] : [];
  return out.sort((x, y) => x - y);
}

/** Días de [primero, primero+largo) con el día de semana pedido; con ordinal n, solo el n-ésimo (o -n desde el final). */
function diasPorSemana(primero, largo, byday) {
  const out = [];
  for (const { n, dia } of byday) {
    const todos = [];
    for (let i = 0; i < largo; i++) if (semanaDe(primero + i) === dia) todos.push(primero + i);
    if (n === 0) out.push(...todos);
    else {
      const x = n > 0 ? todos[n - 1] : todos[todos.length + n];
      if (x !== undefined) out.push(x);
    }
  }
  return out;
}

function aplicarSetpos(dias, r) {
  if (!r.bysetpos.length) return dias;
  const out = [];
  for (const n of r.bysetpos) {
    const x = n > 0 ? dias[n - 1] : dias[dias.length + n];
    if (x !== undefined && out.indexOf(x) < 0) out.push(x);
  }
  return out.sort((x, y) => x - y);
}

/** Primer día (número de día) del periodo k: para cortar cuando el periodo ya empieza después de la ventana. */
function inicioPeriodo(k, r, base) {
  if (r.freq === "DAILY") return base.d0 + k * r.intervalo;
  if (r.freq === "WEEKLY") return base.d0 - ((semanaDe(base.d0) - r.wkst + 7) % 7) + k * 7 * r.intervalo;
  if (r.freq === "MONTHLY") {
    const total = base.m0 - 1 + k * r.intervalo;
    return diaNum(base.y0 + Math.floor(total / 12), (total % 12) + 1, 1);
  }
  return diaNum(base.y0 + k * r.intervalo, 1, 1);
}

/** Días candidatos del periodo k (ya filtrados), ordenados. */
function periodo(k, r, base) {
  const { d0, y0, m0, dd0 } = base;
  if (r.freq === "DAILY") {
    const d = d0 + k * r.intervalo;
    const f = new Date(d * DIA);
    const y = f.getUTCFullYear();
    const m = f.getUTCMonth() + 1;
    const dm = f.getUTCDate();
    if (r.bymonth.length && r.bymonth.indexOf(m) < 0) return [];
    if (r.bymonthday.length) {
      const largo = diasDelMes(y, m);
      if (!r.bymonthday.some((n) => (n > 0 ? n : largo + 1 + n) === dm)) return [];
    }
    if (r.byday.length && !r.byday.some((b) => b.dia === semanaDe(d))) return [];
    return [d];
  }
  if (r.freq === "WEEKLY") {
    const inicioSemana = d0 - ((semanaDe(d0) - r.wkst + 7) % 7) + k * 7 * r.intervalo;
    const quiere = r.byday.length ? r.byday.map((b) => b.dia) : [semanaDe(d0)];
    let dias = [];
    for (let i = 0; i < 7; i++) if (quiere.indexOf(semanaDe(inicioSemana + i)) >= 0) dias.push(inicioSemana + i);
    if (r.bymonth.length) dias = dias.filter((d) => r.bymonth.indexOf(new Date(d * DIA).getUTCMonth() + 1) >= 0);
    return aplicarSetpos(dias, r);
  }
  if (r.freq === "MONTHLY") {
    const total = m0 - 1 + k * r.intervalo;
    const y = y0 + Math.floor(total / 12);
    const m = (total % 12) + 1;
    if (r.bymonth.length && r.bymonth.indexOf(m) < 0) return [];
    return aplicarSetpos(diasEnMes(y, m, r, dd0), r);
  }
  // YEARLY
  const y = y0 + k * r.intervalo;
  let dias = [];
  if (!r.bymonth.length && r.byday.length && !r.bymonthday.length) {
    const primero = diaNum(y, 1, 1);
    dias = diasPorSemana(primero, diaNum(y + 1, 1, 1) - primero, r.byday);
  } else {
    const meses = r.bymonth.length ? r.bymonth : r.bymonthday.length ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] : [m0];
    for (const m of meses) dias.push(...diasEnMes(y, m, r, dd0));
  }
  return aplicarSetpos(dias.sort((a, b) => a - b), r);
}

/**
 * Inicios (ms de pared) de las instancias de la regla que caen en [desdePared, hastaPared], ordenados.
 * La primera instancia es SIEMPRE el DTSTART (cuente o no la regla), como hace Google.
 * @param {{ inicioPared: number, regla: object, desdePared: number, hastaPared: number,
 *           hastaRegla?: (pared:number) => boolean }} o   hastaRegla: false cuando la instancia supera UNTIL
 * @returns {{ inicios: number[], truncada: boolean }}
 */
export function expandir(o) {
  const r = o.regla;
  const dentro = o.hastaRegla || (() => true);
  const inicios = [];
  const hora = o.inicioPared - diaDe(o.inicioPared) * DIA;
  const d0 = diaDe(o.inicioPared);
  const f0 = new Date(d0 * DIA);
  const base = { d0, y0: f0.getUTCFullYear(), m0: f0.getUTCMonth() + 1, dd0: f0.getUTCDate() };
  if (o.inicioPared >= o.desdePared && o.inicioPared <= o.hastaPared) inicios.push(o.inicioPared);
  let cuenta = 1;
  if (r.count && cuenta >= r.count) return { inicios, truncada: false };
  // Sin COUNT, se salta directamente cerca de la ventana (una serie diaria de 2012 no recorre 5 000 días).
  let k0 = 0;
  if (!r.count) {
    const dd = diaDe(o.desdePared) - d0;
    if (dd > 0) {
      const desde = new Date(diaDe(o.desdePared) * DIA);
      if (r.freq === "DAILY") k0 = Math.floor(dd / r.intervalo);
      else if (r.freq === "WEEKLY") k0 = Math.floor(dd / (7 * r.intervalo));
      else if (r.freq === "MONTHLY") k0 = Math.floor(((desde.getUTCFullYear() - base.y0) * 12 + desde.getUTCMonth() + 1 - base.m0) / r.intervalo);
      else k0 = Math.floor((desde.getUTCFullYear() - base.y0) / r.intervalo);
      k0 = Math.max(0, k0 - 1);
    }
  }
  for (let k = k0; k < k0 + MAX_PERIODOS; k++) {
    if (inicioPeriodo(k, r, base) * DIA > o.hastaPared) return { inicios, truncada: false };
    for (const d of periodo(k, r, base)) {
      const p = d * DIA + hora;
      if (p <= o.inicioPared) continue;
      if (!dentro(p)) return { inicios, truncada: false };
      cuenta++;
      if (r.count && cuenta > r.count) return { inicios, truncada: false };
      if (p > o.hastaPared) return { inicios, truncada: false };
      if (p >= o.desdePared) inicios.push(p);
    }
  }
  return { inicios, truncada: true };
}
