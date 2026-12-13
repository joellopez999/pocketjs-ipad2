// Red host Fase 5 (2026-11-09): puente HTTP(S) de solo lectura en nativo/ipad2-ios9/host.c.
// Aquí no hay compilador C ni red: se comprueba la ESTRUCTURA del código del host (como en cierre-n4g), el
// plan de compilación del Mac, la coherencia host ↔ guest (la query que arma fuente.js cabe en la lista
// permitida del host; el marcador de token pasa leerConfig) y el comportamiento del guest frente a las
// respuestas que el host puede dar (status 0, 401, 502, handle desconocido). La compilación real con
// -Wall -Wextra -Werror es «runtime-sintaxis», el primer paso del plan en el Mac.
import { test, expect, describe } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { planDeComandos } from "../nativo/herramientas/ipad2-ios9.ts";
import { crearFuente, leerConfig } from "../src/data/fuente.js";
import { ventanaConsulta, urlConsulta } from "../src/data/contrato.js";
import { ficticiosParaRango } from "../src/data/ficticios.js";
import { TEXTOS } from "../src/core/es.js";
import { claveDeNumero, numeroDeClave } from "../src/core/civil.js";
import { prepararArnes } from "./ayudas/arnes.ts";

const RAIZ = resolve(import.meta.dir, "..");
const r = (p: string) => resolve(RAIZ, p);
const H = readFileSync(r("nativo/ipad2-ios9/host.c"), "utf8");
const PARCHE = readFileSync(r("nativo/ipad2-ios9/host.c.patch"), "utf8");
const TC = JSON.parse(readFileSync(r("perfiles/ipad2-ios9-dev/toolchain.json"), "utf8"));
const LUNES_9 = Date.UTC(2026, 10, 9, 15, 0);

/** Cuerpo de una función C de host.c (desde su firma hasta la primera «}» en columna 0). */
function cuerpo(firma: string): string {
  const i = H.indexOf(firma);
  if (i < 0) throw new Error("no está: " + firma);
  return H.slice(i, H.indexOf("\n}\n", i) + 3);
}
const define = (n: string) => new RegExp(`#define ${n} (.+)`).exec(H)?.[1]?.trim();

