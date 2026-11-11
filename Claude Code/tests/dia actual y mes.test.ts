// Fase 4l (2026-11-11, «Encargo dia actual y mes Fase4l.txt»; esquema aprobado en Resultado.md):
//   1. panel del DÍA ACTUAL bajo el mes (sustituye a los 3 días siguientes): 0, pocos y muchos eventos;
//   2. deslizamiento HORIZONTAL del mes fijo: izquierda = siguiente, derecha = anterior, umbral 40 px y
//      |dx| > |dy|, el toque de un día sigue funcionando, límites diciembre–enero, Hoy restablece;
//   3. giro de 180° en horizontal (opción A): comprobaciones ESTÁTICAS de host.c. Aquí no hay compilador C
//      ni iPad: que la imagen gire y que los toques acierten al voltearlo se verifica en el dispositivo.
// Sin red ni eventos reales: ficticios, fixtures ficticias y un host de red simulado (tests/ayudas).
import { test, expect, describe, afterAll } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { deslizarMes, DISENO_ESCRITORIO as D } from "../src/ui/escritorio.js";
import { prepararArnes } from "./ayudas/arnes.ts";

const RAIZ = resolve(import.meta.dir, "..");
const r = (p: string) => resolve(RAIZ, p);
const LUNES_9 = Date.UTC(2026, 10, 9, 15, 0); // lunes 9 de noviembre de 2026, 10:00 en Guayaquil
const MIERCOLES_30_DIC = Date.UTC(2026, 11, 30, 15, 0);
const ZONA = "Hora de Ecuador (Guayaquil, UTC−5)";
const backend = { url: "https://backend.ejemplo.invalid/api/calendario", token: "token-de-prueba-0123456789abcdef" };
/** Título del mes fijo: el texto que sigue al botón «. */
const tituloMes = (t: string[]) => t[t.indexOf("«") + 1];
/** Textos del panel de hoy: desde su título hasta la zona horaria. */
const panel = (t: string[]) => t.slice(t.findIndex((x) => x.startsWith("Hoy, ")), t.indexOf(ZONA));
const ultima = (p: { acciones: [string, number][] }) => p.acciones.at(-1);

describe("deslizarMes (modelo puro)", () => {
  test("|dx| > 40 y |dx| > |dy|: izquierda → +1, derecha → −1; si no, 0", () => {
    expect(D.mesUmbral).toBe(40);
    expect([deslizarMes(-41, 0), deslizarMes(41, 0), deslizarMes(-120, 30), deslizarMes(300, -299)]).toEqual([1, -1, 1, -1]);
    expect([deslizarMes(-40, 0), deslizarMes(40, 0), deslizarMes(-30, 0), deslizarMes(0, 0)]).toEqual([0, 0, 0, 0]);
    expect([deslizarMes(-60, -100), deslizarMes(60, 60), deslizarMes(-60, 60)]).toEqual([0, 0, 0]); // domina y (o empate)
    expect([deslizarMes(NaN, 0), deslizarMes(-50, NaN)]).toEqual([0, 0]);
  });
});

