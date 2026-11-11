// Fase 5 (2026-11-09) y Fase 5 «calendarios reales» (2026-11-11): contrato v2 backend → iPad y fuente de la app.
// Sin red, sin Google, sin secretos: fixtures FICTICIAS (tests/fixtures), host `http` simulado y el bundle
// compilado en el arnés. El backend (ruta A, iCal) tiene sus propias pruebas: «backend calendarios»,
// «ical recurrentes» e «ical zonas y todo el dia».
import { test, expect, describe } from "bun:test";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { ventanaConsulta, cubre, urlConsulta, aGlifos, normalizarEvento, normalizarRespuesta, instanteRfc3339, VENTANA, TOPES, VERSION_CONTRATO } from "../src/data/contrato.js";
import { crearFuente, detectarHttp, detectarAlmacen, leerConfig, serializarCache, deserializarCache, TIEMPO_ESPERA_MS, REINTENTO_MS, SEPARACION_MIN_MS, SALTO_MS } from "../src/data/fuente.js";
import type { HttpHost } from "../src/data/fuente.js";
import { eventoGoogleAContrato, textoPlano } from "../backend/google.js";
import { validarLista, calendarioDe } from "../src/core/eventos.js";
import { ficticiosParaRango } from "../src/data/ficticios.js";
import { TEXTOS } from "../src/core/es.js";
import { modeloEscritorio, detalleEvento } from "../src/ui/escritorio.js";

const RAIZ = resolve(import.meta.dir, "..");
const r = (p: string) => resolve(RAIZ, p);
const GOOGLE = JSON.parse(readFileSync(r("tests/fixtures/google-events-ficticio.json"), "utf8"));
const RESPUESTA_TXT = readFileSync(r("tests/fixtures/respuesta-backend-v2.json"), "utf8");
const RESPUESTA = JSON.parse(RESPUESTA_TXT);
const LUNES_9 = Date.UTC(2026, 10, 9, 15, 0); // lunes 9 de noviembre de 2026, 10:00 en Guayaquil
const MIN = 60000;
const MARCADOR = "gestionado-por-el-host"; // lo que publica el host en lugar de la clave real
const NOV = { anio: 2026, mes: 11 };

