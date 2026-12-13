// Comprobación de alcance de condicionales del preprocesador en el C del fork (corrección N4e).
//
// N4e falló en el Mac con `host.c:1302: use of undeclared identifier 'g_package_error'`: el identificador
// se declara dentro de `#ifdef POCKET_PACKAGE_RUNTIME` y el código nuevo de N4d lo usaba fuera. En Windows
// no hay compilador C, así que esto NO es una compilación: es un análisis que detecta esa clase de error
// (declaración a nivel de archivo dentro de un condicional, uso fuera de él). La compilación con -Werror
// sigue siendo la del Mac (paso «runtime-sintaxis», el primero del plan).
//
//   bun --no-env-file nativo/herramientas/alcance_c.ts nativo/ipad2-ios9/host.c [...]
//
// Modelo: cada línea tiene la pila de condiciones que la rodean («X», «!X», «if:<expr>», «!if:<expr>»).
// Una declaración vale para los usos cuya pila contiene la suya. Dos declaraciones del mismo nombre en
// ramas complementarias (X / !X con el mismo prefijo) cuentan como una sin esa condición.
import { readFileSync } from "node:fs";

export interface Hallazgo { nombre: string; linea: number; declaradaEn: number[]; condicionesDeclaracion: string[]; condicionesUso: string[] }

/** Quita comentarios y literales de cadena/carácter conservando los saltos de línea. */
export function sinComentarios(c: string): string {
  let out = "";
  for (let i = 0; i < c.length; ) {
    const d = c.slice(i, i + 2);
    if (d === "/*") { const f = c.indexOf("*/", i + 2); const fin = f < 0 ? c.length : f + 2; out += c.slice(i, fin).replace(/[^\n]/g, " "); i = fin; }
    else if (d === "//") { const f = c.indexOf("\n", i); const fin = f < 0 ? c.length : f; out += " ".repeat(fin - i); i = fin; }
    else if (c[i] === '"' || c[i] === "'") {
      const q = c[i]!; let j = i + 1;
      while (j < c.length && c[j] !== q && c[j] !== "\n") j += c[j] === "\\" ? 2 : 1;
      out += q + " ".repeat(Math.max(0, j - i - 1)) + (c[j] === q ? q : ""); i = c[j] === q ? j + 1 : j;
    } else { out += c[i]; i += 1; }
  }
  return out;
}

interface Linea { n: number; texto: string; pila: string[] }

export function lineasConCondicion(fuente: string): Linea[] {
  const lineas = sinComentarios(fuente.replace(/\r\n/g, "\n")).split("\n");
  const pila: string[] = [];
  const out: Linea[] = [];
  const negar = (c: string) => (c.startsWith("!") ? c.slice(1) : `!${c}`);
  lineas.forEach((t, i) => {
    const m = /^\s*#\s*(ifdef|ifndef|if|elif|else|endif)\b\s*(.*)$/.exec(t);
    if (m) {
      const [, d, resto] = m;
      const expr = resto!.trim();
      if (d === "ifdef") pila.push(expr);
      else if (d === "ifndef") pila.push(`!${expr}`);
      else if (d === "if") pila.push(/^defined\s*\(?\s*(\w+)\s*\)?$/.test(expr) ? expr.replace(/^defined\s*\(?\s*(\w+)\s*\)?$/, "$1") : `if:${expr}`);
      else if (d === "elif") { const prev = pila.pop(); if (prev === undefined) throw new Error(`línea ${i + 1}: #elif sin #if`); pila.push(`if:${expr}&&${negar(prev)}`); }
      else if (d === "else") { const prev = pila.pop(); if (prev === undefined) throw new Error(`línea ${i + 1}: #else sin #if`); pila.push(negar(prev)); }
      else { if (!pila.pop()) throw new Error(`línea ${i + 1}: #endif sin #if`); }
      return;
    }
    out.push({ n: i + 1, texto: t, pila: [...pila] });
  });
  if (pila.length) throw new Error(`condicionales sin cerrar: ${pila.join(", ")}`);
  return out;
}

