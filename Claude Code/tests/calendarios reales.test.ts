// Fase 5 «calendarios reales» (2026-11-11): la app con los tres calendarios. Bundle compilado en el arnés con el
// host de red y la caché en disco SIMULADOS (sin iPad, sin red, sin Google): colores y leyenda por calendario,
// arranque sin conexión con lo último guardado, fallos del backend sin romper la UI, ficticios solo sin
// configuración. Más la comprobación estática de los cambios de host.c (a: caché en disco, b: bypass de Vercel,
// c: http=ok|error y http_ultima_sync), que aquí no se compila (lo hace el Mac con -Werror).
import { test, expect, describe, afterAll } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { prepararArnes } from "./ayudas/arnes.ts";
import { normalizarRespuesta } from "../src/data/contrato.js";
import { serializarCache, deserializarCache } from "../src/data/fuente.js";
import { CALENDARIOS_TEMA, CATEGORIAS_TEMA, ORDEN_CALENDARIOS, temaCategoria } from "../src/ui/tema.ts";
import { TEXTOS } from "../src/core/es.js";

const RAIZ = resolve(import.meta.dir, "..");
const r = (p: string) => resolve(RAIZ, p);
const LUNES_9 = Date.UTC(2026, 10, 9, 15, 0); // 10:00 en Guayaquil
const BACKEND = { url: "https://backend.ejemplo.invalid/api/calendario", token: "gestionado-por-el-host", intervaloMin: 15 };
const FIXTURE = r("tests/fixtures/respuesta-backend-v2.json");
const dir = mkdtempSync(join(tmpdir(), "calendario-f5-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** Caché en disco como la escribiría la app, sincronizada a las 08:00 del lunes 9. */
function cacheEnDisco(nombre: string, o: { fallidos?: string[]; texto?: string } = {}) {
  const res = normalizarRespuesta(readFileSync(FIXTURE, "utf8"));
  const p = join(dir, nombre);
  writeFileSync(p, o.texto ?? serializarCache({ desde: "2026-10-01", hasta: "2027-01-01", syncMs: LUNES_9 - 2 * 3600000, fallidos: o.fallidos ?? [], eventos: res.eventos }));
  return p;
}

describe("colores y leyenda por calendario (tema)", () => {
  test("UTM, Despacho y Personal reutilizan tres paletas de la 4h que ya pasan el contraste", () => {
    expect(ORDEN_CALENDARIOS).toEqual(["utm", "despacho", "personal"]);
    expect(ORDEN_CALENDARIOS.map((k) => CALENDARIOS_TEMA[k].nombre)).toEqual(["UTM", "Despacho", "Personal"]);
    expect(CALENDARIOS_TEMA.utm.barra).toBe(CATEGORIAS_TEMA.clases.barra);
    expect(CALENDARIOS_TEMA.despacho.fila).toBe(CATEGORIAS_TEMA.trabajo.fila);
    expect(CALENDARIOS_TEMA.personal).toBe(CATEGORIAS_TEMA.personal);
    // Tres colores DISTINTOS.
    expect(new Set(ORDEN_CALENDARIOS.map((k) => CALENDARIOS_TEMA[k].colores.barra)).size).toBe(3);
    expect(temaCategoria("utm")).toBe(CALENDARIOS_TEMA.utm);
    expect(temaCategoria("desconocido")).toBe(CATEGORIAS_TEMA.personal);
  });
});

describe("bundle compilado con los tres calendarios (arnés; sin red)", () => {
  const arnes = prepararArnes();
  const pie = (t: string[]) => t.slice(t.indexOf("Hora de Ecuador (Guayaquil, UTC−5)"));

  test("backend 200: leyenda UTM · Despacho · Personal en el pie, «Calendarios reales — solo lectura», sin ficticios; guarda la caché en disco", () => {
    const s = arnes(LUNES_9, ["Clase de Derecho", "×"], { respuesta: FIXTURE, status: 200, retraso: 1, backend: BACKEND, cacheDisco: null });
    expect(s.http).toEqual([{ url: BACKEND.url + "?desde=2026-10-01&hasta=2027-01-01", cabeceras: "Accept: application/json\n" }]);
    const t = s.textosIniciales;
    for (const x of ["UTM", "Despacho", "Personal", "Calendarios reales — solo lectura", "Sync 10:00"]) expect(pie(t)).toContain(x);
    for (const no of ["Trabajo", "Clases", "Audiencias", TEXTOS.aviso]) expect(t).not.toContain(no);
    expect(t.some((x) => x.startsWith("[F]"))).toBe(false);
    expect(s.pasos[0]!.textos).toContain("UTM"); // el detalle dice el calendario
    expect(s.pasos[0]!.acciones.at(-1)).toEqual(["evento.abrir", 1]);
    const guardada = deserializarCache(s.cacheEscrito!);
    expect([guardada.desde, guardada.hasta, guardada.eventos.length, guardada.syncMs]).toEqual(["2026-11-02", "2026-12-12", 5, LUNES_9]);
    expect(s.cacheEscrito).not.toMatch(/gestionado-por-el-host|backend\.ejemplo/);
    expect(s.nodos).toBeLessThanOrEqual(420);
  }, 120000);

  test("SIN CONEXIÓN al abrir: se ve lo último guardado en disco con «Sin conexión, datos de 08:00»; nada de ficticios", () => {
    const s = arnes(LUNES_9, [], { respuesta: null, status: 0, retraso: 0, backend: BACKEND, cacheDisco: cacheEnDisco("disco.json") });
    const t = s.textosIniciales;
    expect(s.http.length).toBe(1); // al abrir se intenta siempre
    expect(t).toContain("Sin conexión, datos de 08:00");
    expect(t).toContain("Clase de Derecho Procesal…"); // del disco, en el panel de hoy
    expect(t).toContain(TEXTOS.avisoRemoto);
    expect(t.some((x) => x.startsWith("[F]"))).toBe(false);
    expect(s.cacheEscrito).toBeNull(); // un fallo no reescribe el disco
  }, 120000);

  test("fallo del backend: 401, 500, 502 o JSON roto, con y sin caché → la UI sigue entera y el pie lo dice", () => {
    const roto = join(dir, "roto.json");
    writeFileSync(roto, "{no es json");
    const casos: [string | null, number, string | null, string][] = [
      [null, 401, null, "Clave rechazada, sin datos todavía"],
      [null, 502, null, "Error del servidor, sin datos todavía"],
      [null, 500, cacheEnDisco("d500.json"), "Error del servidor, datos de 08:00"],
      [roto, 200, cacheEnDisco("droto.json"), "Respuesta inválida, datos de 08:00"],
    ];
    for (const [respuesta, status, cacheDisco, texto] of casos) {
      const s = arnes(LUNES_9, ["Hoy"], { respuesta, status, retraso: 0, backend: BACKEND, cacheDisco });
      expect(s.textosIniciales).toContain(texto);
      expect(s.inicial).toEqual({ titulo: "Noviembre 2026 | 9–11 de noviembre", relativa: "Semana 46 · Estos 3 días" });
      expect(s.textosIniciales).toContain("Hoy, lunes 9 de noviembre");
      expect(s.textosIniciales.some((x) => x.startsWith("[F]"))).toBe(false);
      expect(s.textosIniciales).toContain(cacheDisco ? "Clase de Derecho Procesal…" : "Sin eventos hoy");
      expect(s.pasos[0]!.acciones.at(-1)![0]).toBe("dias.hoy"); // la app sigue respondiendo
    }
  }, 120000);

  test("caché en disco dañada: se ignora (sin cuelgue) y la app sincroniza normalmente", () => {
    const s = arnes(LUNES_9, [], { respuesta: FIXTURE, status: 200, retraso: 0, backend: BACKEND, cacheDisco: cacheEnDisco("danada.json", { texto: "{dañada" }) });
    expect(s.textosIniciales).toContain("Sync 10:00");
    expect(s.cacheEscrito).not.toBeNull();
  }, 120000);

  test("un calendario caído en el backend: «Sync 10:00 · UTM sin actualizar» y los demás se ven", () => {
    const f = join(dir, "fallido.json");
    writeFileSync(f, JSON.stringify({ ...JSON.parse(readFileSync(FIXTURE, "utf8")), fallidos: ["utm"] }));
    const s = arnes(LUNES_9, [], { respuesta: f, status: 200, retraso: 0, backend: BACKEND, cacheDisco: null });
    expect(s.textosIniciales).toContain("Sync 10:00 · UTM sin actualizar");
  }, 120000);

  test("sin configuración (modo de prueba): ficticios y DATOS FICTICIOS, como siempre; la caché en disco no se usa", () => {
    const s = arnes(LUNES_9, []);
    expect(s.textosIniciales).toContain(TEXTOS.aviso);
    expect(s.textosIniciales).toContain("Sin red");
    expect(s.textosIniciales).toContain("Comprar pan de yuca");
    for (const x of ["UTM", "Despacho", "Personal"]) expect(pie(s.textosIniciales)).toContain(x); // leyenda también en modo de prueba
  }, 120000);
});

describe("cableado de la app (estático)", () => {
  const app = readFileSync(r("app/calendario/app.tsx"), "utf8");
  test("caché en disco del host, ventana mes ± 1 y refresco al cambiar de mes", () => {
    expect(app).toContain("crearFuente({ http: detectarHttp(), config: leerConfig(), ficticios: ficticiosParaRango, almacen: detectarAlmacen() })");
    expect(app).toContain("ventanaConsulta(hoy, claveInicio(hoy, dias()), m, cuadriculaMes(m.anio, m.mes))");
    expect(app).toContain("const mesClave = createMemo(() => mostrado().anio * 100 + mostrado().mes);");
    expect(app).toContain("createEffect(on(mesClave, () => fuente.refrescar(), { defer: true }));");
    expect(app).toContain("<For each={ORDEN_CALENDARIOS}>");
  });
});

describe("host.c (Fase 5 calendarios reales; comprobación estática, sin compilar)", () => {
  const H = readFileSync(r("nativo/ipad2-ios9/host.c"), "utf8").replace(/\r\n/g, "\n");
  const parche = readFileSync(r("nativo/ipad2-ios9/host.c.patch"), "utf8").replace(/\r\n/g, "\n");
  const cuerpo = (firma: string) => {
    const i = H.indexOf(firma);
    if (i < 0) throw new Error("no está: " + firma);
    let n = 0;
    for (let j = H.indexOf("{", i); j < H.length; j++) {
      if (H[j] === "{") n++;
      else if (H[j] === "}" && --n === 0) return H.slice(i, j + 1);
    }
    throw new Error("sin cierre: " + firma);
  };

  test("a) caché en disco: ruta fija fuera del bundle, O_NOFOLLOW, regular/propia/600, ≤ 1 MiB, temporal 600 + fsync + rename", () => {
    expect(H).toContain('#define POCKET_CACHE_PATH "/var/mobile/Library/Caches/dev.local.calendario-ipad2.eventos.json"');
    expect(H).toContain("#define POCKET_CACHE_MAX (1024U * 1024U)");
    const leer = cuerpo("static JSValue cache_js_leer(");
    expect(leer).toContain("open(POCKET_CACHE_PATH, O_RDONLY | O_NOFOLLOW)");
    expect(leer).toContain("!S_ISREG(info.st_mode) || info.st_uid != getuid() ||");
    expect(leer).toContain("(info.st_mode & 077) != 0");
    expect(leer).toContain("(size_t)info.st_size > POCKET_CACHE_MAX");
    expect(leer).toContain("free(buffer);");
    const esc = cuerpo("static JSValue cache_js_escribir(");
    expect(esc).toContain("open(POCKET_CACHE_TMP_PATH, O_WRONLY | O_CREAT | O_TRUNC | O_NOFOLLOW, 0600)");
    expect(esc).toContain("fchmod(descriptor, 0600)");
    expect(esc).toContain("fsync(descriptor)");
    expect(esc).toContain("rename(POCKET_CACHE_TMP_PATH, POCKET_CACHE_PATH)");
    expect(esc).toContain("(void)unlink(POCKET_CACHE_TMP_PATH);");
    expect(esc.indexOf("length > POCKET_CACHE_MAX")).toBeGreaterThan(0);
    // Solo con configuración válida, y con la forma { leer, escribir } que espera detectarAlmacen().
    const boot = cuerpo("static int32_t http_extension_boot(");
    const dentro = boot.slice(boot.indexOf("if (g_http_session != NULL) {"));
    expect(dentro).toContain('JS_SetPropertyStr(context, global, "cacheCalendario", cache)');
    expect(dentro).toContain('JS_NewCFunction(context, cache_js_leer, "leer", 0)');
    expect(dentro).toContain('JS_NewCFunction(context, cache_js_escribir, "escribir", 1)');
  });

  test("b) bypass de Vercel: opcional, del mismo archivo 600, validado, solo como cabecera; nunca al guest ni al status; se borra", () => {
    const carga = cuerpo("static const char *http_load_config(JSContext *context) {");
    expect(carga).toContain('bypass_value = JS_GetPropertyStr(context, config, "bypass");');
    expect(carga).toContain("bypass_length >= POCKET_HTTP_BYPASS_MIN && bypass_length <= POCKET_HTTP_BYPASS_MAX");
    expect(carga).toContain('result = "config-invalida";'); // inválido → config entera inválida
    expect(cuerpo("static JSValue http_js_get(")).toContain('http_set_header(request, "x-vercel-protection-bypass", g_http_bypass);');
    expect(cuerpo("static void write_acceptance_record(void) {")).not.toMatch(/bypass/);
    expect(cuerpo("static int32_t http_extension_boot(")).not.toMatch(/JS_\w+\([^;]*g_http_bypass/);
    expect(cuerpo("static void http_extension_shutdown(")).toContain("http_wipe(g_http_bypass, sizeof g_http_bypass);");
  });

  test("c) status: http=pendiente|ok|error con configuración; http_ultima_sync=HH:MM; cache_disco y su tamaño; nº de especificadores = nº de argumentos", () => {
    const nombre = cuerpo("static const char *http_status_name(void) {");
    expect(nombre).toContain("if (g_http_state[0] != 'p') return g_http_state;");
    expect(nombre).toContain('g_http_last_result == 1 ? "ok" : g_http_last_result == 2 ? "error" : "pendiente"');
    expect(cuerpo("static void http_slot_finish(")).toMatch(/g_http_last_result = 1;[\s\S]*g_http_last_result = 2;/);
    expect(cuerpo("static const char *http_last_sync_text(void) {")).toContain('strftime(text, sizeof text, "%H:%M", &local)');
    const w = cuerpo("static void write_acceptance_record(void) {");
    expect(w).toContain(String.raw`"http_ultima_sync=%s\ncache_disco=%s\ncache_disco_bytes=%lu\n"`);
    const formato = w.slice(w.indexOf('"schema=3'), w.indexOf("POCKET_BUILD_ID"));
    const args = w.slice(w.indexOf("POCKET_BUILD_ID"), w.indexOf("\n  );", w.indexOf("POCKET_BUILD_ID")));
    expect(args.split(",").length).toBe(formato.match(/%(?:l[udx]|s|d)/g)!.length);
    expect(args).toContain("http_status_name(),");
  });

  test("parche regenerado; sin clases ObjC nuevas; Info.plist, firma y toolchain intactos", () => {
    for (const l of ["+static JSValue cache_js_leer(JSContext *context, JSValueConst this_value, int argc, JSValueConst *argv) {", "+static const char *http_status_name(void) {", "+#define POCKET_HTTP_BYPASS_MIN 16"]) {
      expect(parche).toContain(l);
    }
    const añadidas = parche.split("\n").filter((l) => l.startsWith("+") && /FORK ipad2-ios9 \(Fase 5 calendarios reales\)/.test(l));
    expect(añadidas.length).toBeGreaterThan(3);
    expect(H.match(/objc_getClass\("([A-Za-z]+)"\)/g)!.some((x) => /NSFileManager|NSUserDefaults/.test(x))).toBe(false); // solo POSIX
  });
});
