// Endpoint GET /api/calendario?desde=AAAA-MM-DD&hasta=AAAA-MM-DD (contrato v2, ruta A: iCal secreto).
// Independiente de la plataforma: recibe { method, url, headers } y devuelve { status, headers, body }.
// Todo lo sensible llega INYECTADO en `entorno` (en Vercel, process.env) y nunca sale:
//   CLAVE_IPAD                         clave del iPad (≥ 32 caracteres), en «Authorization: Bearer …»
//   ICAL_UTM, ICAL_DESPACHO, ICAL_PERSONAL   direcciones secretas iCal de cada calendario
//   CORREO_UTM, CORREO_DESPACHO, CORREO_PERSONAL (opcionales)   ocultar invitaciones rechazadas por ese correo
// Las URLs iCal y la clave no aparecen en respuestas, errores ni registros: solo se registran códigos.
import { createHash, timingSafeEqual } from "node:crypto";
import { analizarIcal } from "./ical.js";
import { normalizarIcal } from "./normalizar.js";
import { paredDeClave, isoSalida, ZONA_SALIDA } from "./zonas.js";

export const VERSION = 2;
export const CALENDARIOS = ["utm", "despacho", "personal"];
export const MAX_DIAS = 120;
export const MAX_EVENTOS = 1500;
export const CACHE_MS = 5 * 60000;
export const COPIA_MAX_MS = 60 * 60000;
export const MAX_ICS_BYTES = 15 * 1024 * 1024;
export const ESPERA_DESCARGA_MS = 8000;
/** El host del iPad corta las respuestas de más de 512 KiB (status 0): el backend se queda por debajo, con margen. */
export const MAX_RESPUESTA_BYTES = 480 * 1024;

/**
 * Ajusta la respuesta al presupuesto de bytes (UTF-8): primero quita las descripciones, después los lugares y,
 * si aún no cabe, los últimos eventos. Cada evento tocado suma un aviso. Devuelve el cuerpo JSON.
 */
export function ajustarTamano(respuesta, max = MAX_RESPUESTA_BYTES) {
  const medir = () => Buffer.byteLength(JSON.stringify(respuesta), "utf8");
  if (medir() <= max) return JSON.stringify(respuesta);
  for (const campo of ["descripcion", "lugar"]) {
    for (const e of respuesta.eventos) {
      if (campo in e) {
        delete e[campo];
        respuesta.avisos++;
      }
    }
    if (medir() <= max) return JSON.stringify(respuesta);
  }
  // Por la media de bytes por evento, una sola pasada larga y luego de uno en uno.
  const total = medir();
  const porEvento = Math.max(1, Math.ceil(total / Math.max(1, respuesta.eventos.length)));
  const quitar = Math.max(0, Math.floor((total - max) / porEvento) - 1);
  respuesta.avisos += quitar;
  respuesta.eventos.length -= Math.min(quitar, respuesta.eventos.length);
  while (respuesta.eventos.length && medir() > max) {
    respuesta.eventos.pop();
    respuesta.avisos++;
  }
  return JSON.stringify(respuesta);
}

const CABECERAS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const responder = (status, cuerpo) => ({ status, headers: CABECERAS, body: JSON.stringify(cuerpo) });
const RE_CLAVE = /^\d{4}-\d{2}-\d{2}$/;
const PARAMETRO_SECRETO = /clave|token|key|auth|secret|bypass/i;

/** Comparación de tiempo constante (sobre resúmenes SHA-256, así la longitud tampoco se filtra). */
export function mismaClave(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const x = createHash("sha256").update(a).digest();
  const y = createHash("sha256").update(b).digest();
  return timingSafeEqual(x, y) && a.length === b.length;
}

/** Descarga por defecto (Node 18+/Vercel): GET con tiempo máximo y tope de tamaño. Lanza con un código corto. */
export async function descargarIcs(url) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ESPERA_DESCARGA_MS);
  try {
    const r = await fetch(url, { redirect: "follow", signal: ctl.signal, headers: { accept: "text/calendar" } });
    if (!r.ok) throw new Error("http " + r.status);
    const texto = await r.text();
    if (texto.length > MAX_ICS_BYTES) throw new Error("tamaño");
    if (texto.indexOf("BEGIN:VCALENDAR") < 0) throw new Error("no-ics");
    return texto;
  } catch (e) {
    throw new Error(e && /^(http \d+|tamaño|no-ics)$/.test(e.message) ? e.message : "red");
  } finally {
    clearTimeout(t);
  }
}

