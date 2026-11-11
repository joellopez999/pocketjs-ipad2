// Fase 5 (2026-11-09): Google Calendar UTM en SOLO LECTURA vía backend propio. Sin red, sin Google, sin
// secretos: contrato con fixtures FICTICIAS (tests/fixtures), backend stub con `listarEventos` inyectado,
// fuente remota → caché → ficticios con un host `http` simulado, y el bundle compilado en el arnés.
import { test, expect, describe } from "bun:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { ventanaConsulta, cubre, urlConsulta, aGlifos, normalizarEvento, normalizarRespuesta, VENTANA, TOPES, DIAS_CONSULTA } from "../src/data/contrato.js";
import { crearFuente, detectarHttp, leerConfig, serializarCache, deserializarCache, TIEMPO_ESPERA_MS, REINTENTO_MS } from "../src/data/fuente.js";
import type { HttpHost } from "../src/data/fuente.js";
import { crearManejador, mismoToken } from "../backend/manejador.js";
import { eventoGoogleAContrato, textoPlano } from "../backend/google.js";
import { validarLista } from "../src/core/eventos.js";
import { ficticiosParaRango } from "../src/data/ficticios.js";
import { TEXTOS } from "../src/core/es.js";
import { modeloEscritorio, detalleEvento } from "../src/ui/escritorio.js";
import { prepararArnes } from "./ayudas/arnes.ts";

const RAIZ = resolve(import.meta.dir, "..");
const r = (p: string) => resolve(RAIZ, p);
const GOOGLE = JSON.parse(readFileSync(r("tests/fixtures/google-events-ficticio.json"), "utf8"));
const RESPUESTA_TXT = readFileSync(r("tests/fixtures/respuesta-backend-v1.json"), "utf8");
const RESPUESTA = JSON.parse(RESPUESTA_TXT);
const LUNES_9 = Date.UTC(2026, 10, 9, 15, 0); // lunes 9 de noviembre de 2026, 10:00 en Guayaquil
const MIN = 60000;
const TOKEN_PRUEBA = "token-de-prueba-ficticio-0123456789abcdef"; // valor de ejemplo, no es un secreto
const CALENDARIO = "utm-ficticio@ejemplo.invalid";
const MAPA = { categoriaPorColor: { "2": "clases", "11": "audiencias" }, categoriaPorCalendario: { [CALENDARIO]: "trabajo" } };