describe("contrato v2 backend → iPad (src/data/contrato.js)", () => {
  test("ventana: mes mostrado ± 1 mes (más días centrales y hoy si caben en 120 días; si no, prima el mes)", () => {
    expect(VERSION_CONTRATO).toBe(2);
    expect(VENTANA.maxDias).toBe(120);
    // Noviembre 2026: del 1 de octubre al 1 de enero (exclusivo) = 92 días; la cuadrícula (26 oct – 6 dic) cabe dentro.
    expect(ventanaConsulta("2026-11-09", "2026-11-09", NOV, { inicio: "2026-10-26", dias: 42 })).toEqual({ desde: "2026-10-01", hasta: "2027-01-01" });
    // Cruces de año: diciembre → nov–ene; enero → dic–feb.
    expect(ventanaConsulta("2026-12-20", "2026-12-20", { anio: 2026, mes: 12 })).toEqual({ desde: "2026-11-01", hasta: "2027-02-01" });
    expect(ventanaConsulta("2027-01-05", "2027-01-05", { anio: 2027, mes: 1 })).toEqual({ desde: "2026-12-01", hasta: "2027-03-01" });
    // Mes mostrado lejos de hoy (deslizado 3 meses): hoy no cabe → mes ± 1 + días centrales.
    const feb = ventanaConsulta("2026-11-09", "2026-11-09", { anio: 2027, mes: 2 }, { inicio: "2027-01-25", dias: 42 });
    expect(feb).toEqual({ desde: "2026-11-09", hasta: "2027-03-08" }); // mes ± 1 no cabe con los días centrales: cuadrícula + días centrales
    // Muy lejos: solo la cuadrícula + días centrales, o solo la cuadrícula.
    const jun = ventanaConsulta("2026-11-09", "2026-11-09", { anio: 2027, mes: 6 }, { inicio: "2027-05-31", dias: 42 });
    expect(jun).toEqual({ desde: "2027-05-31", hasta: "2027-07-12" });
    expect(cubre(jun, "2026-11-09", "2026-11-10")).toBe(false);
    expect(cubre({ desde: "2026-11-02", hasta: "2026-12-12" }, "2026-11-09", "2026-11-12")).toBe(true);
    expect(cubre(null, "2026-11-09", "2026-11-10")).toBe(false);
    expect(urlConsulta("https://ejemplo.invalid/api/calendario", { desde: "2026-10-01", hasta: "2027-01-01" })).toBe("https://ejemplo.invalid/api/calendario?desde=2026-10-01&hasta=2027-01-01");
  });

  test("glifos: solo los horneados en la fuente del iPad (U+0020–00FF y –—·…−)", () => {
    expect(aGlifos("Consejo “ordinario” 🎓")).toBe('Consejo "ordinario"');
    expect(aGlifos("Tutoría Łukasz")).toBe("Tutoría ?ukasz");
    expect(aGlifos("Año – mañana — ñandú ½ € ✅")).toBe("Año – mañana — ñandú ½ EUR");
  });

  test("RFC 3339 con desfase → instante; formatos ajenos → NaN", () => {
    expect(instanteRfc3339("2026-11-09T10:00:00-05:00")).toBe(LUNES_9);
    expect(instanteRfc3339("2026-11-09T15:00:00Z")).toBe(LUNES_9);
    expect(instanteRfc3339("2026-11-09T16:00+01:00")).toBe(LUNES_9);
    for (const x of ["2026-11-09", "2026-11-09T10:00:00", "ayer", "", 1794236400000]) expect(instanteRfc3339(x as string)).toBeNaN();
  });

  test("la fixture v2 se normaliza al modelo con origen:remoto, su CALENDARIO y sin ficticio:true", () => {
    const res = normalizarRespuesta(RESPUESTA_TXT);
    expect([res.desde, res.hasta, res.descartados, res.fallidos]).toEqual(["2026-11-02", "2026-12-12", 0, []]);
    expect(res.eventos.map((e) => [e.id, e.calendario])).toEqual([["fx001", "utm"], ["fx002", "despacho"], ["fx004", "despacho"], ["fx005", "personal"], ["fx006", "utm"]]);
    for (const e of res.eventos) {
      expect(e.origen).toBe("remoto");
      expect(e.ficticio).toBeUndefined();
      expect(e.participantes).toBeUndefined(); // v2: sin participantes
    }
    expect(res.eventos[0]).toMatchObject({ todoElDia: false, inicioMs: Date.UTC(2026, 10, 9, 13), finMs: Date.UTC(2026, 10, 9, 15), ubicacion: "Aula 204, campus imaginario" });
    expect(res.eventos[1]!.titulo).toBe('Consejo de Facultad "ordinario"');
    expect(validarLista(res.eventos, { origen: "remoto" })).toBe(res.eventos);
    expect(() => validarLista(res.eventos)).toThrow(/ficticio:true/);
    expect(() => validarLista(ficticiosParaRango("2026-11-09", 1), { origen: "remoto" })).toThrow(/origen:remoto/);
  });

  test("respuestas fuera de contrato se rechazan enteras; eventos inválidos o duplicados se descartan y se cuentan", () => {
    const base = { version: 2, zona: "America/Guayaquil", desde: "2026-11-02", hasta: "2026-12-12", generado: "2026-11-09T10:00:00-05:00", fallidos: ["utm", "otro"], avisos: 0, eventos: [] as unknown[] };
    expect(() => normalizarRespuesta({ ...base, version: 1 })).toThrow(/versión/);
    expect(() => normalizarRespuesta({ ...base, zona: "UTC" })).toThrow(/zona/);
    expect(() => normalizarRespuesta({ ...base, hasta: "2027-06-01" })).toThrow(/ventana/);
    expect(() => normalizarRespuesta({ ...base, eventos: null })).toThrow(/lista/);
    expect(() => normalizarRespuesta("{no es json")).toThrow();
    expect(normalizarRespuesta(base).fallidos).toEqual(["utm"]); // calendarios desconocidos fuera
    expect(normalizarRespuesta(base).generadoMs).toBe(LUNES_9);
    const ok = { id: "a", calendario: "utm", titulo: "A", todoElDia: false, inicio: "2026-11-09T10:00:00-05:00", fin: "2026-11-09T10:30:00-05:00" };
    const res = normalizarRespuesta({ ...base, eventos: [ok, { ...ok }, { ...ok, id: "b", fin: ok.inicio }, { ...ok, id: "c", todoElDia: "no" }, { ...ok, id: "d", calendario: "otro" }, { ...ok, id: "e", inicio: "mañana" }, { ...ok, id: "f", ficticio: true, calendario: "personal" }] });
    expect(res.eventos.map((e) => e.id)).toEqual(["a", "f"]);
    expect(res.descartados).toBe(5);
    expect(res.eventos[1]!.ficticio).toBeUndefined(); // ficticio:true del backend se ignora
    const largo = normalizarEvento({ ...ok, titulo: "x".repeat(500), descripcion: "y".repeat(5000), lugar: "z".repeat(500) });
    expect((largo.titulo as string).length).toBe(TOPES.titulo);
    expect((largo.descripcion as string).length).toBe(TOPES.descripcion);
    expect((largo.ubicacion as string).length).toBe(TOPES.ubicacion);
    expect(normalizarEvento({ ...ok, titulo: "   " }).titulo).toBe("(Sin título)");
    expect(normalizarEvento({ id: "t", calendario: "personal", titulo: "Feriado", todoElDia: true, inicio: "2026-11-12", fin: "2026-11-13" })).toMatchObject({ inicio: "2026-11-12", finExclusivo: "2026-11-13" });
  });

  test("un evento remoto pasa por el modelo de escritorio y el detalle: color y nombre de SU calendario", () => {
    const ev = normalizarRespuesta(RESPUESTA).eventos;
    const v = modeloEscritorio(LUNES_9, ev, 0);
    expect(v.columnas[0]!.items.map((i: { id: string; categoria: string }) => [i.id, i.categoria])).toEqual([["fx001", "utm"], ["fx002", "despacho"]]);
    expect(v.hoyPanel.items.map((i: { id: string; hora: string }) => [i.id, i.hora])).toEqual([["fx001", "08:00"], ["fx002", "10:30"]]);
    const d = detalleEvento(ev, "fx001")!;
    expect([d.categoria, d.nombreCategoria, d.horario]).toEqual(["utm", "UTM", "08:00 – 10:00"]);
    expect(d.descripcionLineas.join(" ")).toBe("Tema: recursos & plazos. Llevar el código.");
    expect(d.participantes).toEqual([]);
    expect(detalleEvento(ev, "fx005")!.horario).toBe("22:00 – 01:00 (día siguiente)");
    // Ficticios (modo de prueba): el calendario se deduce de la categoría, así se ven como los reales.
    const f = ficticiosParaRango("2026-11-09", 3) as { categoria?: string }[];
    const porCategoria = Object.fromEntries(f.map((e) => [e.categoria ?? "personal", calendarioDe(e)]));
    expect(porCategoria).toMatchObject({ trabajo: "despacho", audiencias: "despacho", personal: "personal" });
    expect(calendarioDe({ categoria: "clases" })).toBe("utm");
  });
});

