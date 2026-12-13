// Cambio de día civil y separación reloj de pared / reloj de fotogramas.
import { test, expect, describe } from "bun:test";
import { msHastaCambioDeDia, MIN, HORA } from "../src/core/civil.js";
import { crearReloj } from "../src/core/reloj.js";

describe("msHastaCambioDeDia", () => {
  test("a las 23:59 civiles falta 1 minuto", () => {
    expect(msHastaCambioDeDia(Date.UTC(2026, 10, 9, 4, 59))).toBe(MIN);
  });
  test("a medianoche civil exacta faltan 24 h", () => {
    expect(msHastaCambioDeDia(Date.UTC(2026, 10, 9, 5, 0))).toBe(24 * HORA);
  });
  test("a medianoche UTC (19:00 civiles) faltan 5 h", () => {
    expect(msHastaCambioDeDia(Date.UTC(2026, 10, 9, 0, 0))).toBe(5 * HORA);
  });
});

describe("reloj de pared, no de fotogramas", () => {
  test("cambio de día detectado al cruzar 00:00 civil a 60 fps", () => {
    let ms = Date.UTC(2026, 10, 9, 4, 59, 59); // 23:59:59 del domingo 8
    const r = crearReloj(() => ms);
    const primero = r.tick();
    expect(primero.primerTick).toBe(true);
    expect(primero.clave).toBe("2026-11-08");
    let cambios = 0;
    let claveFinal = null;
    for (let f = 0; f < 120; f++) { // 2 s de fotogramas
      ms += 1000 / 60;
      const t = r.tick();
      if (t.cambioDeDia) cambios++;
      claveFinal = t.clave;
    }
    expect(cambios).toBe(1);
    expect(claveFinal).toBe("2026-11-09");
  });

  test("millones de fotogramas sin avance del reloj de pared NO cambian la fecha", () => {
    const ms = Date.UTC(2026, 10, 8, 17, 0); // 12:00 civiles
    const r = crearReloj(() => ms);
    r.tick();
    let cambio = false;
    for (let f = 0; f < 60 * 60 * 24 + 10; f++) { // "un día" de fotogramas a 1 fps simulado
      if (r.tick().cambioDeDia) cambio = true;
    }
    expect(cambio).toBe(false);
  });

  test("suspensión: un salto de 3 días se refleja en el siguiente tick", () => {
    let ms = Date.UTC(2026, 10, 8, 17, 0);
    const r = crearReloj(() => ms);
    r.tick();
    ms += 3 * 24 * HORA; // la app estuvo suspendida; no hubo fotogramas
    const t = r.tick();
    expect(t.cambioDeDia).toBe(true);
    expect(t.clave).toBe("2026-11-11");
  });

  test("reloj ajustado hacia atrás se informa y la fecha retrocede", () => {
    let ms = Date.UTC(2026, 10, 9, 6, 0); // 01:00 del lunes 9
    const r = crearReloj(() => ms);
    r.tick();
    ms -= 2 * HORA; // 23:00 del domingo 8
    const t = r.tick();
    expect(t.relojAtras).toBe(true);
    expect(t.cambioDeDia).toBe(true);
    expect(t.clave).toBe("2026-11-08");
  });

  test("cambio de minuto para refrescar la hora grande", () => {
    let ms = Date.UTC(2026, 10, 8, 17, 0, 59);
    const r = crearReloj(() => ms);
    r.tick();
    ms += 500;
    expect(r.tick().cambioDeMinuto).toBe(false);
    ms += 600;
    expect(r.tick().cambioDeMinuto).toBe(true);
  });
});
