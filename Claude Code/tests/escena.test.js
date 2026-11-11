// Escena 1024x768 @1x: límites, aviso de ficticios y panel Hoy.
import { test, expect, describe } from "bun:test";
import { construirEscena, envolver, PANTALLA } from "../src/ui/escena.js";
import { juegoFijo, ficticiosParaSemana } from "../src/data/ficticios.js";

const textos = (e) => e.elementos.filter((x) => x.t === "texto").map((x) => x.texto);

describe("escena", () => {
  const ms = Date.UTC(2026, 10, 9, 2, 0); // 21:00 civiles del domingo 8
  const esc = construirEscena(ms, juegoFijo());

  test("dimensiones de iPad 2 horizontal, densidad 1", () => {
    expect([esc.ancho, esc.alto, esc.escala]).toEqual([1024, 768, 1]);
    expect(PANTALLA).toEqual({ ancho: 1024, alto: 768, escala: 1 });
  });
  test("todo elemento cabe en pantalla", () => {
    for (const x of esc.elementos) {
      expect(x.x).toBeGreaterThanOrEqual(0);
      expect(x.y).toBeGreaterThanOrEqual(0);
      if (x.t === "rect") {
        expect(x.x + x.w).toBeLessThanOrEqual(1024);
        expect(x.y + x.h).toBeLessThanOrEqual(768);
      } else {
        expect(x.y).toBeLessThanOrEqual(768);
        expect(x.tam).toBeGreaterThanOrEqual(18); // letras grandes: mínimo 18 px
      }
    }
  });
  test("panel Hoy usa la fecha civil, no UTC", () => {
    const t = textos(esc);
    expect(t).toContain("Domingo");
    expect(t).toContain("8 de noviembre");
    expect(t).toContain("21:00");
    expect(esc.hoy).toBe("2026-11-08");
  });
  test("aviso de DATOS FICTICIOS siempre visible", () => {
    expect(textos(esc).some((s) => s.includes("DATOS FICTICIOS"))).toBe(true);
  });
  test("cabeceras de los 7 días con tildes", () => {
    const t = textos(esc);
    for (const h of ["lun 2", "mar 3", "mié 4", "jue 5", "vie 6", "sáb 7", "dom 8"]) expect(t).toContain(h);
  });
  test("con datos generados la escena se construye en cualquier semana", () => {
    for (const k of [Date.UTC(2026, 11, 31, 17), Date.UTC(2024, 1, 29, 17)]) {
      const e = construirEscena(k, ficticiosParaSemana(new Date(k - 5 * 3600000).toISOString().slice(0, 10)));
      expect(e.elementos.length).toBeGreaterThan(20);
    }
  });
});

describe("envolver", () => {
  test("respeta máximo de caracteres y líneas con elipsis", () => {
    const r = envolver("Llevar a los niños al museo de la ciudad", 9, 2);
    expect(r.length).toBe(2);
    for (const l of r) expect(l.length).toBeLessThanOrEqual(9);
    expect(r[1].endsWith("…")).toBe(true);
  });
  test("texto corto no se altera", () => {
    expect(envolver("Café", 9, 3)).toEqual(["Café"]);
  });
});
