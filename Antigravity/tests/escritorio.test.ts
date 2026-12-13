// Pruebas de escritorio adaptadas al rediseño en 3 columnas (1024x768, densidad 1):
// izquierda 30% (307 px) mes actual + mes siguiente, centro 40% (410 px) día actual,
// derecha 30% (307 px) día siguiente, barra inferior con sync/Datos de ejemplo y batería real.
import { test, expect, describe } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  modeloEscritorio,
  detalleEvento,
  renglonesDetalle,
  modeloMes,
  mesDe,
  moverMes,
  deslizarMes,
  cuadriculaMes,
  puntoDelDia,
  valorMes,
  DISENO_ESCRITORIO,
  CAR,
} from "../src/ui/escritorio.js";
import { validarEvento, validarLista, CAMPOS_TEXTO_OPCIONALES } from "../src/core/eventos.js";
import { ficticiosParaRango, ficticiosParaSemana } from "../src/data/ficticios.js";
import { fechaCompleta, duracionTexto } from "../src/core/es.js";
import { CLASES, CATEGORIAS_TEMA, ORDEN_CATEGORIAS, TEXTO_TODO_DIA } from "../src/ui/tema.ts";

const RAIZ = resolve(import.meta.dir, "..");
const LUNES_9 = Date.UTC(2026, 10, 9, 15, 0); // lunes 9 de noviembre de 2026, 10:00 en Guayaquil
const HOY = "2026-11-09";
const escritorio = (ms: number) => modeloEscritorio(ms, ficticiosParaRango(HOY, 14));
const alto = (clase: string) => Number(/\bh-\[(\d+)\]/.exec(clase)?.[1] ?? NaN);
const ancho = (clase: string) => Number(/\bw-\[(\d+)\]/.exec(clase)?.[1] ?? NaN);

describe("presupuesto de escritorio 3 columnas (30% / 40% / 30%)", () => {
  test("cabecera 80 + cuerpo 656 + pie 32 = 768; anchos 307 + 410 + 307 = 1024", () => {
    const D = DISENO_ESCRITORIO;
    expect(D.ancho).toBe(1024);
    expect(D.alto).toBe(768);
    expect(D.densidad).toBe(1);
    expect(D.cabeceraAlto + D.cuerpoAlto + D.pieAlto).toBe(768);
    expect(D.panelAncho + D.columnaHoyAncho + D.columnaMananaAncho).toBe(1024);
    expect(alto(CLASES.cabecera)).toBe(D.cabeceraAlto);
    expect(alto(CLASES.cuerpo)).toBe(D.cuerpoAlto);
    expect(alto(CLASES.pie)).toBe(D.pieAlto);
    expect(ancho(CLASES.panel)).toBe(D.panelAncho);
    expect(ancho(CLASES.columnaHoy)).toBe(D.columnaHoyAncho);
    expect(ancho(CLASES.columna)).toBe(D.columnaMananaAncho);
    expect(alto(CLASES.mesPanel) * 2).toBeLessThanOrEqual(D.cuerpoAlto);
  });

  test("app.tsx usa cabecera de 80 px, 3 columnas, detalle flotante, sync y batería real (sin createSignal(84))", () => {
    const app = readFileSync(resolve(RAIZ, "app/calendario/app.tsx"), "utf8");
    expect(app).toContain("C.cabecera");
    expect(app).toContain("C.cabeceraHora");
    expect(app).toContain("C.panel");
    expect(app).toContain("C.columnaHoy");
    expect(app).toContain("C.columna");
    expect(app).toContain("C.detalle");
    expect(app).toContain("leerBateria");
    expect(app).toContain("Datos de ejemplo");
    expect(app).not.toContain("createSignal(84)");
  });
});

