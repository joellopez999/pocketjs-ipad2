// Contrato JSON backend → iPad (Fase 5, Google Calendar UTM en SOLO LECTURA). Puro: sin red, sin PocketJS.
// Documentado en docs/CONTRATO_BACKEND_CALENDARIO.md. El iPad NUNCA habla con Google: pide
//   GET <url>?desde=YYYY-MM-DD&hasta=YYYY-MM-DD      (hasta EXCLUSIVO, días civiles de America/Guayaquil)
//   Authorization: Bearer <token iPad→backend>       (opaco y rotativo; NO es un token de Google)
// y recibe
//   { "version": 1, "zona": "America/Guayaquil", "desde": "...", "hasta": "...", "generadoMs": n,
//     "eventos": [ { id, calendarId, titulo, todoElDia, inicio+finExclusivo | inicioMs+finMs,
//                    categoria?, colorId?, ubicacion?, descripcion?, participantes?[] } ] }
// Los campos del evento son los del modelo 4i (src/core/eventos.js), así que aquí solo se sanea: glifos
// horneados, longitudes máximas, marca origen:"remoto". Un evento inválido se DESCARTA (se cuenta) en vez
// de tumbar toda la sincronización; una respuesta con otra versión, zona o forma se rechaza entera.
import { numeroDeClave, claveDeNumero } from "../core/civil.js";
import { CATEGORIAS, CAMPOS_TEXTO_OPCIONALES, validarEvento } from "../core/eventos.js";

export const VERSION_CONTRATO = 1;
export const ZONA_CONTRATO = "America/Guayaquil";

/** Ventana pedida al backend: desde 7 días antes de lo visible hasta 30 días después (encargo Fase 5). */
export const VENTANA = { antes: 7, despues: 30, maxDias: 120 };

/** Días que la app lee de UNA lista desde el primer día visible: 3 visibles + 3 siguientes (Fase 4j). */
export const DIAS_CONSULTA = 6;

/** Topes de saneado: protegen la memoria de QuickJS en el iPad 2 y el presupuesto de nodos. */
export const TOPES = { eventos: 600, titulo: 200, ubicacion: 200, descripcion: 1000, participantes: 30, participante: 80, id: 256 };

/**
 * Ventana de consulta [desde, hasta) en claves civiles: cubre los 3 días visibles y los 3 SIGUIENTES
 * (panel izquierdo, Fase 4j), la cuadrícula del mes fijo si se pasa ({ inicio, dias }) y, si cabe en
 * VENTANA.maxDias, también hoy. Si la vista está tan lejos de hoy que no cabe, hoy se queda fuera.
 */
export function ventanaConsulta(hoy, inicioVista, cuadricula) {
  let a = numeroDeClave(inicioVista);
  let b = a + DIAS_CONSULTA;
  if (cuadricula) {
    a = Math.min(a, numeroDeClave(cuadricula.inicio));
    b = Math.max(b, numeroDeClave(cuadricula.inicio) + cuadricula.dias);
  }
  const h = numeroDeClave(hoy);
  const a2 = Math.min(a, h);
  const b2 = Math.max(b, h + 1);
  if (b2 - a2 + VENTANA.antes + VENTANA.despues <= VENTANA.maxDias) {
    a = a2;
    b = b2;
  }
  return { desde: claveDeNumero(a - VENTANA.antes), hasta: claveDeNumero(b + VENTANA.despues) };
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

/** Un evento del contrato → evento del modelo (origen:"remoto"), o lanza si no es válido. */
export function normalizarEvento(x) {
  if (!x || typeof x !== "object") throw new TypeError("evento remoto inválido");
  if (typeof x.id !== "string" || !x.id || x.id.length > TOPES.id) throw new TypeError("evento remoto sin id válido");
  const titulo = typeof x.titulo === "string" ? recorta(aGlifos(x.titulo), TOPES.titulo) : "";
  const e = { id: x.id, titulo: titulo || "(Sin título)", origen: "remoto" };
  if (x.todoElDia === true) {
    e.todoElDia = true;
    e.inicio = x.inicio;
    e.finExclusivo = x.finExclusivo;
  } else if (x.todoElDia === false) {
    e.todoElDia = false;
    e.inicioMs = x.inicioMs;
    e.finMs = x.finMs;
  } else {
    throw new TypeError("todoElDia debe ser booleano: " + x.id);
  }
  if (typeof x.categoria === "string" && CATEGORIAS.indexOf(x.categoria) >= 0) e.categoria = x.categoria;
  for (const campo of CAMPOS_TEXTO_OPCIONALES) {
    if (typeof x[campo] !== "string") continue;
    const tope = campo === "descripcion" ? TOPES.descripcion : TOPES.ubicacion;
    const v = recorta(aGlifos(x[campo]), tope);
    if (v) e[campo] = v;
  }
  if (Array.isArray(x.participantes)) {
    const p = x.participantes
      .filter((s) => typeof s === "string")
      .map((s) => recorta(aGlifos(s), TOPES.participante))
      .filter((s) => s.length > 0)
      .slice(0, TOPES.participantes);
    if (p.length) e.participantes = p;
  }
  return validarEvento(e, { origen: "remoto" });
}

/**
 * Respuesta completa del backend (objeto ya parseado o texto JSON) → { desde, hasta, generadoMs,
 * eventos, descartados }. Lanza si la respuesta no cumple el contrato.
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
    generadoMs: Number.isFinite(r.generadoMs) ? r.generadoMs : NaN,
    eventos,
    descartados,
  };
}