describe("contrato backend → iPad (src/data/contrato.js)", () => {
  test("ventana: 7 días antes y 30 después de lo visible (3 días + 3 siguientes, Fase 4j); incluye hoy si cabe en 120 días; si no, solo lo visible", () => {
    expect(DIAS_CONSULTA).toBe(6);
    expect(ventanaConsulta("2026-11-09", "2026-11-09")).toEqual({ desde: "2026-11-02", hasta: "2026-12-15" });
    expect(ventanaConsulta("2026-11-09", "2026-11-21")).toEqual({ desde: "2026-11-02", hasta: "2026-12-27" });
    // La app pasa SIEMPRE la cuadrícula del mes fijo (Fase 4j): la de noviembre de 2026 es 26 oct – 6 dic.
    expect(ventanaConsulta("2026-11-09", "2026-11-09", { inicio: "2026-10-26", dias: 42 })).toEqual({ desde: "2026-10-19", hasta: "2027-01-06" });
    expect(ventanaConsulta("2026-11-09", "2026-11-09", { inicio: "2026-11-30", dias: 42 })).toEqual({ desde: "2026-11-02", hasta: "2027-02-10" });
    const lejos = ventanaConsulta("2026-11-09", "2027-06-01");
    expect(lejos).toEqual({ desde: "2027-05-25", hasta: "2027-07-07" });
    expect(cubre(lejos, "2026-11-09", "2026-11-10")).toBe(false);
    expect(cubre({ desde: "2026-11-02", hasta: "2026-12-12" }, "2026-11-09", "2026-11-12")).toBe(true);
    expect(cubre({ desde: "2026-11-02", hasta: "2026-12-12" }, "2026-12-10", "2026-12-13")).toBe(false);
    expect(cubre(null, "2026-11-09", "2026-11-10")).toBe(false);
    expect(urlConsulta("https://ejemplo.invalid/api/calendario", { desde: "2026-11-02", hasta: "2026-12-12" })).toBe("https://ejemplo.invalid/api/calendario?desde=2026-11-02&hasta=2026-12-12");
    expect(urlConsulta("https://ejemplo.invalid/api?c=utm", { desde: "2026-11-02", hasta: "2026-12-12" })).toBe("https://ejemplo.invalid/api?c=utm&desde=2026-11-02&hasta=2026-12-12");
  });

  test("glifos: solo los horneados en la fuente del iPad (U+0020–00FF y –—·…−)", () => {
    expect(aGlifos("Consejo “ordinario” 🎓")).toBe('Consejo "ordinario"');
    expect(aGlifos("Tutoría Łukasz")).toBe("Tutoría ?ukasz");
    expect(aGlifos("línea 1\nlínea 2\t· fin…")).toBe("línea 1 línea 2 · fin…");
    expect(aGlifos("Año – mañana — ñandú ½ € ✅")).toBe("Año – mañana — ñandú ½ EUR");
    for (const ch of aGlifos("’‘“”•‐‑‒―…€ÆØ😀☀️")) {
      const c = ch.codePointAt(0)!;
      expect(c <= 0xff || "–—·…−".includes(ch)).toBe(true);
    }
  });

  test("la respuesta fixture se normaliza al modelo 4i con origen:remoto (nunca ficticio:true)", () => {
    const res = normalizarRespuesta(RESPUESTA_TXT);
    expect(res.desde).toBe("2026-11-02");
    expect(res.hasta).toBe("2026-12-12");
    expect(res.descartados).toBe(0);
    expect(res.eventos.map((e) => e.id)).toEqual(["fx001", "fx002", "fx004", "fx005", "fx006"]);
    for (const e of res.eventos) {
      expect(e.origen).toBe("remoto");
      expect(e.ficticio).toBeUndefined();
    }
    expect(res.eventos[1]!.titulo).toBe('Consejo de Facultad "ordinario"');
    expect(res.eventos[4]!.titulo).toBe("Tutoría ?ukasz (ficticia)");
    expect(validarLista(res.eventos, { origen: "remoto" })).toBe(res.eventos);
    // Las dos clases nunca se mezclan: la validación por defecto (ficticios) rechaza eventos remotos y al revés.
    expect(() => validarLista(res.eventos)).toThrow(/ficticio:true/);
    expect(() => validarLista(ficticiosParaRango("2026-11-09", 1), { origen: "remoto" })).toThrow(/origen:remoto/);
    expect(() => validarLista([res.eventos[0]], { origen: "google" as never })).toThrow(/origen desconocido/);
  });

  test("respuestas fuera de contrato se rechazan enteras; eventos inválidos o duplicados se descartan y se cuentan", () => {
    const base = { version: 1, zona: "America/Guayaquil", desde: "2026-11-02", hasta: "2026-12-12", generadoMs: 1, eventos: [] as unknown[] };
    expect(() => normalizarRespuesta({ ...base, version: 2 })).toThrow(/versión/);
    expect(() => normalizarRespuesta({ ...base, zona: "UTC" })).toThrow(/zona/);
    expect(() => normalizarRespuesta({ ...base, hasta: "2027-06-01" })).toThrow(/ventana/);
    expect(() => normalizarRespuesta({ ...base, eventos: null })).toThrow(/lista/);
    expect(() => normalizarRespuesta("{no es json")).toThrow();
    const ok = { id: "a", titulo: "A", todoElDia: false, inicioMs: LUNES_9, finMs: LUNES_9 + 30 * MIN };
    const res = normalizarRespuesta({ ...base, eventos: [ok, { ...ok }, { ...ok, id: "b", finMs: LUNES_9 }, { ...ok, id: "c", todoElDia: "no" }, { ...ok, id: "d", categoria: "real", ficticio: true }] });
    expect(res.eventos.map((e) => e.id)).toEqual(["a", "d"]);
    expect(res.descartados).toBe(3);
    // categoría desconocida → sin categoría (cuenta como personal); ficticio:true del backend se ignora
    expect(res.eventos[1]!.categoria).toBeUndefined();
    expect(res.eventos[1]!.ficticio).toBeUndefined();
    const largo = normalizarEvento({ ...ok, titulo: "x".repeat(500), descripcion: "y".repeat(5000), participantes: Array.from({ length: 50 }, (_, i) => "P" + i) });
    expect((largo.titulo as string).length).toBe(TOPES.titulo);
    expect((largo.descripcion as string).length).toBe(TOPES.descripcion);
    expect((largo.participantes as string[]).length).toBe(TOPES.participantes);
    expect(normalizarEvento({ ...ok, titulo: "   " }).titulo).toBe("(Sin título)");
    expect(VENTANA.maxDias).toBe(120);
  });

  test("un evento remoto pasa por el modelo de escritorio y por el detalle igual que uno ficticio", () => {
    const ev = normalizarRespuesta(RESPUESTA).eventos;
    const v = modeloEscritorio(LUNES_9, ev, 0);
    expect(v.columnas[0]!.items.map((i: { id: string }) => i.id)).toEqual(["fx001", "fx002"]);
    expect(v.columnas[1]!.items.map((i: { id: string }) => i.id)).toEqual(["fx004"]);
    // Fase 4l: el panel del día actual sale de la MISMA lista (remota), no de ficticios.
    expect(v.hoyPanel.items.map((i: { id: string; hora: string }) => [i.id, i.hora])).toEqual([["fx001", "08:00"], ["fx002", "10:30"]]);
    const d = detalleEvento(ev, "fx001")!;
    expect(d.nombreCategoria).toBe("Clases");
    expect(d.horario).toBe("08:00 – 10:00");
    expect(d.descripcionLineas.join(" ")).toBe("Tema: recursos & plazos. Llevar el código.");
    expect(d.participantes).toEqual(["Docente Ficticio", "estudiante.inventada"]);
    expect(d.calendario).toBe("Calendario: " + CALENDARIO);
    expect(detalleEvento(ev, "fx005")!.horario).toBe("22:00 – 01:00 (día siguiente)");
  });
});

