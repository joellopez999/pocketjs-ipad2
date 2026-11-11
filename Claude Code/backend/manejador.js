// STUB de backend (Fase 5): GET /calendario?desde=YYYY-MM-DD&hasta=YYYY-MM-DD → contrato del iPad.
// Independiente de la plataforma (Vercel, Node, Bun): recibe { method, url, headers } y devuelve
// { status, headers, body }. Todo lo sensible se INYECTA:
//   - tokenEsperado: el token iPad→backend (en producción, de una variable de entorno del proyecto; aquí,
//     en las pruebas, un valor de ejemplo). NO es un token de Google.
//   - listarEventos({ calendarId, timeMin, timeMax, timeZone }): devuelve los `items` de events.list con
//     singleEvents=true, ya paginados. La real usa OAuth calendar.readonly; NO está en este repo.
// Sin red, sin Google, sin secretos en este archivo. Ver docs/CONTRATO_BACKEND_CALENDARIO.md.
import { numeroDeClave, inicioDiaCivil } from "../src/core/civil.js";
import { VERSION_CONTRATO, ZONA_CONTRATO, VENTANA } from "../src/data/contrato.js";
import { eventoGoogleAContrato } from "./google.js";

const CABECERAS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const responder = (status, cuerpo) => ({ status, headers: CABECERAS, body: JSON.stringify(cuerpo) });

/** Comparación de tiempo constante (no corta en el primer carácter distinto). */
export function mismoToken(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  let d = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) d |= (a.charCodeAt(i % (a.length || 1)) || 0) ^ b.charCodeAt(i);
  return d === 0;
}

const RE_CLAVE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * @param {{ tokenEsperado: string, calendarId: string, listarEventos: Function,
 *           ahora?: () => number, mapa?: object }} o
 */
export function crearManejador(o) {
  const ahora = o.ahora || (() => Date.now());
  return async function manejar(req) {
    if (!o.tokenEsperado || o.tokenEsperado.length < 32) return responder(500, { error: "configuracion" });
    if (req.method !== "GET") return responder(405, { error: "metodo" });
    const h = req.headers || {};
    const auth = h.authorization || h.Authorization || "";
    const m = /^Bearer (\S+)$/.exec(auth);
    if (!m || !mismoToken(m[1], o.tokenEsperado)) return responder(401, { error: "token" });
    const q = new URL(req.url, "http://local").searchParams;
    const desde = q.get("desde") || "";
    const hasta = q.get("hasta") || "";
    let a, b;
    try {
      if (!RE_CLAVE.test(desde) || !RE_CLAVE.test(hasta)) throw new Error();
      a = numeroDeClave(desde);
      b = numeroDeClave(hasta);
    } catch (_e) {
      return responder(400, { error: "fechas" });
    }
    if (b <= a || b - a > VENTANA.maxDias) return responder(400, { error: "ventana" });
    let items;
    try {
      items = await o.listarEventos({
        calendarId: o.calendarId,
        timeMin: new Date(inicioDiaCivil(a)).toISOString(),
        timeMax: new Date(inicioDiaCivil(b)).toISOString(),
        timeZone: ZONA_CONTRATO,
      });
    } catch (_e) {
      return responder(502, { error: "google" }); // sin detalles: no filtrar mensajes de la API
    }
    const eventos = [];
    for (const it of Array.isArray(items) ? items : []) {
      const e = eventoGoogleAContrato(it, o.calendarId, o.mapa);
      if (e) eventos.push(e);
    }
    return responder(200, { version: VERSION_CONTRATO, zona: ZONA_CONTRATO, desde, hasta, generadoMs: ahora(), eventos });
  };
}
