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
//   globalThis.cacheCalendario          = { leer() -> texto|null, escribir(texto) -> bool }   (Fase 5 «calendarios
//                                          reales»: caché en DISCO del host, para ver lo último sin conexión)
// Sin `http` o sin config (otros hosts, o el iPad sin archivo de configuración), esta fuente se queda en FICTICIOS
// (modo de prueba). CON configuración nunca hay ficticios: sin datos todavía, el calendario sale vacío.
//
// Reglas: los eventos remotos y los ficticios nunca se mezclan. Si hay caché remota, un rango que la caché no
// cubre se muestra VACÍO (y se pide otra ventana).
// Refresco (Fase 5 «calendarios reales»): al abrir; al volver a primer plano (el temporizador del host se pausa
// fuera de primer plano, así que un salto de reloj > SALTO_MS entre fotogramas lo delata); al cambiar de mes
// (refrescar()); y cada intervaloMin (15) con la app activa. Siempre una sola petición en vuelo y ≥ 10 s entre dos.
import { claveDeNumero, numeroDeClave, claveCivilDe, fechaDeNumero } from "../core/civil.js";
import { validarLista, CALENDARIOS } from "../core/eventos.js";
import { TEXTOS, horaCorta, MESES_CORTOS } from "../core/es.js";
import { cubre, normalizarRespuesta, urlConsulta } from "./contrato.js";

export const INTERVALO_MIN_DEFECTO = 15;
export const TIEMPO_ESPERA_MS = 30000;
export const REINTENTO_MS = 60000;
export const SEPARACION_MIN_MS = 10000;
/** Un hueco mayor entre dos fotogramas = la app volvió de segundo plano. */
export const SALTO_MS = 5000;
const NOMBRE_CALENDARIO = { utm: "UTM", despacho: "Despacho", personal: "Personal" };

/** Caché en disco del host (globalThis.cacheCalendario) si existe y tiene la forma { leer, escribir }; si no, null. */
export function detectarAlmacen(g = globalThis) {
  const a = g.cacheCalendario;
  return a && typeof a === "object" && typeof a.leer === "function" && typeof a.escribir === "function" ? a : null;
}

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

/** Caché ↔ texto (para la caché en disco del host, Fase 5 «calendarios reales»). */
export function serializarCache(c) {
  return JSON.stringify({ v: 2, desde: c.desde, hasta: c.hasta, syncMs: c.syncMs, fallidos: c.fallidos || [], eventos: c.eventos });
}
export function deserializarCache(texto) {
  const o = JSON.parse(texto);
  if (!o || o.v !== 2 || !Array.isArray(o.eventos) || !Number.isFinite(o.syncMs)) throw new Error("caché inválida");
  numeroDeClave(o.desde);
  numeroDeClave(o.hasta);
  const fallidos = Array.isArray(o.fallidos) ? o.fallidos.filter((c) => CALENDARIOS.indexOf(c) >= 0) : [];
  return { desde: o.desde, hasta: o.hasta, syncMs: o.syncMs, fallidos, eventos: validarLista(o.eventos, { origen: "remoto" }), descartados: 0 };
}

/** "10:15" si fue hoy; "8 nov" si fue otro día. */
function cuando(syncMs, ms) {
  if (claveCivilDe(syncMs) === claveCivilDe(ms)) return horaCorta(syncMs);
  const f = fechaDeNumero(numeroDeClave(claveCivilDe(syncMs)));
  return f.dia + " " + MESES_CORTOS[f.mes - 1];
}

/**
 * @param {{ http?: any, config?: {url:string, token:string, intervaloMin:number} | null,
 *           ficticios: (inicio:string, n:number) => any[], almacen?: {leer(): string|null, escribir(t:string): void} | null,
 *           saltoMs?: number }} o
 */