describe("mes deslizable sobre el bundle compilado (arnés; createGesture axis x real)", () => {
  const arnes = prepararArnes();

  test("izquierda → mes siguiente, derecha → anterior; un mes por arrastre; la vista de 3 días y el panel no se mueven", () => {
    const s = arnes(LUNES_9, ["↔12:-120", "↔12:-120", "↔12:120", "↔12:200"]);
    expect(s.pasos.map((p) => tituloMes(p.textos))).toEqual(["Diciembre 2026", "Enero 2027", "Diciembre 2026", "Noviembre 2026"]);
    expect(s.pasos.map(ultima)).toEqual([["calendario.mes_siguiente", 202612], ["calendario.mes_siguiente", 202701], ["calendario.mes_anterior", 202612], ["calendario.mes_anterior", 202611]]);
    for (const p of s.pasos) {
      expect([p.titulo, p.relativa]).toEqual(["Noviembre 2026 | 9–11 de noviembre", "Semana 46 · Estos 3 días"]);
      expect(panel(p.textos)).toEqual(panel(s.textosIniciales));
    }
    expect(s.pasos.at(-1)!.textos).toEqual(s.textosIniciales); // de vuelta: idéntica a la vista base
  }, 60000);

  test("bajo el umbral (30 px), en vertical o en diagonal dominada por y: no cambia el mes ni pulsa el día", () => {
    const s = arnes(LUNES_9, ["↔12:-30", "↔12:30", "↔12:-60:-100", "↔12:60:90", "~12:-150"]);
    for (const p of s.pasos) {
      expect(p.acciones).toEqual([]); // ni mes_* ni calendario.elegir: el arrastre (> 6 px) cancela el toque
      expect(p.textos).toEqual(s.textosIniciales);
    }
  }, 60000);

  test("tras deslizar, tocar un día sigue eligiéndolo (la vista empieza en él, el mes no salta); Hoy restablece mes y día", () => {
    const s = arnes(LUNES_9, ["↔12:-120", "^4", "↔4:-120", "↔4:-120", "Hoy"]);
    const [desliza, elegir, ene, feb, hoy] = s.pasos;
    expect(tituloMes(desliza!.textos)).toBe("Diciembre 2026");
    expect(ultima(elegir!)).toEqual(["calendario.elegir", 25]);
    expect(elegir!.titulo).toBe("Diciembre 2026 | 4–6 de diciembre");
    expect(tituloMes(elegir!.textos)).toBe("Diciembre 2026");
    expect(panel(elegir!.textos)[0]).toBe("Hoy, lunes 9 de noviembre"); // el panel de hoy no sigue a la vista
    expect([tituloMes(ene!.textos), tituloMes(feb!.textos)]).toEqual(["Enero 2027", "Febrero 2027"]);
    expect(feb!.titulo).toBe("Diciembre 2026 | 4–6 de diciembre"); // deslizar no mueve los 3 días centrales
    expect(ultima(hoy!)).toEqual(["dias.hoy", 0]);
    expect(tituloMes(hoy!.textos)).toBe("Noviembre 2026");
    expect(hoy!.textos).toEqual(s.textosIniciales);
    // Los botones « » se mantienen.
    for (const b of ["«", "»"]) expect(s.textosIniciales).toContain(b);
  }, 60000);

  test("límites diciembre–enero con hoy = 30 dic 2026: ene 2027 a la izquierda; nov 2026 a la derecha; año en el título", () => {
    const s = arnes(MIERCOLES_30_DIC, ["↔5:-150", "↔5:150", "↔5:150", "Hoy"]);
    expect(tituloMes(s.textosIniciales)).toBe("Diciembre 2026");
    expect(panel(s.textosIniciales)[0]).toBe("Hoy, miércoles 30 de diciembre");
    expect(s.pasos.map((p) => tituloMes(p.textos))).toEqual(["Enero 2027", "Diciembre 2026", "Noviembre 2026", "Diciembre 2026"]);
    expect(s.pasos.slice(0, 3).map(ultima)).toEqual([["calendario.mes_siguiente", 202701], ["calendario.mes_anterior", 202612], ["calendario.mes_anterior", 202611]]);
    expect(s.pasos[3]!.textos).toEqual(s.textosIniciales);
  }, 60000);
});