/**
 * @param {{ entorno: Record<string,string|undefined>, descargar?: (url:string) => Promise<string>,
 *           ahora?: () => number, registrar?: (linea:string) => void }} o
 */
export function crearManejador(o) {
  const entorno = o.entorno || {};
  const descargar = o.descargar || descargarIcs;
  const ahora = o.ahora || (() => Date.now());
  const registrar = o.registrar || ((l) => console.warn("[calendario] " + l));
  /** calendario → { ical, ms } (último análisis bueno de ESTA instancia) */
  const cache = new Map();

  async function ical(cal, ms) {
    const c = cache.get(cal);
    if (c && ms - c.ms < CACHE_MS) return { ical: c.ical, fresco: true };
    try {
      const datos = analizarIcal(await descargar(entorno["ICAL_" + cal.toUpperCase()]));
      cache.set(cal, { ical: datos, ms });
      return { ical: datos, fresco: true };
    } catch (e) {
      registrar(cal + ": " + (e && typeof e.message === "string" && e.message.length < 20 ? e.message : "error"));
      if (c && ms - c.ms < COPIA_MAX_MS) return { ical: c.ical, fresco: false };
      return null;
    }
  }

  return async function manejar(req) {
    const clave = entorno.CLAVE_IPAD;
    const configurados = CALENDARIOS.filter((c) => typeof entorno["ICAL_" + c.toUpperCase()] === "string" && /^https:\/\//.test(entorno["ICAL_" + c.toUpperCase()]));
    if (typeof clave !== "string" || clave.length < 32 || configurados.length === 0) return responder(500, { error: "configuracion" });
    if (req.method !== "GET") return responder(405, { error: "metodo" });
    const q = new URL(req.url, "http://local").searchParams;
    for (const k of q.keys()) if (PARAMETRO_SECRETO.test(k)) return responder(401, { error: "clave" }); // nunca en la URL
    const h = req.headers || {};
    const auth = h.authorization || h.Authorization || "";
    const m = /^Bearer (\S+)$/.exec(Array.isArray(auth) ? "" : auth);
    if (!m || !mismaClave(m[1], clave)) return responder(401, { error: "clave" });
    const desde = q.get("desde") || "";
    const hasta = q.get("hasta") || "";
    let dias;
    try {
      if (!RE_CLAVE.test(desde) || !RE_CLAVE.test(hasta)) throw new Error();
      dias = (paredDeClave(hasta) - paredDeClave(desde)) / 86400000;
    } catch (_e) {
      return responder(400, { error: "fechas" });
    }
    if (dias < 1 || dias > MAX_DIAS) return responder(400, { error: "ventana" });

    const ms = ahora();
    const resultados = await Promise.all(configurados.map((c) => ical(c, ms)));
    const fallidos = [];
    let eventos = [];
    let avisos = 0;
    configurados.forEach((cal, i) => {
      const r = resultados[i];
      if (!r || !r.fresco) fallidos.push(cal);
      if (!r) return;
      const correo = entorno["CORREO_" + cal.toUpperCase()];
      const n = normalizarIcal(r.ical, { calendario: cal, desde, hasta, correo });
      eventos = eventos.concat(n.eventos);
      avisos += n.avisos;
    });
    if (resultados.every((r) => !r)) return responder(502, { error: "calendarios", fallidos });
    eventos.sort((a, b) => (a.inicio < b.inicio ? -1 : a.inicio > b.inicio ? 1 : 0));
    if (eventos.length > MAX_EVENTOS) {
      avisos += eventos.length - MAX_EVENTOS;
      eventos = eventos.slice(0, MAX_EVENTOS);
    }
    const cuerpo = ajustarTamano({ version: VERSION, zona: ZONA_SALIDA, desde, hasta, generado: isoSalida(ms), fallidos, avisos, eventos });
    return { status: 200, headers: CABECERAS, body: cuerpo };
  };
}