export function crearFuente(o) {
  const http = o.http || null;
  const config = o.config || null;
  const ficticios = o.ficticios;
  const almacen = o.almacen || null;
  const saltoMs = o.saltoMs === undefined ? SALTO_MS : o.saltoMs;
  const remota = !!(http && config);
  const intervaloMs = (config ? config.intervaloMin : INTERVALO_MIN_DEFECTO) * 60000;
  let cache = null;
  let pendiente = null;
  let ultimoIntentoMs = -Infinity;
  let ultimoTickMs = NaN;
  let forzar = true; // al abrir se pide siempre, aunque la caché en disco esté al día
  let fallos = 0;
  let error = "";
  let peticiones = 0;
  let reanudaciones = 0;

  if (almacen && remota) {
    try {
      const t = almacen.leer();
      if (t) cache = deserializarCache(t);
    } catch (_e) {
      cache = null; // una caché dañada se ignora
    }
  }

  // Caché anterior (un nivel): si la vista salta lejos de hoy, la ventana nueva puede no incluir hoy y el
  // panel de HOY sigue leyendo de la anterior. Se elige UNA lista por consulta; nunca se mezclan.
  let anterior = null;

  /** Eventos que cubren [inicio, inicio + n días). */
  function eventos(inicio, n) {
    if (!cache) return remota ? [] : ficticios(inicio, n); // con configuración, nunca ficticios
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
        return fallar(TEXTOS.respuestaInvalida);
      }
      anterior = cache;
      cache = { desde: res.desde, hasta: res.hasta, eventos: res.eventos, syncMs: ms, fallidos: res.fallidos, descartados: res.descartados };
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
    return fallar(status === 401 || status === 403 ? TEXTOS.claveRechazada : status === 0 ? TEXTOS.sinConexion : TEXTOS.errorServidor);
  }

  /** Pide datos en el próximo fotograma aunque la caché esté al día (cambio de mes). Respeta los 10 s. */
  function refrescar() {
    forzar = true;
  }

  /**
   * Un fotograma. `ventana()` da la ventana deseada { desde, hasta } (se evalúa solo si hace falta).
   * Devuelve true si cambió algo visible (eventos o estado de sincronización).
   */
  function tick(ms, ventana) {
    if (!remota || !Number.isFinite(ms)) return false;
    // Vuelta a primer plano: el host canceló lo que estaba en vuelo; se descarta sin contarlo como fallo.
    const salto = Number.isFinite(ultimoTickMs) && ms - ultimoTickMs > saltoMs;
    ultimoTickMs = ms;
    if (salto) {
      reanudaciones++;
      forzar = true;
      if (pendiente) {
        try {
          if (typeof http.cancel === "function") http.cancel(pendiente.handle);
        } catch (_e) {
          // cancelar es opcional
        }
        pendiente = null;
      }
    }
    if (pendiente) {
      const r = http.poll(pendiente.handle);
      if (r === null || r === undefined) {
        if (ms - pendiente.inicioMs <= TIEMPO_ESPERA_MS) return false;
        try {
          if (typeof http.cancel === "function") http.cancel(pendiente.handle);
        } catch (_e) {
          // cancelar es opcional
        }
        return fallar(TEXTOS.sinRespuesta);
      }
      return recibir(r, ms);
    }
    if (ms < ultimoIntentoMs) ultimoIntentoMs = -Infinity; // el reloj de pared retrocedió
    const espera = forzar ? SEPARACION_MIN_MS : Math.max(SEPARACION_MIN_MS, fallos ? Math.min(intervaloMs, REINTENTO_MS * Math.pow(2, fallos - 1)) : 0);
    if (ms - ultimoIntentoMs < espera) return false;
    const v = ventana();
    if (!forzar && cache && cubre(cache, v.desde, v.hasta) && ms - cache.syncMs < intervaloMs) return false;
    forzar = false;
    ultimoIntentoMs = ms;
    peticiones++;
    let handle = 0;
    try {
      // El host IGNORA estas cabeceras: pone Accept, la clave (Bearer) y el bypass de Vercel él mismo.
      handle = http.get(urlConsulta(config.url, v), "Accept: application/json\n");
    } catch (_e) {
      handle = 0;
    }
    if (!(typeof handle === "number" && handle > 0)) return fallar(TEXTOS.sinConexion);
    pendiente = { handle, inicioMs: ms };
    return !cache && fallos === 0; // primer intento: pasa a «Sincronizando…»
  }

  /** Estado para el pie: { modo, texto, aviso, esEjemplo }. modo: sin-red | sin-backend | sincronizando | al-dia | copia | error. */
  function estado(ms) {
    const aviso = remota ? TEXTOS.avisoRemoto : TEXTOS.aviso;
    const esEjemplo = !remota && !cache;
    if (!http) return { modo: "sin-red", texto: TEXTOS.syncSinRed, aviso, esEjemplo };
    if (!config) return { modo: "sin-backend", texto: TEXTOS.syncSinBackend, aviso, esEjemplo };
    if (error) return cache ? { modo: "copia", texto: error + TEXTOS.datosDe + cuando(cache.syncMs, ms), aviso, esEjemplo } : { modo: "error", texto: error + TEXTOS.sinDatos, aviso, esEjemplo };
    if (!cache) return { modo: "sincronizando", texto: TEXTOS.syncEnCurso, aviso, esEjemplo };
    const caidos = (cache.fallidos || []).map((c) => NOMBRE_CALENDARIO[c]).join(", ");
    return { modo: "al-dia", texto: "Sync " + cuando(cache.syncMs, ms) + (caidos ? " · " + caidos + TEXTOS.sinActualizar : ""), aviso, esEjemplo };
  }

  return {
    remota,
    eventos,
    tick,
    estado,
    refrescar,
    /** Solo para pruebas y diagnóstico. */
    diagnostico: () => ({
      peticiones,
      fallos,
      error,
      reanudaciones,
      pendiente: !!pendiente,
      cache: cache ? { desde: cache.desde, hasta: cache.hasta, n: cache.eventos.length, descartados: cache.descartados, syncMs: cache.syncMs, fallidos: cache.fallidos || [] } : null,
    }),
  };
}
