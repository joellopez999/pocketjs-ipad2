// .ics analizado → eventos del contrato v2 (JSON compacto para el iPad) dentro de una ventana de días
// civiles de Guayaquil. Puro y sin red. Ver docs/CONTRATO_BACKEND_CALENDARIO.md.
//
// Evento v2: { id, calendario, titulo, inicio, fin, todoElDia, lugar?, descripcion? }
//   - con hora: inicio/fin RFC 3339 en −05:00; todo el día: "AAAA-MM-DD", fin EXCLUSIVO.
//   - id: 16 hex de SHA-256(calendario, UID, instancia): estable y sin revelar el UID de Google.
//   - nada de asistentes, correos ni organizador (privacidad y tamaño).
import { createHash } from "node:crypto";
import { leerRegla, expandir } from "./recurrencia.js";
import { zonaValida, desfaseMin, instanteDeLocal, pared, isoSalida, claveFecha, dePared, inicioDiaSalida, paredDeClave, ZONA_SALIDA } from "./zonas.js";

const DIA = 86400000;
export const TOPES_V2 = { titulo: 200, lugar: 200, descripcion: 200 };

const ENTIDADES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " };

/** HTML o texto con saltos → una línea de texto plano. */
export function textoPlano(html) {
  return String(html)
    .replace(/<\s*br\s*\/?>/gi, " ")
    .replace(/<\/\s*(p|div|li)\s*>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENTIDADES[m])
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Fase 5 «calendarios reales» (2026-11-11): la UTM usa su dirección iCal PÚBLICA, que solo trae libre/ocupado
 * (SUMMARY «Busy»/«Ocupado», o sin SUMMARY). Esos eventos se muestran como «Ocupado», sin lugar ni notas.
 */
export const TITULO_OCUPADO = "Ocupado";
const RE_OCUPADO = /^(busy|ocupado|occupied|besetzt|occupé|occupato)$/i;
/** Calendarios cuyo feed es solo libre/ocupado: un evento sin título también es «Ocupado». */
export const SOLO_OCUPADO = ["utm"];

export function recortar(s, n) {
  return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s;
}

export function idCorto(calendario, uid, instancia) {
  return createHash("sha256").update(calendario + "\n" + uid + "\n" + instancia).digest("hex").slice(0, 16);
}

/**
 * @param {{ eventos: any[], zonas: Record<string, number|null> }} ical   resultado de analizarIcal
 * @param {{ calendario: string, desde: string, hasta: string, correo?: string, soloOcupado?: boolean }} o
 *   soloOcupado (por defecto: calendario en SOLO_OCUPADO): un evento sin título es «Ocupado».
 * @returns {{ eventos: object[], avisos: number }}
 */
export function normalizarIcal(ical, o) {
  let avisos = 0;
  const desdeMs = inicioDiaSalida(o.desde);
  const hastaMs = inicioDiaSalida(o.hasta);
  const desdeDia = paredDeClave(o.desde) / DIA;
  const hastaDia = paredDeClave(o.hasta) / DIA;
  const correo = (o.correo || "").trim().toLowerCase();
  const soloOcupado = o.soloOcupado === undefined ? SOLO_OCUPADO.indexOf(o.calendario) >= 0 : !!o.soloOcupado;

  /** Zona de un DATE-TIME: IANA, desfase fijo (número) o UTC (0). */
  function zonaDe(f) {
    if (f.utc) return 0;
    if (!f.tzid) return ZONA_SALIDA; // hora flotante → Guayaquil
    if (zonaValida(f.tzid)) return f.tzid;
    const fijo = ical.zonas[f.tzid];
    if (typeof fijo === "number") return fijo;
    avisos++;
    return ZONA_SALIDA;
  }
  const instante = (f) => instanteDeLocal(zonaDe(f), f);
  /** Clave de instancia: instante (con hora) o número de día (todo el día). */
  const claveDe = (f) => (f.fecha ? pared(f) / DIA : instante(f));

  const rechazado = (ev) => !!correo && ev.asistentes.some((a) => a.correo === correo && a.partstat === "DECLINED");

  const salida = [];
  function emitir(ev, uid, instancia, inicio, fin) {
    // inicio/fin: { dia, finDia } (todo el día) o { ms, finMs }
    if (inicio.dia !== undefined) {
      if (!(inicio.dia < hastaDia && fin.finDia > desdeDia)) return;
    } else if (!(inicio.ms < hastaMs && fin.finMs > desdeMs)) return;
    const resumen = textoPlano(ev.resumen);
    const ocupado = RE_OCUPADO.test(resumen) || (!resumen && soloOcupado);
    const titulo = ocupado ? TITULO_OCUPADO : recortar(resumen, TOPES_V2.titulo) || "(Sin título)";
    const e = { id: idCorto(o.calendario, uid, instancia), calendario: o.calendario, titulo };
    if (inicio.dia !== undefined) {
      e.inicio = claveFecha(dePared(inicio.dia * DIA));
      e.fin = claveFecha(dePared(fin.finDia * DIA));
      e.todoElDia = true;
    } else {
      e.inicio = isoSalida(inicio.ms);
      e.fin = isoSalida(fin.finMs);
      e.todoElDia = false;
    }
    if (ocupado) {
      salida.push(e); // libre/ocupado: ni lugar ni notas
      return;
    }
    const lugar = recortar(textoPlano(ev.lugar), TOPES_V2.lugar);
    if (lugar) e.lugar = lugar;
    const desc = recortar(textoPlano(ev.descripcion), TOPES_V2.descripcion);
    if (desc) e.descripcion = desc;
    salida.push(e);
  }

  /** Duración de un VEVENT: días (todo el día) o ms (con hora). */
  function duracionDe(ev) {
    if (ev.inicio.fecha) {
      if (ev.fin && ev.fin.fecha) return { dias: Math.max(1, (pared(ev.fin) - pared(ev.inicio)) / DIA) };
      if (ev.duracion) return { dias: Math.max(1, ev.duracion.dias + Math.ceil(ev.duracion.ms / DIA)) };
      return { dias: 1 };
    }
    let ms = 0;
    if (ev.fin && !ev.fin.fecha) ms = instante(ev.fin) - instante(ev.inicio);
    else if (ev.duracion) ms = ev.duracion.dias * DIA + ev.duracion.ms;
    return { ms: Math.max(60000, ms) }; // sin duración (o negativa): 1 minuto, para que el iPad lo pinte
  }

  /** Emite un VEVENT que empieza en `clave` (día o instante) con su duración. */
  function emitirEn(ev, uid, instancia, clave, dur) {
    if (ev.inicio.fecha) emitir(ev, uid, instancia, { dia: clave }, { finDia: clave + dur.dias });
    else emitir(ev, uid, instancia, { ms: clave }, { finMs: clave + dur.ms });
  }

  const maestros = new Map();
  const excepciones = new Map();
  for (const ev of ical.eventos) {
    if (ev.recurrenceId) {
      if (!excepciones.has(ev.uid)) excepciones.set(ev.uid, []);
      excepciones.get(ev.uid).push(ev);
    } else if (!maestros.has(ev.uid)) maestros.set(ev.uid, ev);
  }

  for (const [uid, ev] of maestros) {
    const propias = excepciones.get(uid) || [];
    excepciones.delete(uid);
    if (ev.estado === "CANCELLED") continue; // serie entera cancelada (con sus excepciones)
    const dur = duracionDe(ev);
    const recurrente = !!ev.rrule || ev.rdates.length > 0;
    if (!recurrente) {
      if (!rechazado(ev)) emitirEn(ev, uid, "", claveDe(ev.inicio), dur);
      for (const x of propias) if (x.estado !== "CANCELLED" && !rechazado(x)) emitirEn(x, uid, String(claveDe(x.recurrenceId)), claveDe(x.inicio), duracionDe(x));
      continue;
    }
    // Instancias en hora de pared de la zona del evento.
    const zona = ev.inicio.fecha ? 0 : zonaDe(ev.inicio);
    const aInstante = (p) => (ev.inicio.fecha ? p : instanteDeLocal(zona, dePared(p)));
    const largo = ev.inicio.fecha ? dur.dias * DIA : dur.ms;
    const desdeP = (ev.inicio.fecha ? desdeDia * DIA : desdeMs) - 2 * DIA - largo;
    const hastaP = (ev.inicio.fecha ? hastaDia * DIA : hastaMs) + 2 * DIA;
    let inicios = [];
    const regla = ev.rrule ? leerRegla(ev.rrule) : null;
    const p0 = pared(ev.inicio);
    if (regla && regla.admitida) {
      let hastaRegla;
      if (regla.until) {
        const u = /^\d{8}(T\d{6}Z?)?$/.test(regla.until) ? fechaUntil(regla.until) : null;
        if (u && u.fecha) hastaRegla = (p) => Math.floor(p / DIA) <= pared(u) / DIA;
        else if (u && u.utc) hastaRegla = (p) => aInstante(p) <= pared(u);
        else if (u) hastaRegla = (p) => p <= pared(u);
      }
      const r = expandir({ inicioPared: p0, regla, desdePared: desdeP, hastaPared: hastaP, hastaRegla });
      if (r.truncada) avisos++;
      inicios = r.inicios;
    } else {
      if (regla) avisos++; // regla no admitida: solo la primera instancia
      if (p0 >= desdeP && p0 <= hastaP) inicios = [p0];
    }
    // Claves de instancia (día o instante) de la regla + RDATE.
    const claves = new Set(inicios.map((p) => (ev.inicio.fecha ? p / DIA : aInstante(p))));
    for (const f of ev.rdates) if (f.fecha === ev.inicio.fecha) claves.add(claveDe(f));
    // EXDATE: misma clase de valor que el inicio; una EXDATE de solo fecha en una serie con hora quita ese día local.
    const fuera = new Set();
    const diasFuera = new Set();
    for (const f of ev.exdates) {
      if (f.fecha && !ev.inicio.fecha) diasFuera.add(pared(f) / DIA);
      else fuera.add(claveDe(f));
    }
    const porClave = new Map();
    for (const x of propias) porClave.set(claveDe(x.recurrenceId), x);
    for (const c of [...claves].sort((a, b) => a - b)) {
      if (fuera.has(c)) continue;
      if (diasFuera.size && diasFuera.has(Math.floor((c + desfaseLocal(zona, c)) / DIA))) continue;
      if (porClave.has(c)) continue; // la excepción la sustituye
      if (!rechazado(ev)) emitirEn(ev, uid, String(c), c, dur);
    }
    for (const [c, x] of porClave) {
      if (x.estado === "CANCELLED" || rechazado(x)) continue;
      emitirEn(x, uid, String(c), claveDe(x.inicio), duracionDe(x));
    }
  }
  // Excepciones sin evento maestro en el feed: se muestran como eventos sueltos.
  for (const [uid, lista] of excepciones) {
    for (const x of lista) if (x.estado !== "CANCELLED" && !rechazado(x)) emitirEn(x, uid, String(claveDe(x.recurrenceId)), claveDe(x.inicio), duracionDe(x));
  }

  salida.sort((a, b) => (a.inicio < b.inicio ? -1 : a.inicio > b.inicio ? 1 : a.titulo < b.titulo ? -1 : a.titulo > b.titulo ? 1 : 0));
  return { eventos: salida, avisos };
}

function fechaUntil(v) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z?))?$/.exec(v);
  if (!m) return null;
  if (m[4] === undefined) return { fecha: true, y: +m[1], m: +m[2], d: +m[3] };
  return { fecha: false, y: +m[1], m: +m[2], d: +m[3], h: +m[4], mi: +m[5], s: +m[6], utc: m[7] === "Z" };
}

/** Desfase (ms) de la zona del evento en el instante c: para saber en qué día local cae una instancia. */
function desfaseLocal(zona, c) {
  return (typeof zona === "number" ? zona : desfaseMin(zona, c)) * 60000;
}
