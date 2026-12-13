// Contrato JSON backend → iPad, v2 (Fase 5 «calendarios reales»: UTM, despacho y personal, SOLO LECTURA).
// Puro: sin red, sin PocketJS. Documentado en docs/CONTRATO_BACKEND_CALENDARIO.md. El iPad NUNCA habla con
// Google: pide
//   GET <url>?desde=YYYY-MM-DD&hasta=YYYY-MM-DD      (hasta EXCLUSIVO, días civiles de America/Guayaquil)
//   Authorization: Bearer <clave del iPad>           (la pone el HOST desde su archivo de configuración)
// y recibe
//   { "version": 2, "zona": "America/Guayaquil", "desde", "hasta", "generado": RFC 3339, "fallidos": [cal],
//     "avisos": n, "eventos": [ { id, calendario, titulo, inicio, fin, todoElDia, lugar?, descripcion? } ] }
//   con hora: inicio/fin RFC 3339 con desfase; todo el día: "AAAA-MM-DD" con fin EXCLUSIVO.
// Aquí se pasa al modelo 4i (src/core/eventos.js) y se sanea: glifos horneados, longitudes máximas, marca
// origen:"remoto". Un evento inválido se DESCARTA (se cuenta) en vez de tumbar toda la sincronización; una
// respuesta con otra versión, zona o forma se rechaza entera.
import { numeroDeClave, claveDeNumero, numeroDia } from "../core/civil.js";
import { CALENDARIOS, validarEvento } from "../core/eventos.js";

export const VERSION_CONTRATO = 2;
export const ZONA_CONTRATO = "America/Guayaquil";

/** Tope de la ventana pedida al backend, en días (lo comprueban el backend y normalizarRespuesta). */
export const VENTANA = { maxDias: 120 };

/** Días que la app lee de UNA lista desde el primer día visible: 3 visibles + 3 siguientes (Fase 4j). */
export const DIAS_CONSULTA = 6;

/** Topes de saneado: protegen la memoria de QuickJS en el iPad 2 y el presupuesto de nodos. */
// La descripción llega ya recortada a 200 por el backend v2; aquí el tope es solo defensivo.
export const TOPES = { eventos: 1500, titulo: 200, ubicacion: 200, descripcion: 1000, id: 64 };

/**
 * Ventana de consulta [desde, hasta) en claves civiles (Fase 5 calendarios reales): el MES MOSTRADO ± 1 mes
 * (del día 1 del mes anterior al último día del siguiente), más los 3 días centrales y hoy. Si la unión no
 * cabe en VENTANA.maxDias se prueba, por orden: mes ± 1 + días centrales; cuadrícula del mes + días
 * centrales; solo la cuadrícula (lo que se ve en el panel manda).
 * @param {string} hoy  @param {string} inicioVista primer día central
 * @param {{ anio: number, mes: number }} mes   mes mostrado
 * @param {{ inicio: string, dias: number }} [cuadricula]  cuadrícula de 42 días del mes mostrado
 */
export function ventanaConsulta(hoy, inicioVista, mes, cuadricula) {
  const antes = mes.mes === 1 ? numeroDia(mes.anio - 1, 12, 1) : numeroDia(mes.anio, mes.mes - 1, 1);
  const despues = mes.mes >= 11 ? numeroDia(mes.anio + 1, mes.mes - 10, 1) : numeroDia(mes.anio, mes.mes + 2, 1);
  const v = numeroDeClave(inicioVista);
  const h = numeroDeClave(hoy);
  const g = cuadricula ? [numeroDeClave(cuadricula.inicio), numeroDeClave(cuadricula.inicio) + cuadricula.dias] : [antes, despues];
  const opciones = [
    [Math.min(antes, g[0], v, h), Math.max(despues, g[1], v + 3, h + 1)],
    [Math.min(antes, g[0], v), Math.max(despues, g[1], v + 3)],
    [Math.min(g[0], v), Math.max(g[1], v + 3)],
    g,
  ];
  for (const [a, b] of opciones) if (b - a <= VENTANA.maxDias) return { desde: claveDeNumero(a), hasta: claveDeNumero(b) };
  return { desde: claveDeNumero(g[0]), hasta: claveDeNumero(g[0] + Math.min(VENTANA.maxDias, g[1] - g[0])) };
}

/** ¿La ventana `cubierta` contiene por completo a [desde, hasta)? */
export function cubre(cubierta, desde, hasta) {
  return !!cubierta && numeroDeClave(cubierta.desde) <= numeroDeClave(desde) && numeroDeClave(hasta) <= numeroDeClave(cubierta.hasta);
}

/** URL de consulta (la base la da el host; aquí solo se añaden los parámetros). */
export function urlConsulta(base, v) {
  return base + (base.indexOf("?") < 0 ? "?" : "&") + "desde=" + v.desde + "&hasta=" + v.hasta;
}