describe("extensión nativa del upstream: así llega `http` al guest sin tocar upstream/", () => {
  test("host.c exporta pocket_native_extension_v1 con la tabla V1 completa en el orden del encabezado", () => {
    const hdr = readFileSync(r("upstream/pocketjs/programs/native/runtime/include/pocket_native_extension.h"), "utf8").replace(/\r\n/g, "\n");
    const v1 = hdr.slice(hdr.indexOf("typedef struct PocketNativeExtensionV1 {"), hdr.indexOf("} PocketNativeExtensionV1;"));
    // Campos del struct: sangría de 4 espacios (los parámetros de los punteros a función van a 8).
    const campos = [...v1.matchAll(/^ {4}(?:uint32_t|int32_t|void) \(?\*?([a-z_]+)\)?[;(]/gm)].map((m) => m[1]);
    expect(campos).toEqual(["abi_version", "struct_size", "flags", "boot", "shutdown", "before_guest", "after_guest", "resize", "render"]);
    const ini = H.indexOf("static const PocketNativeExtensionV1 g_http_extension = {");
    const tabla = H.slice(ini, H.indexOf("\n};", ini));
    const valores = tabla.slice(tabla.indexOf("{") + 1).split(",").map((x) => x.trim()).filter(Boolean);
    expect(valores).toEqual(["POCKET_NATIVE_EXTENSION_ABI_V1", "(uint32_t)sizeof(PocketNativeExtensionV1)", "0", "http_extension_boot", "http_extension_shutdown", "NULL", "NULL", "NULL", "NULL"]);
    expect(cuerpo("const PocketNativeExtensionV1 *pocket_native_extension_v1(void) {")).toContain("return &g_http_extension;");
    expect(H).toContain('#include "quickjs.h"');
    expect(H).toContain('#include "pocket_native_extension.h"');
  });

  test("el programa QuickJS del upstream llama a boot tras instalar ui.__reportAppAction, y a shutdown al cerrar", () => {
    const prog = readFileSync(r("upstream/pocketjs/programs/native/quickjs/pocket_qjs_program.c"), "utf8").replace(/\r\n/g, "\n");
    const init = prog.indexOf('"__reportAppAction"');
    const boot = prog.indexOf("candidate->boot(s->context");
    expect(init).toBeGreaterThan(0);
    expect(boot).toBeGreaterThan(init);
    expect(prog).toContain("if (s->native_extension && s->native_extension->shutdown) s->native_extension->shutdown(s->native_gl_current);");
    // render/before_guest/after_guest NULL: el upstream comprueba el puntero antes de llamar.
    expect(prog).toContain("if (s->native_extension && s->native_extension->render) {");
    expect(prog).toContain("s->native_extension && s->native_extension->before_guest &&");
  });

  test("plan del Mac: núcleo Rust sin el proveedor nulo, qjs-program con POCKET_RUNTIME_EXTENSION y quickjs.h visible para host.c", () => {
    const pasos = planDeComandos(TC, { features: { "text.glyphs.baked": true }, hostAbi: 12, offline: false });
    const paso = (id: string) => pasos.find((p) => p.id === id)!.cmd;
    const rust = paso("rust-core");
    expect(rust[rust.indexOf("--features") + 1]).toBe("gles1");
    expect(rust).toContain("--no-default-features");
    expect(rust.join(" ")).not.toContain("standalone-extension-provider");
    expect(paso("qjs-program")).toContain("-DPOCKET_RUNTIME_EXTENSION");
    for (const id of ["runtime", "runtime-sintaxis"]) {
      const c = paso(id);
      expect(c[c.indexOf("-isystem") + 1]).toBe("$QUICKJS/libquickjs-sys/embed/quickjs");
      expect(c).toContain("-Werror");
    }
    const cargo = readFileSync(r("upstream/pocketjs/programs/native/runtime/src/lib.rs"), "utf8").replace(/\r\n/g, "\n");
    expect(cargo).toContain('#[cfg(feature = "standalone-extension-provider")]\n#[no_mangle]\npub extern "C" fn pocket_native_extension_v1()');
  });
});

describe("solo GET HTTPS a UN origen, TLS 1.2, sin redirecciones, sin cookies, 512 KiB, asíncrono", () => {
  test("sesión efímera: TLS ≥ 1.2, 30 s / 35 s, sin cookies ni caché, delegado en la cola PRINCIPAL", () => {
    const s = cuerpo("static int http_create_session(void) {");
    expect(s).toContain('send_id((id)configuration_class, "ephemeralSessionConfiguration")');
    expect(s).toContain('"setTLSMinimumSupportedProtocol:", POCKET_HTTP_TLS12');
    expect(define("POCKET_HTTP_TLS12")).toBe("8 /* kTLSProtocol12 de Security/SecureTransport.h */");
    expect(define("POCKET_HTTP_TIMEOUT_REQUEST")).toBe("30.0");
    expect(define("POCKET_HTTP_TIMEOUT_RESOURCE")).toBe("35.0");
    expect(s).toContain('send_void_bool(configuration, "setHTTPShouldSetCookies:", NO);');
    expect(s).toContain('"setHTTPCookieAcceptPolicy:", 1UL');
    expect(s).toContain('send_void_object(configuration, "setURLCache:", NULL);');
    expect(s).toContain('send_id((id)queue_class, "mainQueue")');
    expect(s).toContain('"sessionWithConfiguration:delegate:delegateQueue:"');
  });

  test("solo GET: el método es fijo, las cabeceras del guest se ignoran y no hay verbos de escritura en host.c", () => {
    const g = cuerpo("static JSValue http_js_get(");
    expect(g).toContain('send_void_object(request, "setHTTPMethod:", http_string("GET"));');
    expect(g).toContain('http_set_header(request, "Authorization", g_http_authorization);');
    expect(g).toContain('http_set_header(request, "Accept", "application/json");');
    expect(g).not.toMatch(/argv\[1\]/); // las cabeceras del guest no se leen
    expect(H).not.toMatch(/"(POST|PUT|DELETE|PATCH)"/);
    expect(H).not.toMatch(/setHTTPBody|uploadTask|downloadTask/);
  });

  test("lista permitida de un solo origen: base https sin @ ? #; petición = base exacta o base + «?» + query [A-Za-z0-9-_.=&%]", () => {
    const base = cuerpo("static int http_base_valid(const char *url, size_t length) {");
    expect(base).toContain('static const char scheme[] = "https://";');
    expect(base).toContain("return authority > 0;");
    const bc = cuerpo("static int http_base_char(char c) {");
    for (const c of ["'#'", "'?'", "'@'", "'\\\\'"]) expect(bc).toContain(`c != ${c}`);
    const u = cuerpo("static int http_url_allowed(const char *url, size_t length) {");
    expect(u).toContain("bytes_equal((const uint8_t *)url, (const uint8_t *)g_http_base, g_http_base_length)");
    expect(u).toContain("if (url[g_http_base_length] != '?' || length == g_http_base_length + 1) return 0;");
    expect(u).toContain("if (!http_query_char(url[index])) return 0;");
    expect(cuerpo("static JSValue http_js_get(")).toContain("if (!http_url_allowed(url, length)) {");
    expect(define("POCKET_HTTP_URL_MAX")).toBe("1024");
    expect(define("POCKET_HTTP_BASE_MAX")).toBe("512");
  });

  test("coherencia guest ↔ host: toda URL que arma fuente.js (urlConsulta) pasa la lista permitida del host", () => {
    // Juego de caracteres de la query, leído del propio C.
    const q = cuerpo("static int http_query_char(char c) {");
    const sueltos = [...q.matchAll(/c == '(.)'/g)].map((m) => m[1]!);
    expect(sueltos.sort()).toEqual(["%", "&", "-", ".", "=", "_"].sort());
    const permitido = (ch: string) => /[A-Za-z0-9]/.test(ch) || sueltos.includes(ch);
    const base = "https://calendario.ejemplo.invalid/api/calendario";
    for (let d = -400; d <= 400; d += 37) {
      const inicio = claveDeNumero(numeroDeClave("2026-11-09") + d);
      const f = new Date(Date.UTC(2026, 10, 9) + d * 86400000);
      const mes = { anio: f.getUTCFullYear(), mes: f.getUTCMonth() + 1 };
      const url = urlConsulta(base, ventanaConsulta("2026-11-09", inicio, mes, d % 2 ? { inicio, dias: 42 } : undefined));
      expect(url.startsWith(base + "?")).toBe(true);
      expect(url.length).toBeLessThanOrEqual(1024);
      for (const ch of url.slice(base.length + 1)) expect(permitido(ch)).toBe(true);
    }
  });

  test("sin redirecciones: el delegado responde completionHandler(nil) y el 3xx llega tal cual al guest", () => {
    const red = cuerpo("static void http_will_redirect(");
    expect(red).toContain("((void (*)(void *, id))block->invoke)(block, NULL);");
    expect(cuerpo("static Class http_delegate_class(void) {")).toContain('"URLSession:task:willPerformHTTPRedirection:newRequest:completionHandler:"');
  });

  test("cuerpo ≤ 512 KiB: si se pasa se cancela y se entrega status 0 SIN bytes parciales", () => {
    expect(define("POCKET_HTTP_BODY_MAX")).toBe("(512U * 1024U)");
    const d = cuerpo("static void http_did_receive_data(");
    expect(d).toContain("if (count > POCKET_HTTP_BODY_MAX - slot->length) {");
    expect(d).toContain('send_void(task, "cancel");');
    expect(cuerpo("static void http_did_complete(")).toContain("if (error == NULL && !slot->too_large) {");
    const f = cuerpo("static void http_slot_finish(PocketHttpSlot *slot, int status) {");
    expect(f).toMatch(/if \(status == 0 && slot->body != NULL\) \{\n\s+free\(slot->body\);/);
  });

  test("poll: null mientras está pendiente; {status, body} y libera el hueco; handle desconocido → {0, \"\"}", () => {
    const p = cuerpo("static JSValue http_js_poll(");
    expect(p).toContain("if (slot != NULL && slot->state == POCKET_HTTP_PENDING) return JS_NULL;");
    expect(p).toContain('JS_SetPropertyStr(context, result, "status", JS_NewInt32(context, 0));');
    expect(p).toContain("http_slot_release(slot);");
    expect(define("POCKET_HTTP_SLOTS")).toBe("2");
  });
});

describe("token: archivo 600 fuera del bundle; nunca en status, logs ni guest", () => {
  test("ruta fija fuera del bundle y del repo; O_NOFOLLOW; archivo regular del propio usuario sin permisos de grupo/otros; ≤ 4 KiB", () => {
    expect(define("POCKET_HTTP_CONFIG_PATH")).toBe('"/var/mobile/Library/Preferences/dev.local.calendario-ipad2.backend.json"');
    const c = cuerpo("static const char *http_load_config(JSContext *context) {");
    expect(c).toContain("open(POCKET_HTTP_CONFIG_PATH, O_RDONLY | O_NOFOLLOW)");
    expect(c).toContain("!S_ISREG(info.st_mode) || info.st_uid != getuid() ||");
    expect(c).toContain("(info.st_mode & 077) != 0");
    expect(c).toContain("http_wipe(buffer, sizeof buffer);");
    expect(define("POCKET_HTTP_CONFIG_MAX")).toBe("4096");
    expect(define("POCKET_HTTP_TOKEN_MIN")).toBe("32");
  });

  test("el token solo entra en g_http_authorization; no está en el status, ni en logs, ni en el guest (recibe un marcador)", () => {
    const usos = [...H.matchAll(/g_http_authorization/g)].length;
    // declaración; snprintf al cargar (destino + sizeof); cabecera en get; 2 borrados (puntero + sizeof);
    // Fase 5 calendarios reales: + 1 borrado (puntero + sizeof) si el "bypass" del archivo no es válido.
    expect(usos).toBe(10);
    expect(cuerpo("static void write_acceptance_record(void) {")).not.toMatch(/g_http_bypass/); // nunca en el status
    expect([...H.matchAll(/g_http_bypass/g)].length).toBe(9); // declaración; copia + '\0'; cabecera (2); 2 borrados × (puntero + sizeof)
    const w = cuerpo("static void write_acceptance_record(void) {");
    expect(w).not.toMatch(/g_http_authorization|g_http_base|token/);
    expect(H).not.toMatch(/NSLog|syslog|fprintf\(stderr/);
    const boot = cuerpo("static int32_t http_extension_boot(");
    expect(boot).toContain('JS_SetPropertyStr(context, backend, "token", JS_NewString(context, POCKET_HTTP_GUEST_TOKEN))');
    expect(boot).not.toMatch(/JS_\w+\([^;]*g_http_authorization/); // solo se borra, nunca se entrega al guest
    expect(define("POCKET_HTTP_GUEST_TOKEN")).toBe('"gestionado-por-el-host"');
    // El marcador satisface leerConfig del guest (≥ 16, sin espacios): la fuente se activa sin el token real.
    expect(leerConfig({ __CALENDARIO_BACKEND: { url: "https://calendario.ejemplo.invalid/api/calendario", token: "gestionado-por-el-host", intervaloMin: 15 } })).toEqual({
      url: "https://calendario.ejemplo.invalid/api/calendario", token: "gestionado-por-el-host", intervaloMin: 15,
    });
    // Ningún archivo del repo trae un archivo de configuración con token.
    expect(PARCHE).not.toMatch(/"token"\s*:\s*"[A-Za-z0-9._~+\/=-]{32,}"/);
  });

  test("sin configuración válida: `http` existe pero no hay __CALENDARIO_BACKEND ni sesión; el status lo dice", () => {
    const boot = cuerpo("static int32_t http_extension_boot(");
    expect(boot).toContain("g_http_state = http_load_config(context);");
    expect(boot).toContain('status |= JS_SetPropertyStr(context, global, "http", http);');
    expect(boot).toMatch(/if \(g_http_session != NULL\) \{\n\s+JSValue backend = JS_NewObject\(context\);/);
    expect(boot).toContain("return 1;"); // una config mala nunca impide arrancar la app
    const c = cuerpo("static const char *http_load_config(JSContext *context) {");
    expect(c).toContain('if (descriptor < 0) return "sin-config";');
    expect(c).toContain('result = "present";');
    expect(H).toContain('static const char *g_http_state = "absent";');
  });
});

describe("segundo plano (N4h) y status", () => {
  test("al perder el primer plano se cancelan las peticiones (status 0) y get() no inicia nada hasta volver", () => {
    const f = cuerpo("static void set_foreground(int active) {");
    expect(f).toMatch(/if \(!active\) \{\n\s+g_lifecycle_pauses \+= 1;\n\s+http_suspend\(\);/);
    expect(f).toContain("glFinish();"); // N4h intacto
    const s = cuerpo("static void http_suspend(void) {");
    expect(s).toContain('send_void(slot->task, "cancel");');
    expect(s).toContain("http_slot_finish(slot, 0);");
    expect(cuerpo("static JSValue http_js_get(")).toContain("!g_foreground");
    // al volver no se dispara nada: did_become_active solo llama a set_foreground(1)
    expect(cuerpo("static void pocket_application_did_become_active(")).not.toContain("http_");
    // una respuesta tardía de una petición ya cerrada se ignora
    expect(cuerpo("static void http_did_complete(")).toContain("if (slot == NULL) return;");
  });

  test("status: http=…, contadores y tiempos; sin URL, cuerpo ni token; svc conserva su significado (svcwire)", () => {
    const w = cuerpo("static void write_acceptance_record(void) {");
    for (const campo of ["http=%s", "http_ok=%lu", "http_fallos=%lu", "http_rechazadas=%lu", "http_ultimo_status=%d", "http_ultimo_bytes=%lu", "http_ultimo_intento=%ld", "http_ultimo_exito=%ld", "lifecycle=%s", "svc=%s"]) {
      expect(w).toContain(campo);
    }
    expect(w).not.toMatch(/slot->body|g_http_slots/);
    expect(H).toContain('#define POCKET_SVC_STATE_NAME() "absent"');
  });

  test("host.c.patch regenerado con el puente; runtime.c y arranque.h sin cambios de red", () => {
    for (const l of ["+const PocketNativeExtensionV1 *pocket_native_extension_v1(void) {", "+static JSValue http_js_get(", "+#include \"quickjs.h\""]) expect(PARCHE).toContain(l);
    expect(readFileSync(r("nativo/ipad2-ios9/runtime.c"), "utf8")).not.toMatch(/http|quickjs/i);
    expect(readFileSync(r("nativo/ipad2-ios9/arranque.h"), "utf8")).not.toMatch(/http_|NSURL/);
    expect(readFileSync(r("perfiles/ipad2-ios9-dev/contrato.ts"), "utf8")).not.toContain("NSAppTransportSecurity"); // sin excepción ATS
  });
});

/** Host simulado con la SEMÁNTICA del puente de host.c (handle desconocido → {0,""}, tamaño → status 0). */
function hostComoElReal(respuesta: { status: number; body: string }) {
  let siguiente = 1;
  const pendientes = new Set<number>();
  const listos = new Map<number, { status: number; body: string }>();
  return {
    get: () => { const h = siguiente++; pendientes.add(h); return h; },
    poll: (h: number) => {
      if (pendientes.has(h)) { pendientes.delete(h); listos.set(h, respuesta); return null; }
      const r = listos.get(h);
      listos.delete(h);
      return r ?? { status: 0, body: "" };
    },
    cancel: (h: number) => { pendientes.delete(h); listos.delete(h); },
  };
}

describe("guest frente a las respuestas posibles del host (sin red)", () => {
  const config = { url: "https://calendario.ejemplo.invalid/api/calendario", token: "gestionado-por-el-host", intervaloMin: 15 };
  const ventana = () => ventanaConsulta("2026-11-09", "2026-11-09", { anio: 2026, mes: 11 });
  const estadoTras = (respuesta: { status: number; body: string }) => {
    const f = crearFuente({ http: hostComoElReal(respuesta), config, ficticios: ficticiosParaRango });
    f.tick(LUNES_9, ventana); // get
    f.tick(LUNES_9 + 16, ventana); // poll → null
    f.tick(LUNES_9 + 33, ventana); // poll → respuesta
    return f;
  };

  // Fase 5 «calendarios reales»: con configuración NUNCA hay ficticios; sin datos todavía, el calendario sale vacío.
  test("status 0 (red, TLS, timeout, cuerpo > 512 KiB, cancelada en segundo plano) → «Sin conexión, sin datos todavía», vacío", () => {
    const f = estadoTras({ status: 0, body: "" });
    expect(f.estado(LUNES_9).texto).toBe("Sin conexión, sin datos todavía");
    expect(f.estado(LUNES_9).aviso).toBe(TEXTOS.avisoRemoto);
    expect(f.eventos("2026-11-09", 1)).toEqual([]);
  });
  test("401 → «Clave rechazada»; 502 y 302 sin seguir → «Error del servidor»; nunca ficticios", () => {
    expect(estadoTras({ status: 401, body: '{"error":"clave"}' }).estado(LUNES_9).texto).toBe("Clave rechazada, sin datos todavía");
    expect(estadoTras({ status: 502, body: '{"error":"calendarios"}' }).estado(LUNES_9).texto).toBe("Error del servidor, sin datos todavía");
    const f = estadoTras({ status: 302, body: "" });
    expect(f.estado(LUNES_9).texto).toBe("Error del servidor, sin datos todavía");
    expect(f.eventos("2026-11-09", 1)).toEqual([]);
  });
  test("200 con la fixture del contrato → datos remotos con el marcador de token (el host pone el Bearer real)", () => {
    const f = estadoTras({ status: 200, body: readFileSync(r("tests/fixtures/respuesta-backend-v2.json"), "utf8") });
    expect(f.estado(LUNES_9).texto).toBe("Sync 10:00");
    expect((f.eventos("2026-11-09", 1) as unknown[]).length).toBe(5);
  });
});

describe("bundle compilado con el `http` que instala el host (arnés; sin red)", () => {
  const arnes = prepararArnes();
  test("config del host (marcador de token) + 502: el pie dice «Error del servidor…», calendario vacío (sin ficticios)", () => {
    const s = arnes(LUNES_9, [], { respuesta: null, status: 502, retraso: 0, backend: { url: "https://calendario.ejemplo.invalid/api/calendario", token: "gestionado-por-el-host", intervaloMin: 15 } });
    expect(s.http.length).toBe(1);
    expect(s.http[0]!.url).toBe("https://calendario.ejemplo.invalid/api/calendario?desde=2026-10-01&hasta=2027-01-01"); // mes mostrado ± 1 mes (Fase 5)
    expect(s.textosIniciales).toContain("Error del servidor, sin datos todavía");
    expect(s.textosIniciales).not.toContain("Datos de ejemplo");
    expect(s.textosIniciales).not.toContain(TEXTOS.aviso);
    expect(s.textosIniciales.some((t) => t.startsWith("[F]"))).toBe(false);
  }, 120000);
});