describe("backend stub (backend/manejador.js + backend/google.js; sin red ni secretos)", () => {
  const llamadas: unknown[] = [];
  const manejar = crearManejador({
    tokenEsperado: TOKEN_PRUEBA,
    calendarId: CALENDARIO,
    listarEventos: async (p: unknown) => { llamadas.push(p); return GOOGLE.items; },
    ahora: () => Date.UTC(2026, 10, 9, 14, 55),
    mapa: MAPA,
  });
  const pedir = (url: string, auth = "Bearer " + TOKEN_PRUEBA, method = "GET") => manejar({ method, url, headers: { authorization: auth } });

  test("GET con token y ventana válidos: produce EXACTAMENTE la respuesta fixture del contrato", async () => {
    const res = await pedir("/api/calendario?desde=2026-11-02&hasta=2026-12-12");
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(JSON.parse(res.body)).toEqual(RESPUESTA);
    expect(llamadas.at(-1)).toEqual({ calendarId: CALENDARIO, timeMin: "2026-11-02T05:00:00.000Z", timeMax: "2026-12-12T05:00:00.000Z", timeZone: "America/Guayaquil" });
  });

  test("rechazos: sin token / token ajeno 401, POST 405, fechas o ventana inválidas 400, token débil 500, fallo de Google 502 sin detalles", async () => {
    expect((await pedir("/api/calendario?desde=2026-11-02&hasta=2026-12-12", "")).status).toBe(401);
    expect((await pedir("/api/calendario?desde=2026-11-02&hasta=2026-12-12", "Bearer otro-token-cualquiera-0123456789abcdef")).status).toBe(401);
    expect((await pedir("/api/calendario?desde=2026-11-02&hasta=2026-12-12", "Basic " + TOKEN_PRUEBA)).status).toBe(401);
    expect((await pedir("/api/calendario?desde=2026-11-02&hasta=2026-12-12", undefined, "POST")).status).toBe(405);
    expect((await pedir("/api/calendario?desde=2026-13-02&hasta=2026-12-12")).status).toBe(400);
    expect((await pedir("/api/calendario?desde=2026-11-02")).status).toBe(400);
    expect((await pedir("/api/calendario?desde=2026-12-12&hasta=2026-11-02")).status).toBe(400);
    expect((await pedir("/api/calendario?desde=2026-11-02&hasta=2027-06-01")).status).toBe(400);
    const debil = crearManejador({ tokenEsperado: "corto", calendarId: CALENDARIO, listarEventos: async () => [] });
    expect((await debil({ method: "GET", url: "/?desde=2026-11-02&hasta=2026-11-03", headers: { authorization: "Bearer corto" } })).status).toBe(500);
    const roto = crearManejador({ tokenEsperado: TOKEN_PRUEBA, calendarId: CALENDARIO, listarEventos: async () => { throw new Error("invalid_grant: detalle interno de la API"); } });
    const r502 = await roto({ method: "GET", url: "/?desde=2026-11-02&hasta=2026-11-03", headers: { authorization: "Bearer " + TOKEN_PRUEBA } });
    expect(r502.status).toBe(502);
    expect(r502.body).not.toContain("invalid_grant");
    expect(mismoToken("abc", "abc")).toBe(true);
    expect(mismoToken("abc", "abd")).toBe(false);
    expect(mismoToken("ab", "abc")).toBe(false);
    expect(mismoToken("", "")).toBe(true);
  });

  test("mapeo Google → contrato: cancelados y sin fechas fuera; HTML a texto; sin correos completos ni salas", () => {
    expect(eventoGoogleAContrato(GOOGLE.items[2], CALENDARIO)).toBeNull(); // cancelled
    expect(eventoGoogleAContrato(GOOGLE.items[6], CALENDARIO)).toBeNull(); // dateTime inválido
    expect(eventoGoogleAContrato({ id: "z", start: {}, end: {} }, CALENDARIO)).toBeNull();
    expect(eventoGoogleAContrato(GOOGLE.items[0], CALENDARIO)!.categoria).toBeUndefined(); // sin mapa
    expect(textoPlano("<div>Hola&nbsp;<i>mundo</i></div><ul><li>a</li><li>b</li></ul> &lt;x&gt;")).toBe("Hola mundo a b <x>");
    expect(JSON.stringify(RESPUESTA.eventos.map((e: { participantes?: string[] }) => e.participantes ?? []))).not.toContain("@");
    expect(RESPUESTA_TXT).not.toContain("Aula 204\""); // la sala (resource) no es participante
  });
});