// Glifos horneados en la fuente del iPad (app/calendario/fonts.json): U+0020–007E, U+00A0–00FF y – — · … −.
const EXTRA = "–—·…−";
const SUSTITUTOS = { "‘": "'", "’": "'", "‚": "'", "“": '"', "”": '"', "„": '"', "•": "·", "‐": "-", "‑": "-", "‒": "–", "―": "—", "…": "…", "€": "EUR" };

/** Lleva un texto a los glifos horneados: espacios en blanco → espacio; comillas tipográficas → rectas; emoji fuera; resto → "?". */
export function aGlifos(texto) {
  let out = "";
  for (const ch of String(texto)) {
    const c = ch.codePointAt(0);
    if (c === 9 || c === 10 || c === 13) out += " ";
    else if ((c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || EXTRA.indexOf(ch) >= 0) out += ch;
    else if (SUSTITUTOS[ch] !== undefined) out += SUSTITUTOS[ch];
    else if (c > 0xffff || (c >= 0x2600 && c <= 0x27bf) || c === 0xfe0f || c === 0x200d) continue; // emoji y modificadores
    else if (c < 0x20 || (c >= 0x7f && c < 0xa0)) continue; // controles
    else out += "?";
  }
  return out.replace(/ {2,}/g, " ").trim();
}

const recorta = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

/** RFC 3339 con desfase ("2026-11-11T09:30:00-05:00", "…Z") → instante UTC (ms); NaN si no encaja. */
export function instanteRfc3339(t) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|([+-])(\d{2}):(\d{2}))$/.exec(String(t));
  if (!m) return NaN;
  const base = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
  const desfase = m[7] === "Z" ? 0 : (m[8] === "-" ? -1 : 1) * (+m[9] * 60 + +m[10]);
  return base - desfase * 60000;
}

/** Un evento del contrato v2 → evento del modelo (origen:"remoto"), o lanza si no es válido. */
export function normalizarEvento(x) {
  if (!x || typeof x !== "object") throw new TypeError("evento remoto inválido");
  if (typeof x.id !== "string" || !x.id || x.id.length > TOPES.id) throw new TypeError("evento remoto sin id válido");
  if (CALENDARIOS.indexOf(x.calendario) < 0) throw new RangeError("calendario desconocido: " + x.id);
  const titulo = typeof x.titulo === "string" ? recorta(aGlifos(x.titulo), TOPES.titulo) : "";
  const e = { id: x.id, titulo: titulo || "(Sin título)", origen: "remoto", calendario: x.calendario };
  if (x.todoElDia === true) {
    e.todoElDia = true;
    e.inicio = x.inicio;
    e.finExclusivo = x.fin;
  } else if (x.todoElDia === false) {
    e.todoElDia = false;
    e.inicioMs = instanteRfc3339(x.inicio);
    e.finMs = instanteRfc3339(x.fin);
  } else {
    throw new TypeError("todoElDia debe ser booleano: " + x.id);
  }
  if (typeof x.lugar === "string") {
    const v = recorta(aGlifos(x.lugar), TOPES.ubicacion);
    if (v) e.ubicacion = v;
  }
  if (typeof x.descripcion === "string") {
    const v = recorta(aGlifos(x.descripcion), TOPES.descripcion);
    if (v) e.descripcion = v;
  }
  return validarEvento(e, { origen: "remoto" });
}

/**
 * Respuesta completa del backend (objeto ya parseado o texto JSON) → { desde, hasta, generadoMs,
 * fallidos, eventos, descartados }. Lanza si la respuesta no cumple el contrato.
 */
export function normalizarRespuesta(entrada) {
  const r = typeof entrada === "string" ? JSON.parse(entrada) : entrada;
  if (!r || typeof r !== "object") throw new TypeError("respuesta del backend inválida");
  if (r.version !== VERSION_CONTRATO) throw new Error("versión de contrato no soportada: " + r.version);
  if (r.zona !== ZONA_CONTRATO) throw new Error("zona inesperada: " + r.zona);
  const a = numeroDeClave(r.desde);
  const b = numeroDeClave(r.hasta);
  if (b <= a || b - a > VENTANA.maxDias) throw new RangeError("ventana inválida: " + r.desde + " – " + r.hasta);
  if (!Array.isArray(r.eventos)) throw new TypeError("eventos debe ser una lista");
  const eventos = [];
  const ids = new Set();
  let descartados = 0;
  for (const x of r.eventos) {
    if (eventos.length >= TOPES.eventos) { descartados++; continue; }
    try {
      const e = normalizarEvento(x);
      if (ids.has(e.id)) { descartados++; continue; }
      ids.add(e.id);
      eventos.push(e);
    } catch (_e) {
      descartados++;
    }
  }
  return {
    desde: r.desde,
    hasta: r.hasta,
    generadoMs: instanteRfc3339(r.generado),
    fallidos: Array.isArray(r.fallidos) ? r.fallidos.filter((c) => CALENDARIOS.indexOf(c) >= 0) : [],
    eventos,
    descartados,
  };
}
