// Fase 4h (2026-11-09): tema cálido. Contraste texto/fondo, categorías con color distinto, píldoras,
// presupuesto GLES1 y que el compilador de PocketJS acepta TODOS los literales del tema.
import { test, expect, describe, beforeAll, afterAll } from "bun:test";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { CLASES, CATEGORIAS_TEMA, TEXTO_TODO_DIA, ORDEN_CATEGORIAS, PALETA, temaCategoria, paresDeContraste } from "../src/ui/tema.ts";
import { CATEGORIAS, validarEvento } from "../src/core/eventos.js";
import { ficticiosParaSemana, juegoFijo } from "../src/data/ficticios.js";
import { modeloVista } from "../src/ui/modelo.js";
import { rangoSemana, mesAnioSemana } from "../src/core/es.js";
import { semanaDe } from "../src/core/civil.js";

const RAIZ = resolve(import.meta.dir, "..");
const UP = resolve(RAIZ, "upstream/pocketjs");

// --- WCAG 2.x: luminancia relativa y razón de contraste ---------------------------------------
function rgb(hex: string): [number, number, number] {
  const m = /^#([0-9A-Fa-f]{6})$/.exec(hex);
  if (!m) throw new Error("color no admitido en la prueba (se espera #RRGGBB opaco): " + hex);
  const n = parseInt(m[1]!, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function luminancia(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}
/** Colores de fondo de un literal: bg-[#…] (sin variante) y paradas de degradado. */
function fondos(clase: string): string[] {
  return clase.split(/\s+/).filter((t) => /^(bg|from|via|to)-\[#[0-9A-Fa-f]{6}\]$/.test(t)).map((t) => t.slice(t.indexOf("[") + 1, -1));
}
function colorTexto(clase: string): string {
  const t = clase.split(/\s+/).filter((x) => /^text-\[#[0-9A-Fa-f]{6}\]$/.test(x));
  if (t.length !== 1) throw new Error("se espera un text-[#…] en: " + clase);
  return t[0]!.slice(6, -1);
}
const distancia = (a: string, b: string) => { const p = rgb(a), q = rgb(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };

/** Todos los literales de clase del tema. */
function literales(): string[] {
  const out = new Set<string>([...Object.values(CLASES), ...Object.values(TEXTO_TODO_DIA)]);
  for (const k of ORDEN_CATEGORIAS) for (const [campo, v] of Object.entries(CATEGORIAS_TEMA[k])) if (typeof v === "string" && campo !== "nombre") out.add(v);
  return [...out];
}

describe("tema: contraste (WCAG AA, 4,5:1 para todo el texto, también el grande)", () => {
  test("cada par texto/fondo visible llega a 4,5:1 (en degradados, contra cada parada)", () => {
    const malos: string[] = [];
    const pares = paresDeContraste();
    expect(pares.length).toBeGreaterThan(50);
    for (const [que, fondo, texto] of pares) {
      const fs = fondos(fondo);
      expect(fs.length).toBeGreaterThan(0);
      for (const f of fs) { const c = contraste(f, colorTexto(texto)); if (c < 4.5) malos.push(`${que}: ${colorTexto(texto)} sobre ${f} = ${c.toFixed(2)}`); }
    }
    expect(malos).toEqual([]);
  });
  test("la cuadrícula es sutil (borde poco contrastado con el papel) y el papel es cálido (R > B)", () => {
    expect(contraste(PALETA.linea!, PALETA.papel!)).toBeLessThan(1.4);
    for (const c of [PALETA.papel!, PALETA.panel!, PALETA.hoyColumna!]) { const [r, , b] = rgb(c); expect(r).toBeGreaterThan(b); }
  });
  test("la calculadora de contraste da los valores de referencia", () => {
    expect(contraste("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contraste("#777777", "#FFFFFF")).toBeCloseTo(4.48, 2);
  });
});

describe("tema: categorías", () => {
  test("cuatro categorías del modelo con tema propio, en el mismo orden", () => {
    expect([...CATEGORIAS]).toEqual(["trabajo", "clases", "audiencias", "personal"]);
    expect([...ORDEN_CATEGORIAS]).toEqual([...CATEGORIAS]);
    expect(ORDEN_CATEGORIAS.map((k) => CATEGORIAS_TEMA[k].nombre)).toEqual(["Trabajo", "Clases", "Audiencias", "Personal"]);
    expect(temaCategoria("desconocida")).toBe(CATEGORIAS_TEMA.personal);
  });
  test("colores de barra y de tarjeta claramente distintos entre categorías y del acento terracota", () => {
    const barras = ORDEN_CATEGORIAS.map((k) => CATEGORIAS_TEMA[k].colores.barra);
    const suaves = ORDEN_CATEGORIAS.map((k) => CATEGORIAS_TEMA[k].colores.suave);
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
      expect(distancia(barras[i]!, barras[j]!)).toBeGreaterThan(100);
      expect(distancia(suaves[i]!, suaves[j]!)).toBeGreaterThan(15);
    }
    for (const b of barras) expect(distancia(b, PALETA.acento!)).toBeGreaterThan(100);
  });
  test("las clases de cada categoría usan de verdad sus colores (barra, tarjeta, tinta)", () => {
    for (const k of ORDEN_CATEGORIAS) {
      const t = CATEGORIAS_TEMA[k];
      expect(fondos(t.barra)).toEqual([t.colores.barra]);
      expect(fondos(t.tarjetaPanel)).toEqual([t.colores.suave]);
      expect(fondos(t.tarjetaColumnaTodoDia)).toEqual([t.colores.barra]);
      expect(colorTexto(t.texto)).toBe(t.colores.tinta);
      expect(t.tarjetaPanel).toContain("rounded-lg");
      expect(t.tarjetaPanelAhora).toContain(`border-2 border-[${PALETA.acento}]`);
    }
  });
  test("datos ficticios: todos con categoría válida, ficticio:true y [F]; las cuatro aparecen en la semana", () => {
    const semana = ficticiosParaSemana("2026-11-09") as { categoria: string; ficticio: boolean; titulo: string }[];
    for (const e of [...semana, ...(juegoFijo() as typeof semana)]) {
      expect(CATEGORIAS).toContain(e.categoria);
      expect(e.ficticio).toBe(true);
      expect(e.titulo.startsWith("[F] ")).toBe(true);
    }
    expect(new Set(semana.map((e) => e.categoria))).toEqual(new Set(CATEGORIAS));
    expect(() => validarEvento({ id: "x", titulo: "[F] x", ficticio: true, categoria: "real", todoElDia: true, inicio: "2026-11-09", finExclusivo: "2026-11-10" })).toThrow(/categoría/);
  });
  test("el modelo pasa la categoría a panel y columnas", () => {
    const v = modeloVista(Date.UTC(2026, 10, 10, 13, 0), ficticiosParaSemana("2026-11-10"));
    expect(v.panel.items.find((i) => i.id === "g-audiencia")?.categoria).toBe("audiencias");
    expect(v.dias[1]!.items.map((i) => i.categoria)).toEqual(["audiencias", "personal"]);
  });
});

describe("tema: cabecera, píldoras, hoy y «ahora»", () => {
  test("píldoras: rounded-full con w/h fijos en el mismo literal y estado active: visible", () => {
    for (const p of [CLASES.pildora, CLASES.pildoraHoyFuera, CLASES.mesBoton]) {
      expect(p).toMatch(/\bw-\[\d+\] h-\[\d+\] rounded-full\b/);
      expect(p).toMatch(/\bactive:bg-\[#[0-9A-F]{6}\]/);
      expect(contraste(fondos(p)[0]!, fondos(p.replace(/bg-\[#[0-9A-F]{6}\] active:/, ""))[0]!)).toBeGreaterThan(1.1);
    }
    const app = readFileSync(resolve(RAIZ, "app/calendario/app.tsx"), "utf8");
    expect(app.match(/class=\{C\.pildora\} focusable onPress/g)?.length).toBe(2);
    // Fase 4i: «Hoy» se vuelve ámbar cuando la vista no empieza hoy (desplazamiento en días ≠ 0).
    expect(app).toContain("class={v().dias === 0 ? C.pildora : C.pildoraHoyFuera} focusable onPress={() => ir(ACCIONES.hoy)}");
    // Fase 4j: sin píldora «Mes»; el mes fijo del panel tiene sus « » de 44 × 44.
    expect(app).not.toContain("pildoraMes");
    expect(app.match(/class=\{C\.mesBoton\} focusable onPress=\{\(\) => hojearMes\(-?1\)\}/g)?.length).toBe(2);
  });
  test("hoy: círculo de acento (rounded-full fijo) en la cabecera de su columna, además del tinte", () => {
    // Fase 4i: círculo de 40 px en las 3 columnas anchas (antes 28 px en 7 columnas).
    expect(CLASES.circuloHoy).toMatch(/w-\[40\] h-\[40\] rounded-full .*bg-\[#C2410C\]/);
    expect(fondos(CLASES.columnaHoy)).not.toEqual(fondos(CLASES.columna));
    const v = modeloVista(Date.UTC(2026, 10, 11, 15, 0), ficticiosParaSemana("2026-11-11"));
    expect(v.dias.map((d) => [d.diaCorto, d.numero, d.esHoy])).toEqual([
      ["lun", "9", false], ["mar", "10", false], ["mié", "11", true], ["jue", "12", false], ["vie", "13", false], ["sáb", "14", false], ["dom", "15", false],
    ]);
  });
  test("indicador «ahora»: antes del primer evento con hora que no ha terminado; al final si ya pasaron; marca el que está en curso", () => {
    const eventos = ficticiosParaSemana("2026-11-09"); // lunes: yoga 7–8, pan 9:30–10, equipo 11–12
    const a10 = modeloVista(Date.UTC(2026, 10, 9, 15, 0), eventos).panel; // 10:00 en Guayaquil
    expect(a10.items.map((i) => [i.id, i.lineaAntes, i.enCurso])).toEqual([["g-yoga", false, false], ["g-pan", false, false], ["g-equipo", true, false]]);
    expect(a10.lineaAlFinal).toBe(false);
    const a1130 = modeloVista(Date.UTC(2026, 10, 9, 16, 30), eventos).panel;
    expect(a1130.items.find((i) => i.enCurso)?.id).toBe("g-equipo");
    expect(a1130.items.filter((i) => i.lineaAntes).map((i) => i.id)).toEqual(["g-equipo"]);
    const a23 = modeloVista(Date.UTC(2026, 10, 10, 4, 0), eventos).panel; // 23:00
    expect(a23.items.some((i) => i.lineaAntes)).toBe(false);
    expect(a23.lineaAlFinal).toBe(true);
    expect(modeloVista(Date.UTC(2026, 10, 9, 15, 0), []).panel.lineaAlFinal).toBe(false);
  });
  test("cabecera: mes/año grande y rango compacto que cabe (≤ 35 caracteres a text-lg en ~350 px)", () => {
    expect(rangoSemana(semanaDe("2026-11-09"))).toBe("9–15 de noviembre");
    expect(rangoSemana(semanaDe("2026-12-01"))).toBe("30 de noviembre – 6 de diciembre");
    expect(rangoSemana(semanaDe("2026-12-30"))).toBe("28 dic 2026 – 3 ene 2027");
    expect(mesAnioSemana(semanaDe("2026-12-30"))).toBe("Diciembre 2026");
    let max = 0;
    for (let d = Date.UTC(2026, 0, 1); d < Date.UTC(2029, 0, 1); d += 7 * 86400000) max = Math.max(max, rangoSemana(semanaDe(new Date(d).toISOString().slice(0, 10))).length);
    expect(max).toBeLessThanOrEqual(35);
    expect(CLASES.mesAnio).toContain("text-4xl");
  });
});

describe("tema: subset GLES1 y compilación real", () => {
  test("presupuesto: sin sombras, opacidad, animaciones ni transiciones; un solo degradado (cardinal)", () => {
    const todo = literales().join(" ").split(/\s+/);
    expect(todo.filter((t) => /^(shadow|opacity-|animate-|transition|duration-|blur|rotate|scale)/.test(t))).toEqual([]);
    const grad = literales().filter((l) => /bg-gradient-to-/.test(l));
    expect(grad).toEqual([CLASES.cabecera]);
    expect(grad[0]).toMatch(/bg-gradient-to-(t|b|l|r)\b/);
    for (const l of literales()) if (/\brounded-full\b/.test(l)) expect(l).toMatch(/\bw-\[\d+\]/), expect(l).toMatch(/\bh-\[\d+\]/);
  });
  test("app.tsx no tiene literales de clase propios: todo sale de src/ui/tema.ts", () => {
    const app = readFileSync(resolve(RAIZ, "app/calendario/app.tsx"), "utf8");
    expect(app).not.toMatch(/class="/);
    expect(app).not.toMatch(/\b(bg|text)-(white|slate|blue|red|amber|green)-?/);
  });

  let dir = "";
  let salida = "";
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "calendario-tema-"));
    const p = Bun.spawnSync([process.execPath, join(UP, "tools/pocket.ts"), "compile", "--manifest", "app/calendario/pocket.app.json", "--project-root", ".",
      "--target", "perfiles/ipad2-ios9-dev/pocket.host.json", "--outdir", join(dir, "build"), "--output", join(dir, "calendario.pocket")], { cwd: RAIZ });
    salida = p.stdout.toString() + p.stderr.toString();
    if (p.exitCode !== 0) throw new Error("pocket compile falló:\n" + salida);
  }, 120000);
  afterAll(() => { if (dir) rmSync(dir, { recursive: true, force: true }); });

  test("pocket compile no rechaza ningún literal y CADA literal del tema es un registro de estilo", () => {
    expect(salida).not.toContain("does not compile");
    const tabla = readFileSync(join(dir, "build", "calendario-ipad2-main.styles.ts"), "utf8");
    const faltan = literales().filter((l) => !tabla.includes(JSON.stringify(l)));
    expect(faltan).toEqual([]);
  });
});