/** Host `http` simulado (la API propuesta en el encargo HOST). Sin red: responde lo que se le programe. */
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

describe("fuente de eventos: remota → caché → ficticios (src/data/fuente.js)", () => {
  const ventana = () => ventanaConsulta("2026-11-09", "2026-11-09");
  const config = { url: "https://backend.ejemplo.invalid/api/calendario", token: TOKEN_PRUEBA, intervaloMin: 15 };

  test("sin API de red del host (el iPad 2 hoy): ficticios, «Sin red», aviso de DATOS FICTICIOS y ninguna llamada", () => {
    expect(detectarHttp({})).toBeNull();
    expect(detectarHttp({ http: { get() {} } })).toBeNull();
    expect(detectarHttp(globalThis)).toBeNull();
    const f = crearFuente({ http: detectarHttp({}), config: leerConfig({}), ficticios: ficticiosParaRango });
    expect(f.remota).toBe(false);
    expect(f.eventos("2026-11-09", 3)).toEqual(ficticiosParaRango("2026-11-09", 3));
    expect(f.tick(LUNES_9, () => { throw new Error("no debe pedir ventana"); })).toBe(false);
    expect(f.estado(LUNES_9)).toEqual({ modo: "sin-red", texto: "Sin red", aviso: TEXTOS.aviso });
    const sinConfig = crearFuente({ http: httpFalso(), config: null, ficticios: ficticiosParaRango });
    expect(sinConfig.remota).toBe(false);
    expect(sinConfig.estado(LUNES_9).modo).toBe("sin-backend");
  });

  test("configuración publicada por el host: url http(s), token ≥ 16 sin espacios, intervalo 1–1440 (15 por defecto)", () => {
    expect(leerConfig({ __CALENDARIO_BACKEND: { url: "https://a.invalid/x", token: TOKEN_PRUEBA } })).toEqual({ url: "https://a.invalid/x", token: TOKEN_PRUEBA, intervaloMin: 15 });
    expect(leerConfig({ __CALENDARIO_BACKEND: { url: "http://192.168.100.35:8787/c", token: TOKEN_PRUEBA, intervaloMin: 5 } })!.intervaloMin).toBe(5);
    expect(leerConfig({ __CALENDARIO_BACKEND: { url: "https://a.invalid/x", token: TOKEN_PRUEBA, intervaloMin: 0 } })!.intervaloMin).toBe(15);
    expect(leerConfig({ __CALENDARIO_BACKEND: { url: "ftp://a.invalid/x", token: TOKEN_PRUEBA } })).toBeNull();
    expect(leerConfig({ __CALENDARIO_BACKEND: { url: "https://a.invalid/x", token: "corto" } })).toBeNull();
    expect(leerConfig({ __CALENDARIO_BACKEND: { url: "https://a.invalid/x", token: "con espacio 0123456789" } })).toBeNull();
  });

  test("primera sincronización: GET con ventana y Bearer; «Sincronizando…» → «Sync 10:00»; aviso «Calendario UTM»; refresco cada 15 min", () => {
    const h = httpFalso();
    const f = crearFuente({ http: h, config, ficticios: ficticiosParaRango });
    expect(f.estado(LUNES_9).modo).toBe("sincronizando");
    expect(f.tick(LUNES_9, ventana)).toBe(true);
    expect(h.peticiones).toEqual([{ url: config.url + "?desde=2026-11-02&hasta=2026-12-15", cabeceras: "Authorization: Bearer " + TOKEN_PRUEBA + "\nAccept: application/json\n" }]);
    expect(f.estado(LUNES_9)).toEqual({ modo: "sincronizando", texto: "Sincronizando…", aviso: TEXTOS.aviso });
    expect(f.eventos("2026-11-09", 3)).toEqual(ficticiosParaRango("2026-11-09", 3)); // aún sin caché
    expect(f.tick(LUNES_9 + 1000, ventana)).toBe(false); // pendiente
    // El backend devuelve la ventana PEDIDA (desde/hasta de la consulta). La fixture es de antes de la Fase 4j
    // (hasta 12 dic); aquí se responde con el hasta que pidió la ventana de 6 días (15 dic).
    h.responder({ status: 200, body: JSON.stringify({ ...RESPUESTA, hasta: "2026-12-15" }) });
    expect(f.tick(LUNES_9 + 2000, ventana)).toBe(true);
    expect((f.eventos("2026-11-09", 3) as { id: string }[]).map((e) => e.id)).toEqual(["fx001", "fx002", "fx004", "fx005", "fx006"]);
    expect(f.estado(LUNES_9 + 2000)).toEqual({ modo: "al-dia", texto: "Sync 10:00", aviso: "Calendario UTM — solo lectura" });
    h.responder(null);
    expect(f.tick(LUNES_9 + 14 * MIN, ventana)).toBe(false);
    expect(h.peticiones.length).toBe(1);
    f.tick(LUNES_9 + 16 * MIN, ventana);
    expect(h.peticiones.length).toBe(2); // refresco periódico
    expect(f.estado(LUNES_9 + 16 * MIN).texto).toBe("Sync 10:00"); // mientras refresca, sigue la copia
  });

  test("errores: 401 sin caché → «Token rechazado» y ficticios; con caché → «… · copia HH:MM» y se conservan los datos; reintento con espera creciente", () => {
    const h = httpFalso();
    const f = crearFuente({ http: h, config, ficticios: ficticiosParaRango });
    h.responder({ status: 401, body: "" });
    f.tick(LUNES_9, ventana);
    expect(f.tick(LUNES_9, ventana)).toBe(true);
    expect(f.estado(LUNES_9)).toEqual({ modo: "error", texto: "Token rechazado", aviso: TEXTOS.aviso });
    expect(f.eventos("2026-11-09", 1)).toEqual(ficticiosParaRango("2026-11-09", 1));
    // espera: 60 s tras el 1.er fallo, 120 s tras el 2.º
    f.tick(LUNES_9 + REINTENTO_MS - 1, ventana);
    expect(h.peticiones.length).toBe(1);
    f.tick(LUNES_9 + REINTENTO_MS, ventana);
    expect(h.peticiones.length).toBe(2);
    f.tick(LUNES_9 + REINTENTO_MS, ventana); // 401 otra vez
    f.tick(LUNES_9 + REINTENTO_MS + 2 * REINTENTO_MS - 1, ventana);
    expect(h.peticiones.length).toBe(2);
    h.responder({ status: 200, body: RESPUESTA_TXT });
    const t = LUNES_9 + 3 * REINTENTO_MS;
    f.tick(t, ventana);
    f.tick(t, ventana);
    expect(f.estado(t).modo).toBe("al-dia");
    // con caché: un fallo de red (status 0) deja la copia y lo dice
    h.responder({ status: 0, body: "" });
    f.tick(t + 15 * MIN, ventana);
    f.tick(t + 15 * MIN, ventana);
    expect(f.estado(t + 15 * MIN)).toEqual({ modo: "copia", texto: "Sin red · copia 10:03", aviso: "Calendario UTM — solo lectura" });
    expect((f.eventos("2026-11-09", 1) as unknown[]).length).toBe(5);
    // HTTP 500 y JSON roto
    h.responder({ status: 500, body: "" });
    f.tick(t + 17 * MIN, ventana);
    f.tick(t + 17 * MIN, ventana);
    expect(f.estado(t + 17 * MIN).texto).toBe("Error HTTP 500 · copia 10:03");
    h.responder({ status: 200, body: "{roto" });
    f.tick(t + 20 * MIN, ventana);
    f.tick(t + 20 * MIN, ventana);
    expect(f.estado(t + 20 * MIN).texto).toBe("Respuesta inválida · copia 10:03");
    expect((f.eventos("2026-11-09", 1) as unknown[]).length).toBe(5);
    // copia de otro día: fecha corta
    expect(f.estado(t + 24 * 60 * MIN).texto).toBe("Respuesta inválida · copia 9 nov");
  });

  test("sin respuesta en 30 s: se cancela la petición y se informa «Sin respuesta»; get que devuelve 0 → «Sin red»", () => {
    const h = httpFalso();
    const f = crearFuente({ http: h, config, ficticios: ficticiosParaRango });
    f.tick(LUNES_9, ventana);
    expect(f.tick(LUNES_9 + TIEMPO_ESPERA_MS, ventana)).toBe(false);
    expect(f.tick(LUNES_9 + TIEMPO_ESPERA_MS + 1, ventana)).toBe(true);
    expect(h.cancelados).toEqual([1]);
    expect(f.estado(LUNES_9).texto).toBe("Sin respuesta");
    const cero = crearFuente({ http: { get: () => 0, poll: () => null }, config, ficticios: ficticiosParaRango });
    expect(cero.tick(LUNES_9, ventana)).toBe(true);
    expect(cero.estado(LUNES_9).texto).toBe("Sin red");
    const lanza = crearFuente({ http: { get: () => { throw new Error("x"); }, poll: () => null }, config, ficticios: ficticiosParaRango });
    expect(lanza.tick(LUNES_9, ventana)).toBe(true);
    expect(lanza.estado(LUNES_9).texto).toBe("Sin red");
  });

  test("con caché remota, un rango no cubierto sale VACÍO (nunca ficticios mezclados) y pide otra ventana; lo de HOY sigue en la caché anterior", () => {
    const h = httpFalso();
    const f = crearFuente({ http: h, config, ficticios: ficticiosParaRango });
    h.responder({ status: 200, body: RESPUESTA_TXT });
    f.tick(LUNES_9, ventana);
    f.tick(LUNES_9, ventana);
    expect(f.eventos("2027-06-01", 3)).toEqual([]);
    const lejos = () => ventanaConsulta("2026-11-09", "2027-06-01");
    expect(f.tick(LUNES_9 + 5000, lejos)).toBe(false); // separación mínima de 10 s entre peticiones
    f.tick(LUNES_9 + 10000, lejos);
    expect(h.peticiones.at(-1)!.url).toContain("desde=2027-05-25&hasta=2027-07-07");
    h.responder({ status: 200, body: JSON.stringify({ ...RESPUESTA, desde: "2027-05-25", hasta: "2027-07-04", eventos: [{ id: "j1", titulo: "Junio (ficticio)", todoElDia: true, inicio: "2027-06-02", finExclusivo: "2027-06-03" }] }) });
    f.tick(LUNES_9 + 11000, lejos);
    expect((f.eventos("2027-06-01", 3) as { id: string }[]).map((e) => e.id)).toEqual(["j1"]);
    expect((f.eventos("2026-11-09", 1) as unknown[]).length).toBe(5); // hoy: caché anterior (un nivel)
  });

  test("almacén persistente opcional: guarda tras sincronizar, recarga al arrancar y descarta una caché dañada", () => {
    let guardado: string | null = null;
    const almacen = { leer: () => guardado, escribir: (t: string) => { guardado = t; } };
    const h = httpFalso();
    const f = crearFuente({ http: h, config, ficticios: ficticiosParaRango, almacen });
    h.responder({ status: 200, body: RESPUESTA_TXT });
    f.tick(LUNES_9, ventana);
    f.tick(LUNES_9, ventana);
    expect(guardado).not.toBeNull();
    expect(deserializarCache(guardado!).eventos.length).toBe(5);
    const g2 = crearFuente({ http: httpFalso(), config, ficticios: ficticiosParaRango, almacen });
    expect((g2.eventos("2026-11-09", 1) as unknown[]).length).toBe(5);
    expect(g2.estado(LUNES_9).texto).toBe("Sync 10:00");
    guardado = "{dañada";
    const g3 = crearFuente({ http: httpFalso(), config, ficticios: ficticiosParaRango, almacen });
    expect(g3.eventos("2026-11-09", 1)).toEqual(ficticiosParaRango("2026-11-09", 1));
    guardado = serializarCache({ desde: "2026-11-02", hasta: "2026-12-12", syncMs: 1, eventos: ficticiosParaRango("2026-11-09", 1) });
    const g4 = crearFuente({ http: httpFalso(), config, ficticios: ficticiosParaRango, almacen });
    expect(g4.eventos("2026-11-09", 1)).toEqual(ficticiosParaRango("2026-11-09", 1)); // una caché con ficticios no pasa por remota
    expect(g4.diagnostico().cache).toBeNull();
  });
});

