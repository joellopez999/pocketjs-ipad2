// Pruebas de semana (lunes a domingo, ISO 8601) y textos en español.
import { test, expect, describe } from "bun:test";
import { semanaDe, semanaISO } from "../src/core/civil.js";
import { fechaLarga, cabeceraDia, tituloSemana, horaCorta, DIAS, MESES } from "../src/core/es.js";

describe("semana lunes-domingo", () => {
  test("semana del domingo 8-11-2026 empieza el lunes 2", () => {
    expect(semanaDe("2026-11-08")).toEqual([
      "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07", "2026-11-08",
    ]);
  });
  test("el lunes es su propio inicio de semana", () => {
    expect(semanaDe("2026-11-09")[0]).toBe("2026-11-09");
  });
  test("semana que cruza año", () => {
    expect(semanaDe("2026-12-31")).toEqual([
      "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03",
    ]);
  });
  test("semana que cruza mes y febrero bisiesto", () => {
    expect(semanaDe("2024-02-29")).toEqual([
      "2024-02-26", "2024-02-27", "2024-02-28", "2024-02-29", "2024-03-01", "2024-03-02", "2024-03-03",
    ]);
  });
});

describe("número de semana ISO", () => {
  test("2026-11-08 -> semana 45", () => {
    expect(semanaISO("2026-11-08")).toEqual({ anio: 2026, semana: 45 });
  });
  test("2026 tiene 53 semanas; 1-1-2027 pertenece a 2026-W53", () => {
    expect(semanaISO("2026-12-31")).toEqual({ anio: 2026, semana: 53 });
    expect(semanaISO("2027-01-01")).toEqual({ anio: 2026, semana: 53 });
    expect(semanaISO("2027-01-04")).toEqual({ anio: 2027, semana: 1 });
  });
  test("1-1-2026 (jueves) es semana 1", () => {
    expect(semanaISO("2026-01-01")).toEqual({ anio: 2026, semana: 1 });
  });
});

describe("textos en español con tildes y eñe", () => {
  test("nombres con tilde", () => {
    expect(DIAS[2]).toBe("miércoles");
    expect(DIAS[5]).toBe("sábado");
    expect(MESES[8]).toBe("septiembre");
  });
  test("fecha larga", () => {
    expect(fechaLarga("2026-11-08")).toBe("domingo, 8 de noviembre de 2026");
    expect(fechaLarga("2026-11-04")).toBe("miércoles, 4 de noviembre de 2026");
  });
  test("cabecera de columna", () => {
    expect(cabeceraDia("2026-11-07")).toBe("sáb 7");
  });
  test("títulos de semana", () => {
    expect(tituloSemana(semanaDe("2026-11-08"))).toBe("Semana 45 · 2–8 de noviembre de 2026");
    expect(tituloSemana(semanaDe("2026-12-01"))).toBe("Semana 49 · 30 de noviembre – 6 de diciembre de 2026");
    expect(tituloSemana(semanaDe("2026-12-31"))).toBe(
      "Semana 53 · 28 de diciembre de 2026 – 3 de enero de 2027",
    );
  });
  test("hora 24 h en Guayaquil", () => {
    expect(horaCorta(Date.UTC(2026, 10, 8, 4, 5))).toBe("23:05");
    expect(horaCorta(Date.UTC(2026, 10, 8, 5, 0))).toBe("00:00");
  });
  test("la eñe y tildes son caracteres únicos (UTF-8 bien decodificado)", () => {
    expect("ñ".length).toBe(1);
    expect("ñ".charCodeAt(0)).toBe(0x00f1);
    expect("é".charCodeAt(0)).toBe(0x00e9);
  });
});
