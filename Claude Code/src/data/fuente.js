// Fuente de eventos (Fase 5): remota (backend de solo lectura) → caché → ficticios. Pura y sin red propia:
// la red la da el HOST, si la tiene. Desde «red host Fase5», nativo/ipad2-ios9/host.c la instala como extensión
// nativa (docs/CONTRATO_BACKEND_CALENDARIO.md §5), con forma de sondeo por fotograma, como svcPoll:
//
//   globalThis.http.get(url, cabeceras) -> handle (> 0) | 0      (el host IGNORA estas cabeceras y pone las suyas)
//   globalThis.http.poll(handle)        -> null (pendiente) | { status, body }   status 0 = fallo de red
//   globalThis.http.cancel?(handle)
//   globalThis.__CALENDARIO_BACKEND     = { url, token, intervaloMin? }   (lo publica el host desde un archivo 600
//                                          fuera del bundle; `token` es el marcador "gestionado-por-el-host": el
//                                          Bearer real lo pone el host y nunca llega al guest)
// Sin `http` o sin config (otros hosts, o el iPad sin archivo de configuración), esta fuente se queda en FICTICIOS.
//
// Reglas: los eventos remotos y los ficticios nunca se mezclan. Si hay caché remota, un rango que la caché no
// cubre se muestra VACÍO (y se pide otra ventana), no con ficticios. Sin caché, ficticios.
import { claveDeNumero, numeroDeClave, claveCivilDe, fechaDeNumero } from "../core/civil.js";
import { validarLista } from "../core/eventos.js";
import { TEXTOS, horaCorta, MESES_CORTOS } from "../core/es.js";
import { cubre, normalizarRespuesta, urlConsulta } from "./contrato.js";

export const INTERVALO_MIN_DEFECTO = 15;
export const TIEMPO_ESPERA_MS = 30000;
export const REINTENTO_MS = 60000;
export const SEPARACION_MIN_MS = 10000;

/** API de red del host si existe y tiene la forma propuesta; si no, null (no se llama nunca). */
export function detectarHttp(g = globalThis) {
  const h = g.http;
  return h && typeof h === "object" && typeof h.get === "function" && typeof h.poll === "function" ? h : null;
}

