// Eventos de día completo, eventos que cruzan medianoche y validación de datos ficticios.
import { test, expect, describe } from "bun:test";
import { eventosDelDia, agendaSemana, validarEvento } from "../src/core/eventos.js";
import { claveCivilDe } from "../src/core/civil.js";
import { juegoFijo, ficticiosParaSemana } from "../src/data/ficticios.js";

const ids = (items) => items.map((i) => i.evento.id);

describe("eventos de día completo", () => {
  const lista = juegoFijo();
  test("un día: aparece solo en su fecha (finExclusivo)", () => {
    expect(ids(eventosDelDia(lista, "2026-11-08"))).toContain("f-cumple");
    expect(ids(eventosDelDia(lista, "2026-11-09"))).not.toContain("f-cumple");
    expect(ids(eventosDelDia(lista, "2026-11-07"))).not.toContain("f-cumple");
  });
  test("varios días: 5, 6 y 7; no el 8", () => {
    for (const k of ["2026-11-05", "2026-11-06", "2026-11-07"]) {
      expect(ids(eventosDelDia(lista, k))).toContain("f-viaje");
    }
    expect(ids(eventosDelDia(lista, "2026-11-08"))).not.toContain("f-viaje");
    expect(ids(eventosDelDia(lista, "2026-11-04"))).not.toContain("f-viaje");
  });
  test("marcas de continuidad en evento de varios días", () => {
    const k = (c) => eventosDelDia(lista, c).find((i) => i.evento.id === "f-viaje");
    expect([k("2026-11-05").continuaAntes, k("2026-11-05").continuaDespues]).toEqual([false, true]);
    expect([k("2026-11-06").continuaAntes, k("2026-11-06").continuaDespues]).toEqual([true, true]);
    expect([k("2026-11-07").continuaAntes, k("2026-11-07").continuaDespues]).toEqual([true, false]);
  });
  test("trampa UTC: a las 21:00 civiles del 8 (ya 9 en UTC) Hoy sigue siendo 8", () => {
    const ms = Date.UTC(2026, 10, 9, 2, 0);
    const hoy = claveCivilDe(ms);
    expect(hoy).toBe("2026-11-08");
    expect(ids(eventosDelDia(lista, hoy))).toContain("f-cumple");
  });
  test("todo el día antes que eventos con hora", () => {
    const items = eventosDelDia(lista, "2026-11-08");
    expect(items[0].todoElDia).toBe(true);
    expect(ids(items)).toEqual(["f-cumple", "f-medico", "f-noche"]);
  });
  test("evento de varios días que cruza año", () => {
    const l = [{ id: "x", titulo: "[F] Fin de año", ficticio: true, todoElDia: true, inicio: "2026-12-30", finExclusivo: "2027-01-02" }];
    expect(eventosDelDia(l, "2026-12-30").length).toBe(1);
    expect(eventosDelDia(l, "2027-01-01").length).toBe(1);
    expect(eventosDelDia(l, "2027-01-02").length).toBe(0);
  });
});

describe("eventos con hora", () => {
  const lista = juegoFijo();
  test("evento que cruza medianoche se parte en dos días", () => {
    const d8 = eventosDelDia(lista, "2026-11-08").find((i) => i.evento.id === "f-noche");
    const d9 = eventosDelDia(lista, "2026-11-09").find((i) => i.evento.id === "f-noche");
    expect(d8.continuaDespues).toBe(true);
    expect(d8.hastaMs).toBe(Date.UTC(2026, 10, 9, 5, 0));
    expect(d9.continuaAntes).toBe(true);
    expect(d9.desdeMs).toBe(Date.UTC(2026, 10, 9, 5, 0));
    expect(d9.hastaMs).toBe(Date.UTC(2026, 10, 9, 6, 0));
  });
  test("evento que termina justo a medianoche no aparece al día siguiente", () => {
    const l = [{ id: "y", titulo: "[F] y", ficticio: true, todoElDia: false,
      inicioMs: Date.UTC(2026, 10, 9, 3, 0), finMs: Date.UTC(2026, 10, 9, 5, 0) }];
    expect(eventosDelDia(l, "2026-11-08").length).toBe(1);
    expect(eventosDelDia(l, "2026-11-09").length).toBe(0);
  });
  test("agenda semanal: 7 días, lunes primero", () => {
    const a = agendaSemana(lista, "2026-11-05");
    expect(a.length).toBe(7);
    expect(a[0].clave).toBe("2026-11-02");
    expect(a[0].diaSemana).toBe(1);
    expect(ids(a[0].items)).toEqual(["f-feriado", "f-cafe"]);
  });
});

describe("salvaguarda: solo datos ficticios", () => {
  test("se rechaza un evento sin ficticio:true", () => {
    expect(() => validarEvento({ id: "r", titulo: "Real", todoElDia: true, inicio: "2026-11-08", finExclusivo: "2026-11-09" })).toThrow();
  });
  test("todos los eventos generados son ficticios y con prefijo [F]", () => {
    for (const k of ["2026-11-08", "2026-12-31", "2024-02-29"]) {
      for (const e of ficticiosParaSemana(k)) {
        expect(e.ficticio).toBe(true);
        expect(e.titulo.startsWith("[F] ")).toBe(true);
      }
    }
  });
  test("rechazos de validación", () => {
    expect(() => validarEvento({ id: "a", titulo: "[F] a", ficticio: true, todoElDia: true, inicio: "2026-11-08", finExclusivo: "2026-11-08" })).toThrow();
    expect(() => validarEvento({ id: "b", titulo: "[F] b", ficticio: true, todoElDia: false, inicioMs: 10, finMs: 10 })).toThrow();
    expect(() => validarEvento({ id: "c", titulo: " ", ficticio: true, todoElDia: true, inicio: "2026-11-08", finExclusivo: "2026-11-09" })).toThrow();
  });
});