describe("adaptador B (Google events.list → contrato) en reserva: stub sin cambios", () => {
  test("cancelados y sin fechas fuera; HTML a texto; sin correos completos ni salas", () => {
    const CAL = "utm-ficticio@ejemplo.invalid";
    expect(eventoGoogleAContrato(GOOGLE.items[2], CAL)).toBeNull(); // cancelled
    expect(eventoGoogleAContrato(GOOGLE.items[6], CAL)).toBeNull(); // dateTime inválido
    expect(eventoGoogleAContrato({ id: "z", start: {}, end: {} }, CAL)).toBeNull();
    expect(textoPlano("<div>Hola&nbsp;<i>mundo</i></div><ul><li>a</li><li>b</li></ul> &lt;x&gt;")).toBe("Hola mundo a b <x>");
    for (const it of GOOGLE.items) {
      const e = eventoGoogleAContrato(it, CAL);
      if (e && e.participantes) for (const p of e.participantes) expect(p).not.toContain("@");
    }
  });
});

/** Host `http` simulado. Sin red: responde lo que se le programe. */
function httpFalso() {
  const peticiones: { url: string; cabeceras: string }[] = [];
  const cancelados: number[] = [];
  let respuesta: null | { status: number; body: string } = null;
  const h: HttpHost & { peticiones: typeof peticiones; cancelados: number[]; responder(r: { status: number; body: string } | null): void } = {
    peticiones,
    cancelados,
    responder: (x) => { respuesta = x; },
    get: (url, cabeceras) => { peticiones.push({ url, cabeceras }); return peticiones.length; },
    poll: () => respuesta,
    cancel: (n) => { cancelados.push(n); },
  };
  return h;
}