describe("bundle compilado con host de red simulado (arnés; sin iPad ni red)", () => {
  const arnes = prepararArnes();
  const backend = { url: "https://backend.ejemplo.invalid/api/calendario", token: TOKEN_PRUEBA };

  test("sin `http` (como el iPad 2 hoy): idéntico a 4i, pie con «Sin red» y DATOS FICTICIOS, ninguna petición", () => {
    const s = arnes(LUNES_9, []);
    expect(s.http).toEqual([]);
    expect(s.textosIniciales).toContain("Sin red");
    expect(s.textosIniciales).toContain(TEXTOS.aviso);
    expect(s.inicial).toEqual({ titulo: "Noviembre 2026 | 9–11 de noviembre", relativa: "Semana 46 · Estos 3 días" });
  }, 60000);

  test("con backend 200: eventos del contrato en panel y columnas, «Sync 10:00», aviso UTM, sin ficticios; el detalle abre", () => {
    // Fase 4j: sin panel de HOY, la clase de hoy solo está en la 1.ª columna, partida en dos líneas (21 car.).
    const s = arnes(LUNES_9, ["Clase de Derecho", "×"], { respuesta: r("tests/fixtures/respuesta-backend-v1.json"), status: 200, retraso: 1, backend });
    // Fase 4j: la ventana incluye la cuadrícula del mes fijo (26 oct – 6 dic) y los 3 días siguientes.
    expect(s.http).toEqual([{ url: backend.url + "?desde=2026-10-19&hasta=2027-01-06", cabeceras: "Authorization: Bearer " + TOKEN_PRUEBA + "\nAccept: application/json\n" }]);
    const t = s.textosIniciales;
    expect(t).toContain("Sync 10:00");
    expect(t).toContain("Calendario UTM — solo lectura");
    expect(t).not.toContain(TEXTOS.aviso);
    expect(t).toContain("Semana de exámenes");
    expect(t).toContain("Clase de Derecho Procesal…"); // Fase 4l: fila del panel de hoy (una línea, 27 car.)
    expect(t.some((x) => x.startsWith("[F]"))).toBe(false);
    expect(s.pasos[0]!.acciones).toEqual([["evento.abrir", 1]]);
    expect(s.pasos[0]!.textos).toContain("Tema: recursos & plazos. Llevar el código.");
    expect(s.pasos[0]!.textos).toContain("Docente Ficticio, estudiante.inventada");
    expect(s.pasos[1]!.acciones.at(-1)).toEqual(["evento.cerrar", 0]);
    expect(s.nodos).toBeLessThanOrEqual(420); // Fase 4j: mes fijo siempre montado
  }, 60000);

  test("con backend 401: ficticios y «Token rechazado» en el pie", () => {
    const s = arnes(LUNES_9, [], { respuesta: null, status: 401, retraso: 0, backend });
    expect(s.http.length).toBe(1);
    expect(s.textosIniciales).toContain("Token rechazado");
    expect(s.textosIniciales).toContain(TEXTOS.aviso);
  }, 60000);
});