/** Configuración del backend publicada por el host; null si falta o no es válida. */
export function leerConfig(g = globalThis) {
  const c = g.__CALENDARIO_BACKEND;
  if (!c || typeof c !== "object") return null;
  if (typeof c.url !== "string" || !/^https?:\/\/[^\s?#]+(\?[^\s#]*)?$/.test(c.url)) return null;
  if (typeof c.token !== "string" || c.token.length < 16 || /[\s]/.test(c.token)) return null;
  const n = c.intervaloMin;
  const intervaloMin = typeof n === "number" && Number.isFinite(n) && n >= 1 && n <= 1440 ? n : INTERVALO_MIN_DEFECTO;
  return { url: c.url, token: c.token, intervaloMin };
}

/** Caché ↔ texto (para un almacén persistente; hoy el host no monta `fs` y la caché vive en memoria). */
export function serializarCache(c) {
  return JSON.stringify({ v: 1, desde: c.desde, hasta: c.hasta, syncMs: c.syncMs, eventos: c.eventos });
}
export function deserializarCache(texto) {
  const o = JSON.parse(texto);
  if (!o || o.v !== 1 || !Array.isArray(o.eventos) || !Number.isFinite(o.syncMs)) throw new Error("caché inválida");
  numeroDeClave(o.desde);
  numeroDeClave(o.hasta);
  return { desde: o.desde, hasta: o.hasta, syncMs: o.syncMs, eventos: validarLista(o.eventos, { origen: "remoto" }), descartados: 0 };
}

/** "10:15" si fue hoy; "8 nov" si fue otro día. */
function cuando(syncMs, ms) {
  if (claveCivilDe(syncMs) === claveCivilDe(ms)) return horaCorta(syncMs);
  const f = fechaDeNumero(numeroDeClave(claveCivilDe(syncMs)));
  return f.dia + " " + MESES_CORTOS[f.mes - 1];
}

/**
 * @param {{ http?: any, config?: {url:string, token:string, intervaloMin:number} | null,
 *           ficticios: (inicio:string, n:number) => any[], almacen?: {leer(): string|null, escribir(t:string): void} | null }} o
 */
export function crearFuente(o) {
  const http = o.http || null;
  const config = o.config || null;
  const ficticios = o.ficticios;
  const almacen = o.almacen || null;
  const remota = !!(http && config);
  const intervaloMs = (config ? config.intervaloMin : INTERVALO_MIN_DEFECTO) * 60000;
  let cache = null;
  let pendiente = null;
  let ultimoIntentoMs = -Infinity;
  let fallos = 0;
  let error = "";
  let peticiones = 0;

  if (almacen) {
    try {
      const t = almacen.leer();
      if (t) cache = deserializarCache(t);
    } catch (_e) {
      cache = null; // una caché dañada se ignora: mejor ficticios que datos corruptos
    }
  }

  // Caché anterior (un nivel): si la vista salta lejos de hoy, la ventana nueva puede no incluir hoy y el
  // panel de HOY sigue leyendo de la anterior. Se elige UNA lista por consulta; nunca se mezclan.
  let anterior = null;

  /** Eventos que cubren [inicio, inicio + n días). */
  function eventos(inicio, n) {
    if (!cache) return ficticios(inicio, n);
    const fin = claveDeNumero(numeroDeClave(inicio) + n);
    if (cubre(cache, inicio, fin)) return cache.eventos;
    if (anterior && cubre(anterior, inicio, fin)) return anterior.eventos;
    return [];
  }

  function fallar(texto) {
    pendiente = null;
    fallos++;
    error = texto;
    return true;
  }

  function recibir(r, ms) {
    pendiente = null;
    const status = r && typeof r.status === "number" ? r.status : 0;
    if (status === 200) {
      let res;
      try {
        res = normalizarRespuesta(typeof r.body === "string" ? r.body : "");
      } catch (_e) {
        fallos++;
        error = "Respuesta inválida";
        return true;
      }
      anterior = cache;
      cache = { desde: res.desde, hasta: res.hasta, eventos: res.eventos, syncMs: ms, descartados: res.descartados };
      fallos = 0;
      error = "";
      if (almacen) {
        try {
          almacen.escribir(serializarCache(cache));
        } catch (_e) {
          // sin almacén escribible la caché sigue en memoria
        }
      }
      return true;
    }
    fallos++;
    error = status === 401 || status === 403 ? "Token rechazado" : status === 0 ? "Sin red" : "Error HTTP " + status;
    return true;
  }

  /**
   * Un fotograma. `ventana()` da la ventana deseada { desde, hasta } (se evalúa solo si hace falta).
   * Devuelve true si cambió algo visible (eventos o estado de sincronización).
   */
  function tick(ms, ventana) {
    if (!remota || !Number.isFinite(ms)) return false;
    if (pendiente) {
      const r = http.poll(pendiente.handle);
      if (r === null || r === undefined) {
        if (ms - pendiente.inicioMs <= TIEMPO_ESPERA_MS) return false;
        try {
          if (typeof http.cancel === "function") http.cancel(pendiente.handle);
        } catch (_e) {
          // cancelar es opcional
        }
        return fallar("Sin respuesta");
      }
      return recibir(r, ms);
    }
    if (ms < ultimoIntentoMs) ultimoIntentoMs = -Infinity; // el reloj de pared retrocedió
    const espera = Math.max(SEPARACION_MIN_MS, fallos ? Math.min(intervaloMs, REINTENTO_MS * Math.pow(2, fallos - 1)) : 0);
    if (ms - ultimoIntentoMs < espera) return false;
    const v = ventana();
    if (cache && cubre(cache, v.desde, v.hasta) && ms - cache.syncMs < intervaloMs) return false;
    ultimoIntentoMs = ms;
    peticiones++;
    let handle = 0;
    try {
      handle = http.get(urlConsulta(config.url, v), "Authorization: Bearer " + config.token + "\nAccept: application/json\n");
    } catch (_e) {
      handle = 0;
    }
    if (!(typeof handle === "number" && handle > 0)) return fallar("Sin red");
    pendiente = { handle, inicioMs: ms };
    return !cache && fallos === 0; // primer intento: pasa a «Sincronizando…»
  }

  /** Estado para el pie: { modo, texto, aviso }. modo: sin-red | sin-backend | sincronizando | al-dia | copia | error. */
  function estado(ms) {
    const aviso = cache ? TEXTOS.avisoRemoto : TEXTOS.aviso;
    if (!http) return { modo: "sin-red", texto: TEXTOS.syncSinRed, aviso };
    if (!config) return { modo: "sin-backend", texto: TEXTOS.syncSinBackend, aviso };
    if (error) return cache ? { modo: "copia", texto: error + " · copia " + cuando(cache.syncMs, ms), aviso } : { modo: "error", texto: error, aviso };
    if (!cache) return { modo: "sincronizando", texto: TEXTOS.syncEnCurso, aviso };
    return { modo: "al-dia", texto: "Sync " + cuando(cache.syncMs, ms), aviso };
  }

  return {
    remota,
    eventos,
    tick,
    estado,
    /** Solo para pruebas y diagnóstico. */
    diagnostico: () => ({ peticiones, fallos, error, pendiente: !!pendiente, cache: cache ? { desde: cache.desde, hasta: cache.hasta, n: cache.eventos.length, descartados: cache.descartados, syncMs: cache.syncMs } : null }),
  };
}
