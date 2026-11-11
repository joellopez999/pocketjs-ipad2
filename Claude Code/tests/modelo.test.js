// Modelo de vista que consume app/calendario/app.tsx (PocketJS).
import { test, expect, describe } from "bun:test";
import { modeloVista, modeloSinHora, DISENO } from "../src/ui/modelo.js";
import { juegoFijo, ficticiosParaSemana } from "../src/data/ficticios.js";
import { claveCivilDe } from "../src/core/civil.js";

describe("modeloVista", () => {
  const ms = Date.UTC(2026, 10, 9, 2, 0); // 21:00 civiles del domingo 8 (ya lunes 9 en UTC)
  const v = modeloVista(ms, juegoFijo());

  test("geometría 1024x768 @1 suma exacta", () => {
    expect(DISENO.panelAncho + 7 * DISENO.columnaAncho).toBe(1024);
    expect(DISENO.cabeceraAlto + 672 + DISENO.pieAlto).toBe(768);
    expect(DISENO.densidad).toBe(1);
  });
  test("panel Hoy con fecha civil de Guayaquil", () => {
    expect(v.hoy).toBe("2026-11-08");
    expect(v.panel.diaSemana).toBe("Domingo");
    expect(v.panel.fecha).toBe("8 de noviembre");
    expect(v.panel.anio).toBe("2026");
    expect(v.panel.hora).toBe("21:00");
    expect(v.panel.items.map((i) => i.id)).toEqual(["f-cumple", "f-medico", "f-noche"]);
    expect(v.panel.items[0].etiqueta).toBe("Todo el día");
    expect(v.panel.items[2].etiqueta).toBe("22:00–00:00 …");
  });
  test("eñe en título de evento ficticio", () => {
    expect(v.panel.items[0].lineas.join(" ")).toContain("Ñusta");
  });
  test("semana: 7 columnas, solo el domingo es hoy", () => {
    expect(v.dias.map((d) => d.cabecera)).toEqual(["lun 2", "mar 3", "mié 4", "jue 5", "vie 6", "sáb 7", "dom 8"]);
    expect(v.dias.filter((d) => d.esHoy).map((d) => d.clave)).toEqual(["2026-11-08"]);
    expect(v.titulo).toBe("Semana 45 · 2–8 de noviembre de 2026");
  });
  test("ids únicos por columna (clave de For)", () => {
    const ids = v.dias.flatMap((d) => d.items.map((i) => i.id));
    expect(new Set(ids).size).toBe(ids.length);
  });
  test("límites de texto: columna ≤ 10 caracteres x 3 líneas, panel ≤ 24 x 2", () => {
    for (const d of v.dias) for (const it of d.items) {
      expect(it.lineas.length).toBeLessThanOrEqual(3);
      for (const l of it.lineas) expect(l.length).toBeLessThanOrEqual(10);
    }
    for (const it of v.panel.items) {
      expect(it.lineas.length).toBeLessThanOrEqual(2);
      for (const l of it.lineas) expect(l.length).toBeLessThanOrEqual(24);
    }
  });
  test("aviso FICTICIOS presente", () => {
    expect(v.aviso).toContain("DATOS FICTICIOS");
    expect(v.zona).toContain("UTC−5");
  });
  test("al pasar medianoche civil cambia Hoy al lunes 9 y la semana", () => {
    const v2 = modeloVista(Date.UTC(2026, 10, 9, 5, 0), juegoFijo());
    expect(v2.hoy).toBe("2026-11-09");
    expect(v2.panel.diaSemana).toBe("Lunes");
    expect(v2.dias[0].clave).toBe("2026-11-09");
    expect(v2.panel.items.map((i) => i.id)).toEqual(["f-noche"]);
    expect(v2.panel.items[0].etiqueta).toBe("… 00:00–01:00");
  });
  test("recorte con '+N más' cuando hay más eventos de los que caben", () => {
    const muchos = [];
    for (let i = 0; i < 8; i++) {
      muchos.push({ id: "m" + i, titulo: "[F] Evento " + i, ficticio: true, todoElDia: true, inicio: "2026-11-08", finExclusivo: "2026-11-09" });
    }
    const v3 = modeloVista(ms, muchos);
    expect(v3.panel.items.length).toBe(DISENO.maxItemsPanel);
    expect(v3.panel.mas).toBe("+3 más");
    expect(v3.dias[6].mas).toBe("+3 más");
  });
  test("día vacío muestra 'Sin eventos'", () => {
    const v4 = modeloVista(ms, []);
    expect(v4.panel.vacio).toBe("Sin eventos");
  });
  test("generador semanal funciona en semanas límite", () => {
    for (const t of [Date.UTC(2026, 11, 31, 17), Date.UTC(2024, 1, 29, 17), Date.UTC(2027, 0, 4, 5)]) {
      const vv = modeloVista(t, ficticiosParaSemana(claveCivilDe(t)));
      expect(vv.dias.length).toBe(7);
      expect(vv.dias.some((d) => d.items.length > 0)).toBe(true);
    }
  });
  test("modelo de error", () => {
    expect(modeloSinHora().error).toContain("Hora no disponible");
  });
});
