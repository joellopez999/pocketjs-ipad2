// Cierre inesperado N4g (2026-11-09): SIGSEGV KERN_INVALID_ADDRESS at 0x00000001 en el hilo principal.
// Evidencia REAL en «Evidencia cierre N4g/». Diagnóstico (Resultado.md, «Cierre inesperado N4g»):
//   - la pila es CADisplayLink (QuartzCore) → host → render GL → GLEngine → IMGSGX543GLDriver →
//     libGPUSupportMercury, que escribe en 0x1. Esa es la firma con que iOS MATA a una app que envía trabajo
//     OpenGL ES estando en segundo plano (gpus_ReturnNotPermittedKillClient). No es un fallo de JS ni de toque;
//   - el crash hermano de las 06:31 es del proceso 945, que era N4e2: una app SIN selector «Mes» ni
//     ningún onPress (action_sequence=0). Cerrar el calendario no puede ser la causa;
//   - el host.c de N4g no registraba applicationWillResignActive: ni applicationDidEnterBackground:, así
//     que el CADisplayLink seguía llamando a pocket_tick y a GL al pulsar Inicio o bloquear el iPad.
// Corrección de HOST AUTORIZADA por Joel (2026-11-09): al perder el primer plano se pausa el CADisplayLink
// y se hace glFinish; pocket_tick no hace nada fuera del primer plano; el status informa lifecycle y
// lifecycle_pauses. Aquí no hay compilador C: se comprueba la estructura del parche (la compilación con
// -Werror es «runtime-sintaxis» en el Mac) y, con el arnés, que los paneles flotantes son estables.
import { test, expect, describe } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { prepararArnes } from "./ayudas/arnes.ts";

const RAIZ = resolve(import.meta.dir, "..");
const r = (p: string) => resolve(RAIZ, p);
const EV = "Evidencia cierre N4g/";
const LUNES_9 = Date.UTC(2026, 10, 9, 15, 0);

/** Marcos del hilo 0 de un .ips: [n, imagen, desplazamiento]. */
function hilo0(texto: string): [number, string, number][] {
  const bloque = texto.split("Thread 0 Crashed:")[1]!.split("\n\n")[0]!;
  return [...bloque.matchAll(/^(\d+)\s+(\S+)\s+0x[0-9a-f]+ 0x[0-9a-f]+ \+ (\d+)/gm)].map((m) => [Number(m[1]), m[2]!, Number(m[3])]);
}

describe("evidencia del cierre N4g (sin dispositivo)", () => {
  const n4g = readFileSync(r(EV + "Crash PocketJSiPad2 2026-11-09 122330.ips"), "utf8");
  const previo = readFileSync(r(EV + "Crash PocketJSiPad2 2026-11-09 063127.ips"), "utf8");

  test("los dos crashes: misma excepción en 0x1 dentro del driver GL, llamado desde el render de un tick de CADisplayLink", () => {
    for (const t of [n4g, previo]) {
      expect(t).toContain("Exception Type:  EXC_BAD_ACCESS (SIGSEGV)");
      expect(t).toContain("KERN_INVALID_ADDRESS at 0x00000001");
      expect(t).toContain("Triggered by Thread:  0");
      expect(t).toMatch(/r0: 0x00000001\s+r1: 0xdeadbeef/);
      const m = hilo0(t);
      expect(m.slice(0, 4).map((x) => x[1])).toEqual(["libGPUSupportMercury.dylib", "libGPUSupportMercury.dylib", "IMGSGX543GLDriver", "GLEngine"]);
      expect(m.slice(0, 2).map((x) => x[2])).toEqual([4834, 7622]);
      expect(m[4]![1]).toBe("PocketJSiPad2");
      // marcos 16–17: QuartzCore (despacho del CADisplayLink), no UIKit touches*
      expect(m.slice(16, 18).map((x) => x[1])).toEqual(["QuartzCore", "QuartzCore"]);
      expect(m.some((x) => x[1] === "UIKit" && x[0] < 16)).toBe(false);
    }
    const propios = (t: string) => hilo0(t).filter((x) => x[1] === "PocketJSiPad2").map((x) => x[2]);
    expect(propios(n4g)).toEqual(propios(previo)); // mismo código nativo, otra app embebida
    expect(propios(n4g).slice(0, 6)).toEqual([91792, 41972, 104612, 195808, 193920, 218720]);
  });

  test("el crash de las 06:31 es del proceso 945 = N4e2, que no tenía selector «Mes» ni acciones: cerrar el calendario no es la causa", () => {
    expect(previo).toContain("Process:             PocketJSiPad2 [945]");
    const st = readFileSync(r("Evidencia toques sin efecto/pocketjs.status.0536.txt"), "utf8");
    expect(st).toContain("pid=945");
    expect(st).toContain("js_bytes=199495"); // bundle de N4e2 (4i pesa 262547)
    expect(st).toContain("action_sequence=0");
  });

  test("el crash de las 12:23 (N4g): status 2 s antes sin error, a ~60 fps, última acción calendario.cerrar", () => {
    expect(n4g).toContain("Process:             PocketJSiPad2 [232]");
    const st = readFileSync(r(EV + "pocketjs.status 2026-11-09 1223.txt"), "utf8");
    for (const l of ["pid=232", "state=running", "error=\n", "js_bytes=262547", "action_name=calendario.cerrar", "action_sequence=6", "renderer=gles1", "clock=displaylink"]) expect(st).toContain(l);
  });

});

