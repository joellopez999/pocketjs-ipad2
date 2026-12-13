// Pruebas de día actual, mes deslizable y giro de 180° adaptadas al rediseño en 3 columnas.
import { test, expect, describe } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { deslizarMes, modeloEscritorio, modeloMes, moverMes, DISENO_ESCRITORIO as D } from "../src/ui/escritorio.js";
import { ficticiosParaRango } from "../src/data/ficticios.js";

const RAIZ = resolve(import.meta.dir, "..");
const r = (p: string) => resolve(RAIZ, p);
const LUNES_9 = Date.UTC(2026, 10, 9, 15, 0); // lunes 9 de noviembre de 2026, 10:00 en Guayaquil
const MIERCOLES_30_DIC = Date.UTC(2026, 11, 30, 15, 0);

describe("deslizarMes (modelo puro)", () => {
  test("|dx| > 40 y |dx| > |dy|: izquierda → +1, derecha → −1; si no, 0", () => {
    expect(D.mesUmbral).toBe(40);
    expect([deslizarMes(-41, 0), deslizarMes(41, 0), deslizarMes(-120, 30), deslizarMes(300, -299)]).toEqual([1, -1, 1, -1]);
    expect([deslizarMes(-40, 0), deslizarMes(40, 0), deslizarMes(-30, 0), deslizarMes(0, 0)]).toEqual([0, 0, 0, 0]);
    expect([deslizarMes(-60, -100), deslizarMes(60, 60), deslizarMes(-60, 60)]).toEqual([0, 0, 0]);
    expect([deslizarMes(NaN, 0), deslizarMes(-50, NaN)]).toEqual([0, 0]);
  });
});

describe("día actual, día siguiente y dos meses apilados (modelo puro)", () => {
  test("modeloEscritorio expone columnaHoy (40%) y columnaManana (30%) con 0, pocos y muchos eventos", () => {
    const vacio = modeloEscritorio(LUNES_9, []);
    expect(vacio.columnaHoy.total).toBe(0);
    expect(vacio.columnaManana.total).toBe(0);

    const eventos = ficticiosParaRango("2026-11-09", 7);
    const conFicticios = modeloEscritorio(LUNES_9, eventos);
    expect(conFicticios.columnaHoy.esHoy).toBe(true);
    expect(conFicticios.columnaHoy.etiqueta).toBe("Hoy");
    expect(conFicticios.columnaManana.esHoy).toBe(false);
    expect(conFicticios.columnaManana.etiqueta).toBe("Mañana");
    expect(conFicticios.columnaHoy.total).toBeGreaterThan(0);
  });

  test("límites diciembre–enero con hoy = 30 dic 2026: Diciembre 2026 arriba y Enero 2027 debajo", () => {
    const v = modeloEscritorio(MIERCOLES_30_DIC, []);
    expect(v.hoy).toBe("2026-12-30");
    expect(v.columnaManana.clave).toBe("2026-12-31");
    const m1 = modeloMes(v.hoy, { anio: 2026, mes: 12 }, [], v.hoy);
    const m2 = modeloMes(v.hoy, moverMes({ anio: 2026, mes: 12 }, 1), [], v.hoy);
    expect(m1.titulo).toBe("Diciembre 2026");
    expect(m2.titulo).toBe("Enero 2027");
  });
});

describe("giro de 180° en horizontal (comprobación estática en host.c)", () => {
  const host = readFileSync(r("nativo/ipad2-ios9/host.c"), "utf8");
  const cuerpo = (src: string, inicio: string) => {
    const i = src.indexOf(inicio);
    expect(i).toBeGreaterThanOrEqual(0);
    let prof = 0;
    for (let k = src.indexOf("{", i); k < src.length; k++) {
      if (src[k] === "{") prof++;
      else if (src[k] === "}" && --prof === 0) return src.slice(i, k + 1);
    }
    throw new Error("llave sin cerrar: " + inicio);
  };

  test("UIKit sigue sin rotar: plist solo Portrait, controlador Portrait y shouldAutorotate NO", () => {
    expect(readFileSync(r("perfiles/ipad2-ios9-dev/contrato.ts"), "utf8")).toContain('const vertical = ["UIInterfaceOrientationPortrait"];');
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
    expect(host).toContain("CGAffineTransform quarter_turn = {0.0f, 1.0f, -1.0f, 0.0f, 0.0f, 0.0f};");
    const seguir = cuerpo(host, "static void follow_landscape_orientation(int force) {");
    expect(seguir).toContain("if (orientation != POCKET_DEVICE_LANDSCAPE_LEFT && orientation != POCKET_DEVICE_LANDSCAPE_RIGHT) return;");
    expect(seguir).toContain('sel_registerName("orientation")');
    expect(seguir).toContain("touch_live_count() > 0 || g_touch_awaiting_completion");
    expect(seguir).toContain("% POCKET_ORIENTATION_POLL_FRAMES");
  });

  test("se activa al arrancar en horizontal y se consulta en cada tick en marcha", () => {
    const arranque = cuerpo(host, "static void launch_application(id self, id application) {");
    const i = arranque.indexOf("setCenter:");
    const j = arranque.indexOf('"beginGeneratingDeviceOrientationNotifications"');
    expect(i).toBeGreaterThan(0);
    expect(j).toBeGreaterThan(i);
    expect(arranque).toContain("follow_landscape_orientation(1);");
    expect(arranque).toContain('objc_getClass("UIDevice"), "currentDevice"');
    const tick = cuerpo(host, "static void pocket_tick(id self, SEL command, id timer) {");
    expect(tick.indexOf("follow_landscape_orientation(0);")).toBeGreaterThan(tick.indexOf("if (g_state != POCKET_STATE_RUNNING) {"));
    expect(tick.indexOf("follow_landscape_orientation(0);")).toBeLessThan(tick.indexOf("pocket_contacts_sample("));
  });

  test("toques: locationInView: sobre la vista girada", () => {
    expect(cuerpo(host, "static void visit_touches(")).toContain('send_point_object(touch, "locationInView:", self)');
  });

  test("status informa orientation y orientation_turns", () => {
    const w = cuerpo(host, "static void write_acceptance_record(void) {");
    expect(w).toContain(String.raw`"orientation=%d\norientation_turns=%lu\n"`);
    expect(w).toMatch(/g_http_last_success,\n\s+last_sync,\n\s+g_cache_state,\n\s+g_cache_bytes,\n\s+g_device_orientation,\n\s+g_orientation_turns,\n\s+POCKET_SVC_STATE_NAME\(\),/);
  });
});
