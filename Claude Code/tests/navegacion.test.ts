// Corrección «toques sin efecto» (2026-11-09; actualizado en la Fase 4i: navegación por 3 días; Fase 4j: mes fijo).
// Evidencia REAL en «Evidencia toques sin efecto/»: el iPad (N4e2) recibía los toques
// (touch_sequences=19, last_touch_hit=147) pero action_sequence=0, porque la app no tenía ningún
// onPress. Desde 4g la cabecera tiene « Anterior / Hoy / Siguiente »; desde 4i mueven ±3 días.
// Estas pruebas NO tocan el iPad: el modelo puro, y el bundle compilado de verdad ejecutado con un
// `ui` simulado al que se entregan toques por globalThis.frame (tests/ayudas/arnes-toques.ts).
import { test, expect, describe } from "bun:test";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { ACCIONES, ACCIONES_PANEL, LIMITE_DIAS, PASO_DIAS, navegar, claveInicio, diasHasta, textoRelativo, claveSemanaMostrada, textoRelativoSemanas } from "../src/ui/navegacion.js";
import { modeloVista } from "../src/ui/modelo.js";
import { modeloEscritorio } from "../src/ui/escritorio.js";
import { ficticiosParaSemana, ficticiosParaRango, juegoFijo } from "../src/data/ficticios.js";
import { claveCivilDe } from "../src/core/civil.js";
import { DIAS_CONSULTA } from "../src/data/contrato.js";
import { prepararArnes } from "./ayudas/arnes.ts";

const RAIZ = resolve(import.meta.dir, "..");
const r = (p: string) => resolve(RAIZ, p);
const UP = r("upstream/pocketjs");
const LUNES_9 = Date.UTC(2026, 10, 9, 15, 0); // lunes 9 de noviembre de 2026, 10:00 en Guayaquil