describe("sin secretos (encargo Fase 5)", () => {
  test("ni el código, ni la documentación, ni las fixtures llevan credenciales de Google o del backend", () => {
    const archivos: string[] = [];
    const recorrer = (d: string) => {
      for (const n of readdirSync(d)) {
        const p = join(d, n);
        if (statSync(p).isDirectory()) recorrer(p);
        else if (/\.(js|ts|tsx|json|md)$/.test(n)) archivos.push(p);
      }
    };
    for (const d of ["backend", "src", "app", "docs", "tests", "perfiles"]) recorrer(r(d));
    recorrer(r("nativo"));
    expect(archivos.length).toBeGreaterThan(20);
    for (const p of archivos) {
      const s = readFileSync(p, "utf8");
      expect(s).not.toMatch(/GOCSPX-[A-Za-z0-9_-]{10,}/); // client secret de Google
      expect(s).not.toMatch(/\b1\/\/0[A-Za-z0-9_-]{20,}/); // refresh token de Google
      expect(s).not.toMatch(/\bya29\.[A-Za-z0-9_-]{20,}/); // access token de Google
      expect(s).not.toMatch(/"client_secret"\s*:\s*"[^"]+"/);
      expect(s).not.toMatch(/"refresh_token"\s*:\s*"[^"]+"/);
    }
    // El .pocket no lleva configuración de backend: la publica el host en tiempo de ejecución.
    const js = readFileSync(r("dist/ipad2-ios9-dev/calendario.pocket")).toString("latin1");
    expect(js).toContain("__CALENDARIO_BACKEND");
    expect(js).not.toContain(TOKEN_PRUEBA);
    expect(js).not.toContain("backend.ejemplo.invalid");
  });
});