describe("vista principal: día actual (centro) y día siguiente (derecha)", () => {
  test("columnaHoy es Hoy (9 nov) y columnaManana es Mañana (10 nov)", () => {
    const v = escritorio(LUNES_9);
    expect(v.hoy).toBe("2026-11-09");
    expect(v.hoyNumero).toBe("9");
    expect(v.hoyDetalle).toBe("Lunes, noviembre 2026");
    expect([v.columnaHoy.clave, v.columnaHoy.diaNombre, v.columnaHoy.numero, v.columnaHoy.etiqueta, v.columnaHoy.esHoy]).toEqual([
      "2026-11-09", "Lunes", "9", "Hoy", true,
    ]);
    expect([v.columnaManana.clave, v.columnaManana.diaNombre, v.columnaManana.numero, v.columnaManana.etiqueta, v.columnaManana.esHoy]).toEqual([
      "2026-11-10", "Martes", "10", "Mañana", false,
    ]);
  });

  test("texto de eventos en columna (text-base) y líneas dentro del ancho estimado", () => {
    for (const k of ORDEN_CATEGORIAS) expect(CATEGORIAS_TEMA[k].textoColumna).toContain("text-base");
    expect(TEXTO_TODO_DIA.textoColumna).toContain("text-base");
    const v = escritorio(LUNES_9);
    for (const it of v.columnaHoy.items) {
      expect(it.lineas.length).toBeLessThanOrEqual(2);
      for (const l of it.lineas) expect(l.length).toBeLessThanOrEqual(CAR.columnaHoy);
    }
    for (const it of v.columnaManana.items) {
      expect(it.lineas.length).toBeLessThanOrEqual(2);
      for (const l of it.lineas) expect(l.length).toBeLessThanOrEqual(CAR.columnaManana);
    }
  });
});

describe("columna izquierda: mes actual y mes siguiente", () => {
  test("mesDe, moverMes, valorMes y dos meses consecutivos (noviembre + diciembre, diciembre + enero)", () => {
    const nov = mesDe("2026-11-09");
    expect(nov).toEqual({ anio: 2026, mes: 11 });
    expect(moverMes(nov, 1)).toEqual({ anio: 2026, mes: 12 });
    expect(moverMes(nov, 2)).toEqual({ anio: 2027, mes: 1 });
    expect(moverMes({ anio: 2027, mes: 1 }, -1)).toEqual({ anio: 2026, mes: 12 });
    expect(valorMes({ anio: 2026, mes: 12 })).toBe(202612);

    const eventos = ficticiosParaRango("2026-11-01", 65);
    const m1 = modeloMes(HOY, nov, eventos, HOY);
    const m2 = modeloMes(HOY, moverMes(nov, 1), eventos, HOY);
    expect(m1.titulo).toBe("Noviembre 2026");
    expect(m2.titulo).toBe("Diciembre 2026");
    expect(m1.semanas.length).toBe(6);
    expect(m2.semanas.length).toBe(6);
    expect(cuadriculaMes(2026, 11).dias).toBe(42);
    expect(puntoDelDia(eventos, HOY)).not.toBe("");
    expect(deslizarMes(-50, 0)).toBe(1);
    expect(deslizarMes(50, 0)).toBe(-1);
  });
});

describe("detalle de evento y campos opcionales", () => {
  test("detalleEvento formatea título, fecha, horario, duración y renglonesDetalle", () => {
    const ev = validarEvento({
      id: "ev-1",
      titulo: "Audiencia de prueba con título largo para verificar envoltura en el modal de detalle",
      origen: "remoto",
      calendario: "despacho",
      todoElDia: false,
      inicioMs: LUNES_9,
      finMs: LUNES_9 + 90 * 60000,
      ubicacion: "Sala 4",
      descripcion: "Revisar expediente completo.",
      participantes: ["Ana", "Luis"],
      calendarId: "despacho@ejemplo",
    }, { origen: "remoto" });
    expect(CAMPOS_TEXTO_OPCIONALES).toContain("ubicacion");
    expect(fechaCompleta(HOY)).toBe("lunes 9 de noviembre de 2026");
    expect(duracionTexto(90)).toBe("1 h 30 min");
    const d = detalleEvento(validarLista([ev], { origen: "remoto" }), "ev-1")!;
    expect(d).not.toBeNull();
    expect(d.nombreCategoria).toBe("Despacho");
    expect(d.renglones.length).toBeGreaterThan(4);
    expect(d.altoCuerpo).toBeLessThanOrEqual(DISENO_ESCRITORIO.detalleCuerpoMax);
    expect(renglonesDetalle(d).contenido).toBeGreaterThan(0);
    expect(ficticiosParaSemana(HOY).length).toBeGreaterThan(0);
  });
});