describe("panel del día actual sobre el bundle compilado: 0, pocos y muchos eventos", () => {
  const arnes = prepararArnes();
  const dir = mkdtempSync(join(tmpdir(), "calendario-4l-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  // Respuesta del contrato SIN eventos (misma ventana que la fixture «muchos»): todo ficticio.
  const vacia = join(dir, "respuesta-vacia.json");
  writeFileSync(vacia, JSON.stringify({ version: 2, zona: "America/Guayaquil", desde: "2026-10-19", hasta: "2027-01-06", generado: "2026-11-09T07:00:00-05:00", fallidos: [], avisos: 0, eventos: [] }));

  test("0 eventos: «Sin eventos hoy», sin lista ni pista", () => {
    const s = arnes(LUNES_9, [], { respuesta: vacia, status: 200, retraso: 0, backend });
    const p = panel(s.textosIniciales);
    expect(p).toEqual(["Hoy, lunes 9 de noviembre", "Sin eventos hoy", ""]); // título, vacío, pista (sin texto)
    expect(s.textosIniciales).toContain("Sync 10:00"); // vino del backend simulado, no de ficticios
  }, 60000);

  test("pocos (ficticios, 4): todas las filas a la vista, sin «Desliza»; tocar una abre el detalle", () => {
    const s = arnes(LUNES_9, ["Película de trasnoche", "×"]);
    const p = panel(s.textosIniciales);
    expect(p).toEqual(["Hoy, lunes 9 de noviembre", "…", "Película de trasnoche", "07:00", "Yoga en el parque", "09:30", "Comprar pan de yuca", "11:00", "Reunión de equipo", ""]);
    expect(ultima(s.pasos[0]!)).toEqual(["evento.abrir", 1]);
    expect(s.pasos[0]!.textos).toContain("[F] Película de trasnoche");
    expect(ultima(s.pasos[1]!)).toEqual(["evento.cerrar", 0]);
    expect(s.pasos[1]!.textos).toEqual(s.textosIniciales);
  }, 60000);

  test("muchos (14): pista «Desliza: 8 más abajo»; arrastrar la revela entera; el panel no cambia al navegar días", () => {
    const http = { respuesta: r("tests/fixtures/respuesta-muchos-v2.json"), status: 200, retraso: 0, backend };
    const s = arnes(LUNES_9, ["~Evento 03:-300", "Siguiente »", "Siguiente »", "« Anterior"], http);
    expect(panel(s.textosIniciales).at(-1)).toBe("Desliza: 8 más abajo");
    const abajo = panel(s.pasos[0]!.textos);
    expect(abajo).toContain("Evento 14");
    expect(abajo.at(-1)).toBe("");
    for (const p of s.pasos.slice(1)) expect(panel(p.textos)).toEqual(abajo); // la vista cambia; hoy (y su offset) no
    expect(s.pasos[2]!.titulo).toBe("Noviembre 2026 | 15–17 de noviembre");
    for (const p of [...s.pasos]) expect(p.nodos).toBeLessThanOrEqual(420);
    expect(s.nodos).toBeLessThanOrEqual(420);
  }, 60000);

  test("la app ya no tiene días siguientes: ni componente ni clases ni modelo", () => {
    const app = readFileSync(r("app/calendario/app.tsx"), "utf8");
    const esc = readFileSync(r("src/ui/escritorio.js"), "utf8");
    const tema = readFileSync(r("src/ui/tema.ts"), "utf8");
    for (const muerto of ["DiaSiguienteLista", "v().siguientes", "DiasSiguientes", "C.siguientes", "C.diaSiguiente"]) expect(app).not.toContain(muerto);
    expect(esc).not.toMatch(/export function diasSiguientes|siguientes:/);
    expect(tema).not.toMatch(/\bdiaSiguiente\w*:|\bsiguienteLista:|\bsiguientes:/);
    expect(app).toContain("<PanelDelDia d={() => v().hoyPanel} abrir={abrirEvento} />");
    // El gesto del mes: eje x, sin onTap (el toque del día sigue por touch-activation → onPress).
    const gesto = app.slice(app.indexOf("let nodoMes"), app.indexOf("const elegirDia"));
    expect(gesto).toContain('axis: "x"');
    expect(gesto).toContain("deslizarMes(c.dx, c.dy)");
    expect(gesto).not.toMatch(/onTap/);
    expect(app).toContain('<View debugName="MesFijo" class={C.mesPanel} ref={(n: unknown) => (nodoMes = n)}>');
  });
});

describe("giro de 180° en horizontal (host.c, opción A; comprobación estática, sin compilar)", () => {
  const host = readFileSync(r("nativo/ipad2-ios9/host.c"), "utf8");
  const upstream = readFileSync(r("upstream/pocketjs/programs/ipodtouch4/host.c"), "utf8").replace(/\r\n/g, "\n"); // checkout con CRLF
  const parche = readFileSync(r("nativo/ipad2-ios9/host.c.patch"), "utf8");
  /** Cuerpo de una función C: desde su firma hasta la primera «\n}\n». */
  const cuerpo = (src: string, firma: string) => {
    const i = src.indexOf(firma);
    if (i < 0) throw new Error("no está: " + firma);
    return src.slice(i, src.indexOf("\n}\n", i) + 3);
  };

  test("UIKit sigue sin rotar: plist solo Portrait, controlador Portrait y shouldAutorotate NO", () => {
    expect(readFileSync(r("perfiles/ipad2-ios9-dev/contrato.ts"), "utf8")).toContain('const vertical = ["UIInterfaceOrientationPortrait"];');
    expect(readFileSync(r("tools/verificar_plist.py"), "utf8")).toContain('"UISupportedInterfaceOrientations": ["UIInterfaceOrientationPortrait"],');
    expect(cuerpo(host, "static unsigned int pocket_controller_supported_orientations(")).toContain("return POCKET_INTERFACE_ORIENTATION_MASK_PORTRAIT;");
    expect(host).toMatch(/sel_registerName\("shouldAutorotate"\),\n\s+\(void \(\*\)\(void\)\)pocket_controller_no,/);
  });

  test("dos transforms: +pi/2 para LandscapeLeft (3, el de arranque) y −pi/2 para LandscapeRight (4); nunca vertical", () => {
    const giro = cuerpo(host, "static void apply_landscape_turn(int device_orientation) {");
    expect(giro).toContain("CGAffineTransform left_turn = {0.0f, 1.0f, -1.0f, 0.0f, 0.0f, 0.0f};");
    expect(giro).toContain("CGAffineTransform right_turn = {0.0f, -1.0f, 1.0f, 0.0f, 0.0f, 0.0f};");
    expect(giro).toContain("device_orientation == POCKET_DEVICE_LANDSCAPE_RIGHT ? right_turn : left_turn");
    expect(host).toContain("#define POCKET_DEVICE_LANDSCAPE_LEFT 3\n#define POCKET_DEVICE_LANDSCAPE_RIGHT 4\n");
    expect(host).toContain("static int g_device_orientation = 3;");
    // El transform de arranque (sin cambios respecto del iPod) es el mismo +pi/2 de LandscapeLeft.
    expect(host).toContain("CGAffineTransform quarter_turn = {0.0f, 1.0f, -1.0f, 0.0f, 0.0f, 0.0f};");
    const seguir = cuerpo(host, "static void follow_landscape_orientation(int force) {");
    expect(seguir).toContain("if (orientation != POCKET_DEVICE_LANDSCAPE_LEFT && orientation != POCKET_DEVICE_LANDSCAPE_RIGHT) return;");
    expect(seguir).toContain('sel_registerName("orientation")');
    expect(seguir).toContain("touch_live_count() > 0 || g_touch_awaiting_completion"); // nunca a mitad de un toque
    expect(seguir).toContain("% POCKET_ORIENTATION_POLL_FRAMES");
  });

  test("se activa al arrancar en horizontal y se consulta en cada tick en marcha", () => {
    const arranque = cuerpo(host, "static void launch_application(id self, id application) {");
    const i = arranque.indexOf("setCenter:");
    const j = arranque.indexOf('"beginGeneratingDeviceOrientationNotifications"');
    expect(i).toBeGreaterThan(0);
    expect(j).toBeGreaterThan(i); // dentro del bloque if (landscape), tras centrar la vista
    expect(arranque).toContain("follow_landscape_orientation(1);");
    expect(arranque).toContain('objc_getClass("UIDevice"), "currentDevice"');
    const tick = cuerpo(host, "static void pocket_tick(id self, SEL command, id timer) {");
    expect(tick.indexOf("follow_landscape_orientation(0);")).toBeGreaterThan(tick.indexOf("if (g_state != POCKET_STATE_RUNNING) {"));
    expect(tick.indexOf("follow_landscape_orientation(0);")).toBeLessThan(tick.indexOf("pocket_contacts_sample("));
  });

  test("toques: el mapeo es el del upstream, sobre la vista girada (locationInView: invierte su transform)", () => {
    for (const f of ["static void logical_touch_point(CGPoint point, int *out_x, int *out_y) {", "static void visit_touches(id self, id touches, PocketTouchVisitor visitor) {"]) {
      expect(cuerpo(host, f)).toBe(cuerpo(upstream, f));
    }
    expect(cuerpo(host, "static void visit_touches(")).toContain('send_point_object(touch, "locationInView:", self)');
  });

  test("status informa orientation y orientation_turns; el parche está regenerado", () => {
    const w = cuerpo(host, "static void write_acceptance_record(void) {");
    expect(w).toContain(String.raw`"orientation=%d\norientation_turns=%lu\n"`);
    expect(w).toMatch(/g_http_last_success,\n\s+last_sync,\n\s+g_cache_state,\n\s+g_cache_bytes,\n\s+g_device_orientation,\n\s+g_orientation_turns,\n\s+POCKET_SVC_STATE_NAME\(\),/);
    for (const l of ["+static void follow_landscape_orientation(int force) {", "+static void apply_landscape_turn(int device_orientation) {", "+  follow_landscape_orientation(0); /* FORK ipad2-ios9 (Fase 4l) */"]) {
      expect(parche).toContain(l);
    }
  });
});