describe("navegación por días (modelo puro, Fase 4i)", () => {
  test("anterior / siguiente mueven ±3 días; hoy vuelve a 0; tope ±10 años; acción desconocida lanza", () => {
    expect(PASO_DIAS).toBe(3);
    expect(navegar(0, ACCIONES.siguiente)).toBe(3);
    expect(navegar(3, ACCIONES.siguiente)).toBe(6);
    expect(navegar(6, ACCIONES.anterior)).toBe(3);
    expect(navegar(0, ACCIONES.anterior)).toBe(-3);
    expect(navegar(-11, ACCIONES.hoy)).toBe(0);
    expect(navegar(LIMITE_DIAS, ACCIONES.siguiente)).toBe(LIMITE_DIAS);
    expect(navegar(-LIMITE_DIAS, ACCIONES.anterior)).toBe(-LIMITE_DIAS);
    expect(() => navegar(0, "semana.siguiente" as never)).toThrow(/desconocida/);
  });
  test("los nombres de acción (días y paneles) cumplen la regla del host (valid_action_name de pocket_qjs_program.c)", () => {
    const c = readFileSync(join(UP, "programs/native/quickjs/pocket_qjs_program.c"), "utf8");
    expect(c).toContain("#define POCKETJS_ACTION_NAME_CAPACITY 64");
    expect(c).toContain('"__reportAppAction"');
    expect(Object.values(ACCIONES)).toEqual(["dias.anterior", "dias.siguiente", "dias.hoy"]);
    for (const n of [...Object.values(ACCIONES), ...Object.values(ACCIONES_PANEL)]) expect(n).toMatch(/^[a-z][a-z0-9_.-]{0,62}$/);
  });
  test("primer día visible y desplazamiento hasta un día elegido, también a través del cambio de año", () => {
    expect(claveInicio("2026-11-09", 0)).toBe("2026-11-09");
    expect(claveInicio("2026-11-09", 3)).toBe("2026-11-12");
    expect(claveInicio("2026-12-30", 3)).toBe("2027-01-02");
    expect(claveInicio("2026-03-01", -3)).toBe("2026-02-26");
    expect(diasHasta("2026-11-09", "2026-11-20")).toBe(11);
    expect(diasHasta("2026-12-30", "2027-01-04")).toBe(5);
    expect(diasHasta("2026-11-09", "2026-10-31")).toBe(-9);
    expect([0, 3, -3, 1, -1, 6, -9].map(textoRelativo)).toEqual(["Estos 3 días", "Próximos 3 días", "3 días anteriores", "Desde mañana", "Desde ayer", "Dentro de 6 días", "Desde hace 9 días"]);
  });
  test("modeloEscritorio con desplazamiento: cambian los 3 días visibles; ni el panel de HOY (Fase 4l) ni la hora", () => {
    const hoy = claveCivilDe(LUNES_9);
    const deHoy = ficticiosParaRango(claveInicio(hoy, -1), 2); // como listaHoy de la app (Fase 4l)
    const v0 = modeloEscritorio(LUNES_9, ficticiosParaRango(hoy, DIAS_CONSULTA), 0, deHoy);
    const v1 = modeloEscritorio(LUNES_9, ficticiosParaRango(claveInicio(hoy, 3), DIAS_CONSULTA), 3, deHoy);
    expect(v0.columnas.map((d) => d.clave)).toEqual(["2026-11-09", "2026-11-10", "2026-11-11"]);
    expect(v1.columnas.map((d) => d.clave)).toEqual(["2026-11-12", "2026-11-13", "2026-11-14"]);
    expect(v1.columnas.some((d) => d.esHoy)).toBe(false);
    expect(v0.columnas.filter((d) => d.esHoy).map((d) => d.clave)).toEqual(["2026-11-09"]);
    expect(v0.hoyPanel.clave).toBe("2026-11-09");
    expect(v1.hoyPanel).toEqual(v0.hoyPanel); // el panel sigue al dispositivo, no a la vista
    expect(v1.hora).toBe(v0.hora);
    expect([v0.relativa, v1.relativa]).toEqual(["Estos 3 días", "Próximos 3 días"]);
    expect(v1.columnas[0]!.items.length).toBeGreaterThan(0);
  });
  test("vista semanal (modeloVista, Fases 4g–4h) conservada: semanas y textos relativos de semana", () => {
    const hoy = claveCivilDe(LUNES_9);
    const v1 = modeloVista(LUNES_9, ficticiosParaSemana(hoy), 1, ficticiosParaSemana(claveSemanaMostrada(hoy, 1)));
    expect(v1.titulo).toBe("Semana 47 · 16–22 de noviembre de 2026");
    expect(claveSemanaMostrada("2026-12-30", 1)).toBe("2027-01-04");
    expect([0, -1, 1, -4, 3].map(textoRelativoSemanas)).toEqual(["Esta semana", "Semana pasada", "Semana próxima", "Hace 4 semanas", "Dentro de 3 semanas"]);
    const v = modeloVista(Date.UTC(2026, 10, 9, 2, 0), juegoFijo());
    expect(v.titulo).toBe("Semana 45 · 2–8 de noviembre de 2026");
    expect(v.semanas).toBe(0);
  });
});