/** Cuerpo de una función C de host.c (desde su firma hasta la primera «}» en columna 0). */
function cuerpo(h: string, firma: string): string {
  const i = h.indexOf(firma);
  expect(i).toBeGreaterThanOrEqual(0);
  return h.slice(i, h.indexOf("\n}\n", i) + 3);
}

describe("corrección N4g en host.c: sin GL fuera del primer plano (autorizada por Joel)", () => {
  const h = readFileSync(r("nativo/ipad2-ios9/host.c"), "utf8");
  const parche = readFileSync(r("nativo/ipad2-ios9/host.c.patch"), "utf8");

  test("el delegado registra los tres eventos de ciclo de vida, con la firma v@:@, además de los dos de N4g", () => {
    const d = cuerpo(h, "static Class register_delegate_class(void) {");
    for (const [sel, fn] of [
      ["application:didFinishLaunchingWithOptions:", "pocket_application_did_finish_launching_with_options"],
      ["applicationWillTerminate:", "pocket_application_will_terminate_with_application"],
      ["applicationWillResignActive:", "pocket_application_will_resign_active"],
      ["applicationDidEnterBackground:", "pocket_application_did_enter_background"],
      ["applicationDidBecomeActive:", "pocket_application_did_become_active"],
    ]) {
      expect(d).toContain(`sel_registerName("${sel}"),\n      (void (*)(void))${fn},`);
    }
    // methods_added exige TODOS: si uno falla, el delegado no se registra (no se arranca a medias).
    expect(d.match(/class_addMethod\(/g)!.length).toBe(5);
    expect(d.match(/\) &&\n    class_addMethod\(/g)!.length).toBe(4);
    expect(d.match(/"v@:@"/g)!.length).toBe(4);
  });

  test("perder el primer plano pausa el CADisplayLink, cuenta la pausa y termina el trabajo GL con el contexto propio; volver lo reanuda", () => {
    const f = cuerpo(h, "static void set_foreground(int active) {");
    expect(f).toContain("if (active == g_foreground) return;"); // resign + background seguidos: una sola pausa
    expect(f).toContain('send_void_bool(g_timer, "setPaused:", active ? NO : YES);');
    expect(f).toContain("g_lifecycle_pauses += 1;");
    expect(f).toMatch(/if \(g_gl_ready\) \{[\s\S]*send_bool_class_object\(eagl, "setCurrentContext:", g_gl_context\)\) glFinish\(\);/);
    expect(f).toContain("if (g_state == POCKET_STATE_RUNNING) write_acceptance_record();");
    expect(cuerpo(h, "static void pocket_application_will_resign_active(")).toContain("set_foreground(0);");
    expect(cuerpo(h, "static void pocket_application_did_enter_background(")).toContain("set_foreground(0);");
    expect(cuerpo(h, "static void pocket_application_did_become_active(")).toContain("set_foreground(1);");
    expect(h).toContain("static int g_foreground = 1;");
    // set_foreground se define DESPUÉS de lo que usa (C sin prototipos para estas static).
    for (const dep of ["static void send_void_bool(", "static BOOL send_bool_class_object(", "static int g_gl_ready;", "static id g_gl_context;", "static void write_acceptance_record(void) {"]) {
      expect(h.indexOf(dep)).toBeGreaterThanOrEqual(0);
      expect(h.indexOf(dep)).toBeLessThan(h.indexOf("static void set_foreground(int active) {"));
    }
  });

  test("pocket_tick no hace nada fuera del primer plano: la guarda va ANTES del arranque, del avance del guest y de present_gl", () => {
    const t = cuerpo(h, "static void pocket_tick(id self, SEL command, id timer) {");
    const guarda = t.indexOf("if (!g_foreground) {\n    return;\n  }");
    expect(guarda).toBeGreaterThan(0);
    for (const despues of ["boot_embedded_runtime()", "pocket_qjs_program_advance(", "present_gl(&submitted_us)"]) {
      expect(t.indexOf(despues)).toBeGreaterThan(guarda);
    }
  });

  test("el status informa lifecycle=active|paused y lifecycle_pauses; nº de especificadores = nº de argumentos", () => {
    const w = cuerpo(h, "static void write_acceptance_record(void) {");
    const formato = w.slice(w.indexOf('"schema=3'), w.indexOf("POCKET_BUILD_ID"));
    expect(formato).toContain(String.raw`"lifecycle=%s\nlifecycle_pauses=%lu\n"`);
    const especificadores = formato.match(/%(?:l[ud]|lx|s|d)/g)!.length;
    const args = w.slice(w.indexOf("POCKET_BUILD_ID"), w.indexOf("\n  );", w.indexOf("POCKET_BUILD_ID")));
    const nArgs = args.split(",").length; // ningún argumento lleva comas dentro
    expect(nArgs).toBe(especificadores);
    // orden: lifecycle va justo después de window_us (los campos http_* de la Fase 5 van detrás, antes de svc)
    expect(args).toMatch(/g_window_us,\n\s+g_foreground \? "active" : "paused",\n\s+g_lifecycle_pauses,\n/);
    expect(args.indexOf("g_lifecycle_pauses")).toBeLessThan(args.indexOf("POCKET_SVC_STATE_NAME()"));
    expect(w).toContain("char record[2048];"); // Fase 5 calendarios reales: 1536 → 2048 por los campos http_ultima_sync y cache_disco*
  });

  test("host.c.patch está regenerado con la corrección; sin #ifdef nuevos ni cambios fuera del host", () => {
    expect(parche).toContain("+static void set_foreground(int active) {");
    expect(parche).toContain('+      sel_registerName("applicationWillResignActive:"),');
    expect(parche).toContain("+  if (!g_foreground) {");
    const añadidas = parche.split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++"));
    expect(añadidas.some((l) => /^\+\s*#\s*if/.test(l) && /lifecycle|foreground/i.test(l))).toBe(false);
    expect(readFileSync(r("nativo/ipad2-ios9/runtime.c"), "utf8")).not.toContain("g_foreground");
  });
});

describe("regresión e2e: abrir y cerrar paneles flotantes repetidas veces (bundle compilado, arnés)", () => {
  const arnes = prepararArnes();
  // Fase 4j: el selector «Mes» flotante (el que se cerraba en N4g) ya no existe; el mes es fijo en el panel.
  // Se conserva el estrés de cierre del detalle y se añade el de hojear el mes fijo (rehace 42 celdas).

  test("mes fijo: 10 ciclos de » y « sin nodos huérfanos; vuelve siempre a la vista base", () => {
    const s = arnes(LUNES_9, Array.from({ length: 10 }, () => ["»", "«"]).flat());
    const base = s.pasos[1]!.nodos;
    for (let i = 0; i < s.pasos.length; i++) {
      const p = s.pasos[i]!;
      expect(p.acciones.at(-1)![0]).toBe(i % 2 === 0 ? "calendario.mes_siguiente" : "calendario.mes_anterior");
      if (i % 2 === 1) {
        expect(p.nodos).toBe(base); // de vuelta en noviembre: ningún nodo huérfano acumulado
        expect(p.textos).toEqual(s.textosIniciales);
      }
      expect(p.textos).not.toContain("Toca fuera para cerrar");
    }
    expect(s.pasos.at(-1)!.acciones.length).toBe(20);
    expect(s.pasos.at(-1)!.titulo).toBe("Noviembre 2026 | 9–11 de noviembre");
  }, 120000);

  test("detalle de evento: 10 ciclos cerrando con × y con el velo; vuelve siempre a la vista base", () => {
    const ciclo = ["Reunión de equipo", "×", "Reunión de equipo", "Toca fuera para cerrar"];
    const s = arnes(LUNES_9, Array.from({ length: 10 }, () => ciclo).flat());
    const base = s.pasos[1]!.nodos;
    for (let i = 0; i < s.pasos.length; i++) {
      const p = s.pasos[i]!;
      expect(p.acciones.at(-1)).toEqual(i % 2 === 1 ? ["evento.cerrar", 0] : ["evento.abrir", 1]);
      if (i % 2 === 1) {
        expect(p.nodos).toBe(base);
        expect(p.textos).toEqual(s.textosIniciales);
      }
    }
  }, 120000);

  test("mes y detalle alternados: » → detalle → cerrar → « → elegir día; nunca dos paneles flotantes", () => {
    // Fase 4l: el evento se toca en el panel del día actual (antes, «Taller de español» en los días siguientes).
    const s = arnes(LUNES_9, ["»", "Comprar pan de yuca", "Toca fuera para cerrar", "«", "^20", "Reunión de equipo", "×"]); // Fase 4l: fila del panel de hoy
    for (const p of s.pasos) expect(p.textos.filter((t) => t === "Toca fuera para cerrar").length).toBeLessThanOrEqual(1);
    expect(s.pasos.at(-1)!.acciones.map((a) => a[0])).toEqual(["calendario.mes_siguiente", "evento.abrir", "evento.cerrar", "calendario.mes_anterior", "calendario.elegir", "evento.abrir", "evento.cerrar"]);
    expect(s.pasos[4]!.titulo).toBe("Noviembre 2026 | 20–22 de noviembre");
  }, 120000);
});