describe("fuente de eventos v2 (src/data/fuente.js)", () => {
  const ventana = () => ventanaConsulta("2026-11-09", "2026-11-09", NOV);
  const config = { url: "https://backend.ejemplo.invalid/api/calendario", token: MARCADOR, intervaloMin: 15 };
  const URL_NOV = config.url + "?desde=2026-10-01&hasta=2027-01-01";
  const v2 = (o: Record<string, unknown> = {}) => JSON.stringify({ ...RESPUESTA, desde: "2026-10-01", hasta: "2027-01-01", ...o });
  /** Avanza el reloj de fotograma en fotograma (16 ms) para no confundirlo con una vuelta de segundo plano. */
  const fotogramas = (f: { tick: (ms: number, v: () => { desde: string; hasta: string }) => boolean }, desde: number, hasta: number, v = ventana) => {
    for (let t = desde; t <= hasta; t += 16) f.tick(t, v);
  };

  test("sin `http` o sin configuración: FICTICIOS (modo de prueba), ninguna llamada; detectarAlmacen exige leer y escribir", () => {
    expect(detectarHttp({})).toBeNull();
    expect(detectarHttp({ http: { get() {} } })).toBeNull();
    expect(detectarAlmacen({})).toBeNull();
    expect(detectarAlmacen({ cacheCalendario: { leer() {} } })).toBeNull();
    expect(detectarAlmacen({ cacheCalendario: { leer() {}, escribir() {} } })).not.toBeNull();
    const f = crearFuente({ http: null, config: leerConfig({}), ficticios: ficticiosParaRango });
    expect(f.remota).toBe(false);
    expect(f.eventos("2026-11-09", 3)).toEqual(ficticiosParaRango("2026-11-09", 3));
    expect(f.tick(LUNES_9, () => { throw new Error("no debe pedir ventana"); })).toBe(false);
    expect(f.estado(LUNES_9)).toEqual({ modo: "sin-red", texto: "Sin red", aviso: TEXTOS.aviso });
    const sinConfig = crearFuente({ http: httpFalso(), config: null, ficticios: ficticiosParaRango });
    expect(sinConfig.estado(LUNES_9)).toEqual({ modo: "sin-backend", texto: "Sin backend", aviso: TEXTOS.aviso });
    expect(sinConfig.eventos("2026-11-09", 1)).toEqual(ficticiosParaRango("2026-11-09", 1));
  });

  test("configuración publicada por el host: url http(s), marcador ≥ 16 sin espacios, intervalo 1–1440 (15 por defecto)", () => {
    expect(leerConfig({ __CALENDARIO_BACKEND: { url: "https://a.invalid/x", token: MARCADOR } })).toEqual({ url: "https://a.invalid/x", token: MARCADOR, intervaloMin: 15 });
    expect(leerConfig({ __CALENDARIO_BACKEND: { url: "https://a.invalid/x", token: MARCADOR, intervaloMin: 0 } })!.intervaloMin).toBe(15);
    expect(leerConfig({ __CALENDARIO_BACKEND: { url: "ftp://a.invalid/x", token: MARCADOR } })).toBeNull();
    expect(leerConfig({ __CALENDARIO_BACKEND: { url: "https://a.invalid/x", token: "corto" } })).toBeNull();
  });

  test("primera sincronización: GET del mes ± 1 SIN clave en las cabeceras del guest; vacío (no ficticios) mientras tanto; «Sync 10:00»", () => {
    const h = httpFalso();
    const f = crearFuente({ http: h, config, ficticios: ficticiosParaRango });
    expect(f.estado(LUNES_9)).toEqual({ modo: "sincronizando", texto: "Sincronizando…", aviso: TEXTOS.avisoRemoto });
    expect(f.eventos("2026-11-09", 3)).toEqual([]); // con configuración, nunca ficticios
    expect(f.tick(LUNES_9, ventana)).toBe(true);
    expect(h.peticiones).toEqual([{ url: URL_NOV, cabeceras: "Accept: application/json\n" }]);
    expect(h.peticiones[0]!.cabeceras).not.toMatch(/Bearer|Authorization|bypass/i); // las pone el HOST
    expect(f.tick(LUNES_9 + 16, ventana)).toBe(false); // pendiente
    h.responder({ status: 200, body: v2() });
    expect(f.tick(LUNES_9 + 32, ventana)).toBe(true);
    expect((f.eventos("2026-11-09", 3) as { id: string }[]).map((e) => e.id)).toEqual(["fx001", "fx002", "fx004", "fx005", "fx006"]);
    expect(f.estado(LUNES_9 + 32)).toEqual({ modo: "al-dia", texto: "Sync 10:00", aviso: "Calendarios reales — solo lectura" });
  });

  test("un calendario caído en el backend (fallidos) se dice en el pie sin perder los otros", () => {
    const h = httpFalso();
    const f = crearFuente({ http: h, config, ficticios: ficticiosParaRango });
    h.responder({ status: 200, body: v2({ fallidos: ["utm", "personal"] }) });
    f.tick(LUNES_9, ventana);
    f.tick(LUNES_9 + 16, ventana);
    expect(f.estado(LUNES_9 + 16).texto).toBe("Sync 10:00 · UTM, Personal sin actualizar");
    expect((f.eventos("2026-11-09", 1) as unknown[]).length).toBe(5);
  });

  test("fallo del backend SIN caché: texto claro, calendario vacío; CON caché: «Sin conexión, datos de HH:MM» y se conservan los datos", () => {
    const h = httpFalso();
    const f = crearFuente({ http: h, config, ficticios: ficticiosParaRango });
    h.responder({ status: 401, body: "" });
    f.tick(LUNES_9, ventana);
    expect(f.tick(LUNES_9 + 16, ventana)).toBe(true);
    expect(f.estado(LUNES_9)).toEqual({ modo: "error", texto: "Clave rechazada, sin datos todavía", aviso: TEXTOS.avisoRemoto });
    expect(f.eventos("2026-11-09", 1)).toEqual([]);
    // espera creciente: 60 s tras el 1.er fallo, 120 s tras el 2.º
    fotogramas(f, LUNES_9 + 32, LUNES_9 + REINTENTO_MS - 16);
    expect(h.peticiones.length).toBe(1);
    fotogramas(f, LUNES_9 + REINTENTO_MS, LUNES_9 + REINTENTO_MS + 32);
    expect(h.peticiones.length).toBe(2);
    h.responder({ status: 200, body: v2() });
    const t = LUNES_9 + REINTENTO_MS + 3 * REINTENTO_MS;
    fotogramas(f, LUNES_9 + REINTENTO_MS + 48, t);
    expect(f.estado(t).modo).toBe("al-dia");
    const sync = f.diagnostico().cache!.syncMs;
    // Con caché: status 0 → «Sin conexión, datos de HH:MM»
    h.responder({ status: 0, body: "" });
    fotogramas(f, t, sync + 15 * MIN + 32);
    const hhmm = new Date(sync - 5 * 3600000).toISOString().slice(11, 16);
    expect(f.estado(sync + 15 * MIN + 32)).toEqual({ modo: "copia", texto: "Sin conexión, datos de " + hhmm, aviso: TEXTOS.avisoRemoto });
    expect((f.eventos("2026-11-09", 1) as unknown[]).length).toBe(5);
    // 500 y JSON roto: otros textos, mismos datos
    const f2 = crearFuente({ http: h, config, ficticios: ficticiosParaRango });
    h.responder({ status: 200, body: v2() });
    f2.tick(LUNES_9, ventana);
    f2.tick(LUNES_9 + 16, ventana);
    for (const [resp, texto] of [[{ status: 500, body: "" }, "Error del servidor, datos de 10:00"], [{ status: 200, body: "{roto" }, "Respuesta inválida, datos de 10:00"], [{ status: 200, body: v2({ version: 1 }) }, "Respuesta inválida, datos de 10:00"]] as const) {
      f2.refrescar();
      h.responder(null);
      fotogramas(f2, LUNES_9 + 32, LUNES_9 + SEPARACION_MIN_MS + 64);
      h.responder(resp);
      f2.tick(LUNES_9 + SEPARACION_MIN_MS + 80, ventana);
      expect(f2.estado(LUNES_9 + SEPARACION_MIN_MS + 80).texto).toBe(texto);
      expect((f2.eventos("2026-11-09", 1) as unknown[]).length).toBe(5);
    }
    expect(f2.estado(LUNES_9 + 24 * 60 * MIN).texto).toBe("Respuesta inválida, datos de 9 nov"); // copia de otro día
  });

  test("sin respuesta en 30 s: se cancela y se dice «Sin respuesta»; get que devuelve 0 o lanza → «Sin conexión»", () => {
    const h = httpFalso();
    const f = crearFuente({ http: h, config, ficticios: ficticiosParaRango });
    fotogramas(f, LUNES_9, LUNES_9 + TIEMPO_ESPERA_MS);
    expect(f.diagnostico().fallos).toBe(0);
    fotogramas(f, LUNES_9 + TIEMPO_ESPERA_MS + 16, LUNES_9 + TIEMPO_ESPERA_MS + 16);
    expect(h.cancelados).toEqual([1]);
    expect(f.estado(LUNES_9).texto).toBe("Sin respuesta, sin datos todavía");
    const cero = crearFuente({ http: { get: () => 0, poll: () => null }, config, ficticios: ficticiosParaRango });
    expect(cero.tick(LUNES_9, ventana)).toBe(true);
    expect(cero.estado(LUNES_9).texto).toBe("Sin conexión, sin datos todavía");
    const lanza = crearFuente({ http: { get: () => { throw new Error("x"); }, poll: () => null }, config, ficticios: ficticiosParaRango });
    lanza.tick(LUNES_9, ventana);
    expect(lanza.estado(LUNES_9).texto).toBe("Sin conexión, sin datos todavía");
  });

  test("refresco: cada 15 min con la app activa; al CAMBIAR DE MES (refrescar) aunque la caché esté al día; nunca dos en vuelo ni < 10 s", () => {
    const h = httpFalso();
    const f = crearFuente({ http: h, config, ficticios: ficticiosParaRango });
    h.responder({ status: 200, body: v2() });
    f.tick(LUNES_9, ventana);
    f.tick(LUNES_9 + 16, ventana);
    fotogramas(f, LUNES_9 + 32, LUNES_9 + 60000);
    expect(h.peticiones.length).toBe(1); // al día y cubierta: nada
    f.refrescar(); // cambio de mes
    f.tick(LUNES_9 + 60016, ventana);
    expect(h.peticiones.length).toBe(2);
    f.refrescar();
    f.refrescar();
    fotogramas(f, LUNES_9 + 60032, LUNES_9 + 60032 + SEPARACION_MIN_MS - 32);
    expect(h.peticiones.length).toBe(2); // ≥ 10 s entre dos
    fotogramas(f, LUNES_9 + 60032 + SEPARACION_MIN_MS, LUNES_9 + 60032 + SEPARACION_MIN_MS + 32);
    expect(h.peticiones.length).toBe(3);
    // un refresco forzado ignora la espera creciente de los fallos, pero no la separación mínima
    const e = httpFalso();
    const fe = crearFuente({ http: e, config, ficticios: ficticiosParaRango });
    e.responder({ status: 500, body: "" });
    fotogramas(fe, LUNES_9, LUNES_9 + 32); // fallo: la siguiente esperaría 60 s
    fe.refrescar();
    fotogramas(fe, LUNES_9 + 48, LUNES_9 + SEPARACION_MIN_MS + 16);
    expect(e.peticiones.length).toBe(2); // a los 10 s, no a los 60
    // periódico: 15 min después de la última sincronización
    const p = httpFalso();
    const per = crearFuente({ http: p, config, ficticios: ficticiosParaRango });
    p.responder({ status: 200, body: v2() });
    fotogramas(per, LUNES_9, LUNES_9 + 32);
    fotogramas(per, LUNES_9 + 48, LUNES_9 + 15 * MIN - 16);
    expect(p.peticiones.length).toBe(1);
    fotogramas(per, LUNES_9 + 15 * MIN, LUNES_9 + 15 * MIN + 32);
    expect(p.peticiones.length).toBe(2);
  });

  test("vuelta a primer plano: un salto de reloj > 5 s descarta lo que el host canceló (sin contarlo como fallo) y vuelve a pedir", () => {
    expect(SALTO_MS).toBe(5000);
    const h = httpFalso();
    const f = crearFuente({ http: h, config, ficticios: ficticiosParaRango });
    h.responder({ status: 200, body: v2() });
    fotogramas(f, LUNES_9, LUNES_9 + 32);
    expect(h.peticiones.length).toBe(1);
    // Pide de nuevo (refresco) y la app se va a segundo plano con la petición en vuelo.
    h.responder(null);
    f.refrescar();
    fotogramas(f, LUNES_9 + 48, LUNES_9 + SEPARACION_MIN_MS + 64);
    expect(h.peticiones.length).toBe(2);
    // El host la cancela al salir (status 0); al volver, 3 min después, el guest NO la cuenta y pide otra.
    h.responder({ status: 0, body: "" });
    const vuelta = LUNES_9 + SEPARACION_MIN_MS + 3 * MIN;
    f.tick(vuelta, ventana);
    expect(f.diagnostico().reanudaciones).toBe(1);
    expect(f.diagnostico().fallos).toBe(0);
    expect(h.cancelados).toEqual([2]);
    expect(h.peticiones.length).toBe(3);
    expect(f.estado(vuelta).modo).toBe("al-dia");
  });

  test("con caché remota, un rango no cubierto sale VACÍO y se pide otra ventana; lo de HOY sigue en la caché anterior", () => {
    const h = httpFalso();
    const f = crearFuente({ http: h, config, ficticios: ficticiosParaRango });
    h.responder({ status: 200, body: v2() });
    fotogramas(f, LUNES_9, LUNES_9 + 32);
    expect(f.eventos("2027-06-01", 3)).toEqual([]);
    h.responder(null);
    const lejos = () => ventanaConsulta("2026-11-09", "2026-11-09", { anio: 2027, mes: 6 }, { inicio: "2027-05-31", dias: 42 });
    fotogramas(f, LUNES_9 + 48, LUNES_9 + SEPARACION_MIN_MS + 16, lejos);
    expect(h.peticiones.at(-1)!.url).toContain("desde=2027-05-31&hasta=2027-07-12");
    h.responder({ status: 200, body: JSON.stringify({ ...RESPUESTA, desde: "2027-05-31", hasta: "2027-07-12", eventos: [{ id: "j1", calendario: "personal", titulo: "Junio (ficticio)", todoElDia: true, inicio: "2027-06-02", fin: "2027-06-03" }] }) });
    f.tick(LUNES_9 + SEPARACION_MIN_MS + 32, lejos);
    expect((f.eventos("2027-06-01", 3) as { id: string }[]).map((e) => e.id)).toEqual(["j1"]);
    expect((f.eventos("2026-11-09", 1) as unknown[]).length).toBe(5); // hoy: caché anterior (un nivel)
  });

  test("caché en DISCO: se escribe tras sincronizar; al abrir sin conexión se ve lo último con «Sin conexión, datos de HH:MM»; dañada o ficticia → se ignora", () => {
    let guardado: string | null = null;
    const almacen = { leer: () => guardado, escribir: (t: string) => { guardado = t; } };
    const h = httpFalso();
    const f = crearFuente({ http: h, config, ficticios: ficticiosParaRango, almacen });
    h.responder({ status: 200, body: v2({ fallidos: ["personal"] }) });
    fotogramas(f, LUNES_9, LUNES_9 + 32);
    expect(guardado).not.toBeNull();
    const c = deserializarCache(guardado!);
    expect([c.eventos.length, c.syncMs, c.fallidos]).toEqual([5, LUNES_9 + 16, ["personal"]]);
    expect(guardado!).not.toMatch(/gestionado-por-el-host|backend\.ejemplo|Bearer/); // ni URL ni clave en disco
    // Al día siguiente, sin conexión: los datos de ayer y la marca discreta.
    const manana = LUNES_9 + 24 * 60 * MIN;
    const sinRed = httpFalso();
    const g2 = crearFuente({ http: sinRed, config, ficticios: ficticiosParaRango, almacen });
    expect((g2.eventos("2026-11-09", 1) as unknown[]).length).toBe(5);
    sinRed.responder({ status: 0, body: "" });
    fotogramas(g2, manana, manana + 32);
    expect(g2.estado(manana + 32)).toEqual({ modo: "copia", texto: "Sin conexión, datos de 9 nov", aviso: TEXTOS.avisoRemoto });
    fotogramas(g2, manana + 48, manana + 64);
    expect((g2.eventos("2026-11-09", 1) as unknown[]).length).toBe(5);
    // Mismo día: «datos de 10:00».
    const g3 = crearFuente({ http: sinRed, config, ficticios: ficticiosParaRango, almacen });
    fotogramas(g3, LUNES_9 + 5 * MIN, LUNES_9 + 5 * MIN + 32);
    expect(g3.estado(LUNES_9 + 5 * MIN).texto).toBe("Sin conexión, datos de 10:00");
    // Dañada: se ignora (y con configuración, vacío; nunca ficticios).
    guardado = "{dañada";
    const g4 = crearFuente({ http: httpFalso(), config, ficticios: ficticiosParaRango, almacen });
    expect(g4.diagnostico().cache).toBeNull();
    expect(g4.eventos("2026-11-09", 1)).toEqual([]);
    // Una caché con ficticios o de la versión anterior no pasa por remota.
    guardado = serializarCache({ desde: "2026-11-02", hasta: "2026-12-12", syncMs: 1, eventos: ficticiosParaRango("2026-11-09", 1) });
    expect(crearFuente({ http: httpFalso(), config, ficticios: ficticiosParaRango, almacen }).diagnostico().cache).toBeNull();
    guardado = JSON.stringify({ v: 1, desde: "2026-11-02", hasta: "2026-12-12", syncMs: 1, eventos: [] });
    expect(crearFuente({ http: httpFalso(), config, ficticios: ficticiosParaRango, almacen }).diagnostico().cache).toBeNull();
    // Sin configuración, la caché en disco ni se lee (modo de prueba = ficticios).
    guardado = serializarCache(c);
    expect(crearFuente({ http: httpFalso(), config: null, ficticios: ficticiosParaRango, almacen }).eventos("2026-11-09", 1)).toEqual(ficticiosParaRango("2026-11-09", 1));
    // Un almacén que falla al escribir no rompe la sincronización.
    const roto = { leer: () => null, escribir: () => { throw new Error("disco lleno"); } };
    const hr = httpFalso();
    const fr = crearFuente({ http: hr, config, ficticios: ficticiosParaRango, almacen: roto });
    hr.responder({ status: 200, body: v2() });
    fotogramas(fr, LUNES_9, LUNES_9 + 32);
    expect(fr.estado(LUNES_9 + 32).modo).toBe("al-dia");
  });
});