describe("toques sobre el bundle compilado (arnés; sin iPad)", () => {
  const arnes = prepararArnes();

  test("cada toque en un botón mueve la vista ±3 días o vuelve a hoy y reporta la acción (action_sequence)", () => {
    const s = arnes(LUNES_9, ["Siguiente »", "Siguiente »", "Hoy", "« Anterior"]);
    expect(s.inicial).toEqual({ titulo: "Noviembre 2026 | 9–11 de noviembre", relativa: "Semana 46 · Estos 3 días" });
    expect(s.pasos.map((p) => [p.titulo, p.relativa])).toEqual([
      ["Noviembre 2026 | 12–14 de noviembre", "Semana 46 · Próximos 3 días"],
      ["Noviembre 2026 | 15–17 de noviembre", "Semana 46 · Dentro de 6 días"],
      ["Noviembre 2026 | 9–11 de noviembre", "Semana 46 · Estos 3 días"],
      ["Noviembre 2026 | 6–8 de noviembre", "Semana 45 · 3 días anteriores"],
    ]);
    expect(s.pasos.at(-1)!.acciones).toEqual([["dias.siguiente", 3], ["dias.siguiente", 6], ["dias.hoy", 0], ["dias.anterior", -3]]);
    expect(s.ops).toContain("__reportAppAction");
    // Presupuesto de nodos montados (vistas + textos) de la vista principal, para ~60 fps en GLES1.
    // Fase 4h (7 columnas): 288 ≤ 320. Fase 4i (3 columnas): tope 200. Fase 4j: el mes fijo (42 celdas)
    // pasa a estar SIEMPRE montado (en la 4i solo con el selector abierto, tope 420): tope 420.
    expect(s.nodos).toBeLessThanOrEqual(420);
    console.log(`nodos montados en la vista de 3 días: ${s.nodos}`);
  }, 60000);

  test("un toque en texto no pulsable (fuera de botones y tarjetas) no cambia nada ni reporta acción — como en N4e2", () => {
    const s = arnes(LUNES_9, ["9–11 de noviembre", "Lunes", "Semana 46 · Estos 3 días", "Noviembre 2026", "10:00", "Martes", "Mañana"]);
    for (const p of s.pasos) {
      expect(p.titulo).toBe("Noviembre 2026 | 9–11 de noviembre");
      expect(p.acciones).toEqual([]);
    }
  }, 60000);

  test("cruce de año: desde el 30 de diciembre, Siguiente lleva al 2 de enero de 2027", () => {
    const s = arnes(Date.UTC(2026, 11, 30, 17, 0), ["Siguiente »"]);
    expect(s.inicial).toEqual({ titulo: "Diciembre 2026 | 30 dic 2026 – 1 ene 2027", relativa: "Semana 53 · Estos 3 días" });
    expect(s.pasos[0]).toMatchObject({ titulo: "Enero 2027 | 2–4 de enero", relativa: "Semana 53 · Próximos 3 días" });
  }, 60000);
});

describe("evidencia y host (sin dispositivo)", () => {
  test("N4e2: los toques llegaban y hacían hit-test, pero ninguna acción de app (action_sequence=0)", () => {
    const st = readFileSync(r("Evidencia toques sin efecto/pocketjs.status.0536.txt"), "utf8");
    expect(st).toContain("state=running");
    expect(st).toContain("completed_touch_sequences=19");
    expect(st).toContain("last_touch_hit=147");
    expect(st).toContain("action_sequence=0");
  });
  test("el host del fork escribe action_name / action_value / action_sequence en el status y lo reescribe al cambiar", () => {
    const h = readFileSync(r("nativo/ipad2-ios9/host.c"), "utf8");
    expect(h).toContain('"action_name=%s\\naction_value=%d\\naction_sequence=%lu\\n"');
    expect(h).toContain("reported_action = pocket_qjs_program_action_sequence(g_program) != g_observed_action_sequence;");
  });
  test("la app usa la API verificada: View focusable + onPress y reportAppAction de @pocketjs/framework/host", () => {
    const app = readFileSync(r("app/calendario/app.tsx"), "utf8");
    expect(app).toContain('import { reportAppAction } from "@pocketjs/framework/host";');
    expect(app.match(/focusable onPress=\{\(\) => ir\(ACCIONES\.(anterior|hoy|siguiente)\)\}/g)?.length).toBe(3);
    expect(app).toContain("focusable onPress={() => elegirDia(c.clave)}");
    expect(app).toContain("focusable onPress={() => hojearMes(-1)}");
    expect(app).toContain("focusable onPress={() => hojearMes(1)}");
    expect(app).not.toContain("abrirMes");
    expect(readFileSync(join(UP, "framework/src/host.ts"), "utf8")).toContain("export function reportAppAction(name: string, value: number): void");
    // Las etiquetas usan solo glifos horneados (fonts.json: U+0020-007E, U+00A0-00FF y –—·…−).
    for (const ch of "« Anterior Hoy Siguiente » × Próximos 3 días Toca fuera para cerrar Sin eventos +2 más") expect(ch.codePointAt(0)!).toBeLessThanOrEqual(0xff);
  });
});
