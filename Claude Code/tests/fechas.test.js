// Pruebas de lógica de fechas civiles (America/Guayaquil). Ejecutar: bun test
// Valores esperados calculados a mano (ver docs/VECTORES.md); NO ejecutadas aún en Windows.
import { test, expect, describe } from "bun:test";
import {
  aCivil, claveCivilDe, numeroDia, numeroDeClave, claveDeNumero, diaSemanaDeNumero,
  civilAInstante, inicioDiaCivil, offsetMinutos, DIA, HORA,
} from "../src/core/civil.js";

describe("conversión instante -> fecha civil", () => {
  test("UTC-5 fijo en 2026", () => {
    expect(offsetMinutos(Date.UTC(2026, 0, 1))).toBe(-300);
    expect(offsetMinutos(Date.UTC(2026, 6, 1))).toBe(-300);
  });
  test("04:59:59.999Z del 9 sigue siendo 8 en Guayaquil", () => {
    const c = aCivil(Date.UTC(2026, 10, 9, 4, 59, 59, 999));
    expect([c.anio, c.mes, c.dia, c.hora, c.minuto, c.segundo]).toEqual([2026, 11, 8, 23, 59, 59]);
    expect(c.diaSemana).toBe(7); // domingo
  });
  test("05:00Z del 9 es medianoche civil del lunes 9", () => {
    const c = aCivil(Date.UTC(2026, 10, 9, 5, 0, 0));
    expect([c.dia, c.hora, c.minuto, c.diaSemana]).toEqual([9, 0, 0, 1]);
  });
  test("fin de año: 2027-01-01T04:30Z es 31 dic 2026 23:30", () => {
    expect(claveCivilDe(Date.UTC(2027, 0, 1, 4, 30))).toBe("2026-12-31");
    expect(claveCivilDe(Date.UTC(2027, 0, 1, 5, 0))).toBe("2027-01-01");
  });
  test("ida y vuelta civil -> instante -> civil", () => {
    const ms = civilAInstante(2026, 11, 8, 14, 7);
    expect(ms).toBe(Date.UTC(2026, 10, 8, 19, 7));
    const c = aCivil(ms);
    expect([c.anio, c.mes, c.dia, c.hora, c.minuto]).toEqual([2026, 11, 8, 14, 7]);
  });
  test("instantes inválidos se rechazan", () => {
    expect(() => aCivil(NaN)).toThrow();
    expect(() => aCivil("2026")).toThrow();
    expect(() => aCivil(Date.UTC(2300, 0, 1))).toThrow();
  });
});

describe("fechas de calendario", () => {
  test("1970-01-01 es jueves y día 0", () => {
    expect(numeroDia(1970, 1, 1)).toBe(0);
    expect(diaSemanaDeNumero(0)).toBe(4);
  });
  test("2026-11-08 es domingo", () => {
    expect(diaSemanaDeNumero(numeroDeClave("2026-11-08"))).toBe(7);
  });
  test("bisiestos", () => {
    expect(() => numeroDia(2024, 2, 29)).not.toThrow();
    expect(() => numeroDia(2026, 2, 29)).toThrow();
    expect(() => numeroDia(2100, 2, 29)).toThrow();
    expect(() => numeroDia(2000, 2, 29)).not.toThrow();
  });
  test("claves inválidas se rechazan", () => {
    expect(() => numeroDeClave("2026-02-30")).toThrow();
    expect(() => numeroDeClave("2026-13-01")).toThrow();
    expect(() => numeroDeClave("8/11/2026")).toThrow();
  });
  test("aritmética de días cruza mes y año", () => {
    expect(claveDeNumero(numeroDeClave("2026-11-30") + 1)).toBe("2026-12-01");
    expect(claveDeNumero(numeroDeClave("2026-12-31") + 1)).toBe("2027-01-01");
    expect(claveDeNumero(numeroDeClave("2024-02-28") + 1)).toBe("2024-02-29");
  });
  test("todos los días duran 24 h desde 1993", () => {
    let n = numeroDeClave("2026-01-01");
    for (let i = 0; i < 365; i++, n++) {
      expect(inicioDiaCivil(n + 1) - inicioDiaCivil(n)).toBe(24 * HORA);
    }
  });
});

describe("histórico: horario de verano de Ecuador 1992-1993", () => {
  test("offset -4 durante el periodo", () => {
    expect(offsetMinutos(Date.UTC(1993, 0, 15))).toBe(-240);
    expect(offsetMinutos(Date.UTC(1992, 10, 28, 4, 59))).toBe(-300);
    expect(offsetMinutos(Date.UTC(1992, 10, 28, 5, 0))).toBe(-240);
  });
  test("el 28-11-1992 dura 23 h y empieza a las 01:00 locales", () => {
    const n = numeroDia(1992, 11, 28);
    expect(inicioDiaCivil(n)).toBe(Date.UTC(1992, 10, 28, 5, 0));
    expect(aCivil(inicioDiaCivil(n)).hora).toBe(1);
    expect(inicioDiaCivil(n + 1) - inicioDiaCivil(n)).toBe(23 * HORA);
  });
  test("el 04-02-1993 dura 25 h", () => {
    const n = numeroDia(1993, 2, 4);
    expect(inicioDiaCivil(n + 1) - inicioDiaCivil(n)).toBe(25 * HORA);
    expect(inicioDiaCivil(n + 1)).toBe(Date.UTC(1993, 1, 5, 5, 0));
  });
  test("día civil = 86 400 000 ms fuera de transiciones", () => {
    expect(DIA).toBe(86400000);
  });
});