describe("sin secretos (encargo Fase 5)", () => {
  test("ni el código, ni la documentación, ni las fixtures llevan credenciales de Google, URLs iCal privadas ni claves", () => {
    const archivos: string[] = [];
    const recorrer = (d: string) => {
      for (const n of readdirSync(d)) {
        const p = join(d, n);
        if (statSync(p).isDirectory()) recorrer(p);
        else if (/\.(js|ts|tsx|json|md|ics|txt)$/.test(n)) archivos.push(p);
      }
    };
    for (const d of ["backend", "src", "app", "docs", "tests", "perfiles", "nativo"]) recorrer(r(d));
    if (existsSync(r("Resultado.md"))) archivos.push(r("Resultado.md")); // no viaja en TRANSFERENCIA
    expect(archivos.length).toBeGreaterThan(20);
    for (const p of archivos) {
      const s = readFileSync(p, "utf8");
      expect(s).not.toMatch(/GOCSPX-[A-Za-z0-9_-]{10,}/); // client secret de Google
      expect(s).not.toMatch(/\b1\/\/0[A-Za-z0-9_-]{20,}/); // refresh token de Google
      expect(s).not.toMatch(/\bya29\.[A-Za-z0-9_-]{20,}/); // access token de Google
      expect(s).not.toMatch(/calendar\.google\.com\/calendar\/ical\/[^\s"'<>]+\/private-[0-9a-f]{8,}/i); // dirección secreta iCal
      expect(s).not.toMatch(/"(token|bypass|CLAVE_IPAD)"\s*:\s*"[A-Za-z0-9._~+\/=-]{32,}"/); // clave real en un JSON
      expect(s).not.toMatch(/(CLAVE_IPAD|ICAL_(UTM|DESPACHO|PERSONAL))\s*=\s*\S{8,}/); // asignación de variable con valor
    }
    // El .pocket no lleva configuración de backend: la publica el host en tiempo de ejecución.
    const js = readFileSync(r("dist/ipad2-ios9-dev/calendario.pocket")).toString("latin1");
    expect(js).toContain("__CALENDARIO_BACKEND");
    expect(js).not.toContain("backend.ejemplo.invalid");
    expect(js).not.toMatch(/calendar\.google\.com\/calendar\/ical/);
  });
});