/**
 * Declaraciones a nivel de archivo: variables y funciones `static`, y `extern` (columna 0). Las macros NO:
 * pueden llegar por -D desde la línea de órdenes (POCKET_LOGICAL_WIDTH, POCKET_BUILD_ID…).
 */
export function declaraciones(lineas: Linea[]): Map<string, Linea[]> {
  const d = new Map<string, Linea[]>();
  const anotar = (nombre: string, l: Linea) => { if (!d.has(nombre)) d.set(nombre, []); d.get(nombre)!.push(l); };
  for (const l of lineas) {
    const t = l.texto;
    let m = /^(?:static|extern)\b[^=;(]*?\b([A-Za-z_]\w*)\s*(?:\[[^\]]*\]\s*)*(?:=|;)/.exec(t);
    if (m) { anotar(m[1]!, l); continue; }
    m = /^(?:static|extern)\b[^=;]*?\b([A-Za-z_]\w*)\s*\(/.exec(t);
    if (m) anotar(m[1]!, l);
  }
  return d;
}

const incluida = (a: string[], b: string[]) => { const resto = [...b]; return a.every((x) => { const i = resto.indexOf(x); if (i < 0) return false; resto.splice(i, 1); return true; }); };

/** Condiciones efectivas de un nombre: une ramas complementarias (X/!X con el mismo prefijo). */
function efectivas(decl: Linea[]): string[][] {
  let sets = decl.map((l) => l.pila);
  for (let cambio = true; cambio; ) {
    cambio = false;
    fuera: for (let i = 0; i < sets.length; i++) for (let j = i + 1; j < sets.length; j++) {
      const a = sets[i]!, b = sets[j]!;
      if (a.length === b.length && a.length && a.slice(0, -1).join("\u0000") === b.slice(0, -1).join("\u0000") && (a.at(-1) === `!${b.at(-1)}` || b.at(-1) === `!${a.at(-1)}`)) {
        sets = [...sets.filter((_, k) => k !== i && k !== j), a.slice(0, -1)];
        cambio = true;
        break fuera;
      }
    }
  }
  return sets;
}

/** Usos de nombres declarados en un condicional desde líneas cuya pila no contiene esa condición. */
export function comprobarAlcance(fuente: string): Hallazgo[] {
  const lineas = lineasConCondicion(fuente);
  const decl = declaraciones(lineas);
  const condicionadas = [...decl].filter(([, ls]) => ls.every((l) => l.pila.length > 0));
  const hallazgos: Hallazgo[] = [];
  for (const [nombre, ls] of condicionadas) {
    const sets = efectivas(ls);
    if (sets.some((s) => s.length === 0)) continue;
    const patron = new RegExp(`\\b${nombre}\\b`);
    for (const l of lineas) {
      if (!patron.test(l.texto) || ls.includes(l)) continue;
      if (!sets.some((s) => incluida(s, l.pila))) {
        hallazgos.push({ nombre, linea: l.n, declaradaEn: ls.map((x) => x.n), condicionesDeclaracion: sets.map((s) => s.join(" && ")), condicionesUso: l.pila });
      }
    }
  }
  return hallazgos.sort((a, b) => a.linea - b.linea);
}

if (import.meta.main) {
  const archivos = Bun.argv.slice(2);
  let total = 0;
  for (const a of archivos) {
    const h = comprobarAlcance(readFileSync(a, "utf8"));
    for (const x of h) console.error(`${a}:${x.linea}: '${x.nombre}' se declara solo bajo [${x.condicionesDeclaracion.join(" | ")}] (línea ${x.declaradaEn.join(", ")}) y aquí se usa bajo [${x.condicionesUso.join(" && ") || "sin condición"}]`);
    total += h.length;
  }
  if (total) process.exit(1);
  console.log(`alcance de #ifdef: ${archivos.length} archivo(s), 0 usos fuera de alcance`);
}
