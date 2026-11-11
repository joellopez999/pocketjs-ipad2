// Análisis de iCalendar (RFC 5545) para la ruta A (dirección secreta iCal de Google Calendar).
// Puro y sin red. Solo extrae lo que el calendario del iPad necesita de cada VEVENT; ignora VALARM,
// VTODO, VJOURNAL y propiedades desconocidas. Nunca lanza por una línea rara: la salta.

/** Texto .ics → líneas lógicas (desdobla las líneas plegadas: CRLF/LF seguido de espacio o tabulador). */
export function desplegar(texto) {
  return String(texto)
    .replace(/^﻿/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\n[ \t]/g, "")
    .split("\n")
    .filter((l) => l.length > 0);
}

/** "NOMBRE;P1=v;P2=\"a:b\":valor" → { nombre, params, valor }; null si no tiene forma de propiedad. */
export function propiedad(linea) {
  let comillas = false;
  let dos = -1;
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i];
    if (c === '"') comillas = !comillas;
    else if (c === ":" && !comillas) {
      dos = i;
      break;
    }
  }
  if (dos <= 0) return null;
  const cabeza = linea.slice(0, dos);
  const valor = linea.slice(dos + 1);
  const trozos = [];
  let actual = "";
  comillas = false;
  for (const c of cabeza) {
    if (c === '"') comillas = !comillas;
    if (c === ";" && !comillas) {
      trozos.push(actual);
      actual = "";
    } else actual += c;
  }
  trozos.push(actual);
  const nombre = trozos[0].toUpperCase();
  if (!/^[A-Z0-9-]+$/.test(nombre)) return null;
  const params = {};
  for (const t of trozos.slice(1)) {
    const igual = t.indexOf("=");
    if (igual <= 0) continue;
    params[t.slice(0, igual).toUpperCase()] = t.slice(igual + 1).replace(/^"|"$/g, "");
  }
  return { nombre, params, valor };
}

/** Escapes de TEXT: \n \N \, \; \\ . */
export function desescapar(v) {
  return String(v).replace(/\\([nN,;\\])/g, (_m, c) => (c === "n" || c === "N" ? "\n" : c));
}

/**
 * Valor DATE o DATE-TIME → { fecha: true, y, m, d } | { fecha: false, y, m, d, h, mi, s, utc, tzid }.
 * null si no se puede leer.
 */
export function fechaIcal(valor, params = {}) {
  const v = String(valor).trim();
  let m = /^(\d{4})(\d{2})(\d{2})$/.exec(v);
  if (m) return { fecha: true, y: +m[1], m: +m[2], d: +m[3] };
  m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/.exec(v);
  if (!m) return null;
  const r = { fecha: false, y: +m[1], m: +m[2], d: +m[3], h: +m[4], mi: +m[5], s: +m[6], utc: m[7] === "Z", tzid: "" };
  if (!r.utc && typeof params.TZID === "string") r.tzid = params.TZID;
  if (r.m < 1 || r.m > 12 || r.d < 1 || r.d > 31 || r.h > 23 || r.mi > 59 || r.s > 60) return null;
  return r;
}

/** Lista de fechas separadas por comas (EXDATE, RDATE). Los periodos de RDATE se ignoran. */
export function listaFechas(valor, params = {}) {
  const out = [];
  for (const t of String(valor).split(",")) {
    if (t.indexOf("/") >= 0) continue;
    const f = fechaIcal(t, params);
    if (f) out.push(f);
  }
  return out;
}

/** DURATION (RFC 5545 §3.3.6) → { dias, ms } (días nominales + parte exacta); null si no se puede leer. */
export function duracion(valor) {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(String(valor).trim());
  if (!m || String(valor).trim() === "P" || /T$/.test(String(valor).trim())) return null;
  const signo = m[1] === "-" ? -1 : 1;
  const dias = (+(m[2] || 0) * 7 + +(m[3] || 0)) * signo;
  const ms = ((+(m[4] || 0) * 60 + +(m[5] || 0)) * 60 + +(m[6] || 0)) * 1000 * signo;
  return { dias, ms };
}

/**
 * Texto .ics → { eventos, zonas }.
 *  - eventos: [{ uid, resumen, lugar, descripcion, estado, inicio, fin, duracion, rrule, exdates, rdates,
 *               recurrenceId, asistentes: [{ correo, partstat }] }]
 *  - zonas: { TZID: desfaseFijoMin | null } a partir de los VTIMEZONE (null si tiene más de un desfase).
 */
export function analizarIcal(texto) {
  const eventos = [];
  const desfases = {};
  const pila = [];
  let ev = null;
  let tz = null;
  for (const linea of desplegar(texto)) {
    const p = propiedad(linea);
    if (!p) continue;
    if (p.nombre === "BEGIN") {
      const que = p.valor.trim().toUpperCase();
      pila.push(que);
      if (que === "VEVENT" && !ev) ev = { uid: "", resumen: "", lugar: "", descripcion: "", estado: "", inicio: null, fin: null, duracion: null, rrule: "", exdates: [], rdates: [], recurrenceId: null, asistentes: [] };
      if (que === "VTIMEZONE") tz = { id: "", desfases: new Set() };
      continue;
    }
    if (p.nombre === "END") {
      const que = pila.pop();
      if (que === "VEVENT" && ev) {
        if (ev.uid && ev.inicio) eventos.push(ev);
        ev = null;
      }
      if (que === "VTIMEZONE" && tz) {
        if (tz.id) desfases[tz.id] = tz.desfases.size === 1 ? [...tz.desfases][0] : null;
        tz = null;
      }
      continue;
    }
    const dentro = pila[pila.length - 1];
    if (tz && (dentro === "STANDARD" || dentro === "DAYLIGHT") && p.nombre === "TZOFFSETTO") {
      const m = /^([+-])(\d{2})(\d{2})$/.exec(p.valor.trim());
      if (m) tz.desfases.add((m[1] === "-" ? -1 : 1) * (+m[2] * 60 + +m[3]));
      continue;
    }
    if (tz && dentro === "VTIMEZONE" && p.nombre === "TZID") {
      tz.id = p.valor.trim();
      continue;
    }
    if (!ev || dentro !== "VEVENT") continue; // VALARM y demás subcomponentes: fuera
    switch (p.nombre) {
      case "UID":
        ev.uid = p.valor.trim();
        break;
      case "SUMMARY":
        ev.resumen = desescapar(p.valor);
        break;
      case "LOCATION":
        ev.lugar = desescapar(p.valor);
        break;
      case "DESCRIPTION":
        ev.descripcion = desescapar(p.valor);
        break;
      case "STATUS":
        ev.estado = p.valor.trim().toUpperCase();
        break;
      case "DTSTART":
        ev.inicio = fechaIcal(p.valor, p.params);
        break;
      case "DTEND":
        ev.fin = fechaIcal(p.valor, p.params);
        break;
      case "DURATION":
        ev.duracion = duracion(p.valor);
        break;
      case "RRULE":
        ev.rrule = p.valor.trim();
        break;
      case "EXDATE":
        ev.exdates.push(...listaFechas(p.valor, p.params));
        break;
      case "RDATE":
        ev.rdates.push(...listaFechas(p.valor, p.params));
        break;
      case "RECURRENCE-ID":
        ev.recurrenceId = fechaIcal(p.valor, p.params);
        break;
      case "ATTENDEE":
        ev.asistentes.push({ correo: p.valor.trim().replace(/^mailto:/i, "").toLowerCase(), partstat: String(p.params.PARTSTAT || "").toUpperCase() });
        break;
      default:
        break;
    }
  }
  return { eventos, zonas: desfases };
}
