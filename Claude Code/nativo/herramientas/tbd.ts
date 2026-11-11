// Lector de stubs TAPI (.tbd) para resolver símbolos por arquitectura.
//
// Formatos que entiende:
//   - v1 (Xcode 7: documento que empieza por `---` sin etiqueta), v2 (`--- !tapi-tbd-v2`) y v3
//     (`--- !tapi-tbd-v3`): claves `archs`, `install-name`, `exports[].archs`, `symbols`,
//     `objc-classes`, `objc-ivars`, `weak-def-symbols`, `thread-local-symbols`, `re-exports`.
//   - v4 (`--- !tapi-tbd`, `tbd-version: 4`): `targets` en vez de `archs` (lo que escribe el upstream y
//     generarTbd de perfiles/ipad2-ios9-dev/manifiesto.ts).
// Varios documentos en un archivo (bibliotecas reexportadas en línea) se devuelven por separado.
//
// No es un lector YAML general: acepta el subconjunto que escriben las herramientas de Apple (claves
// `clave: valor`, secuencias de bloque con `- ` y secuencias en flujo `[ a, b ]` que pueden ocupar varias
// líneas, valores con comillas simples o dobles). Ante una línea que no reconoce, falla con su número de
// línea en vez de adivinar. No sustituye a ld: el enlace real en el Mac es la prueba.

export interface DocumentoTbd {
  readonly version: 1 | 2 | 3 | 4;
  readonly installName: string;
  readonly archs: readonly string[];
  /** Símbolos exportados por arquitectura, ya con el prefijo `_` de Mach-O. */
  readonly exportsPorArch: ReadonlyMap<string, ReadonlySet<string>>;
  /** install-names reexportados por arquitectura. */
  readonly reexportsPorArch: ReadonlyMap<string, readonly string[]>;
  /**
   * Arquitecturas conocidas que aparecen en `exports[].archs` pero no en `archs` del documento (los TBD
   * de Xcode 7 llevan, por ejemplo, secciones armv7k en el libSystem de iPhoneOS9.3.sdk). ld64 solo usa
   * las secciones de la arquitectura que enlaza, así que se ignoran: no se asignan a ninguna arquitectura.
   */
  readonly archsSoloEnExports: readonly string[];
}

/** Nombres de arquitectura Mach-O que puede llevar un TBD de Apple. Cualquier otro sigue siendo error. */
export const ARCHS_CONOCIDAS: ReadonlySet<string> = new Set([
  "armv6", "armv7", "armv7s", "armv7k", "armv7m", "armv7em", "arm64", "arm64e", "arm64_32", "i386", "x86_64", "x86_64h",
]);

const etiqueta = (linea: string): 1 | 2 | 3 | 4 | null => {
  const t = linea.trim();
  if (t === "---") return 1;
  if (t === "--- !tapi-tbd-v2") return 2;
  if (t === "--- !tapi-tbd-v3") return 3;
  if (t === "--- !tapi-tbd") return 4;
  return null;
};

function escalar(texto: string): string {
  const t = texto.trim();
  if ((t.startsWith("'") && t.endsWith("'")) || (t.startsWith('"') && t.endsWith('"'))) {
    return t.length >= 2 ? t.slice(1, -1).replace(/''/g, "'") : t;
  }
  return t;
}

/** Parte `a, 'b,c', d` respetando comillas. */
function elementos(interior: string): string[] {
  const out: string[] = [];
  let actual = "";
  let comilla: string | null = null;
  for (const ch of interior) {
    if (comilla) {
      actual += ch;
      if (ch === comilla) comilla = null;
    } else if (ch === "'" || ch === '"') {
      comilla = ch;
      actual += ch;
    } else if (ch === ",") {
      if (actual.trim()) out.push(escalar(actual));
      actual = "";
    } else actual += ch;
  }
  if (comilla) throw new Error("comilla sin cerrar en una secuencia");
  if (actual.trim()) out.push(escalar(actual));
  return out;
}

type Valor = string | string[] | Bloque[];
interface Bloque { [clave: string]: Valor }

interface Linea { n: number; sangria: number; texto: string }

/** Une en una sola línea lógica las secuencias en flujo que ocupan varias líneas. */
function lineasLogicas(lineas: Linea[]): Linea[] {
  const out: Linea[] = [];
  for (let i = 0; i < lineas.length; i++) {
    let l = lineas[i]!;
    let abiertos = contarCorchetes(l.texto);
    while (abiertos > 0) {
      i++;
      if (i >= lineas.length) throw new Error(`línea ${l.n}: secuencia [ ... ] sin cerrar`);
      const sig = lineas[i]!;
      l = { n: l.n, sangria: l.sangria, texto: `${l.texto} ${sig.texto.trim()}` };
      abiertos = contarCorchetes(l.texto);
    }
    out.push(l);
  }
  return out;
}

function contarCorchetes(t: string): number {
  let n = 0;
  let comilla: string | null = null;
  for (const ch of t) {
    if (comilla) { if (ch === comilla) comilla = null; continue; }
    if (ch === "'" || ch === '"') comilla = ch;
    else if (ch === "[") n++;
    else if (ch === "]") n--;
  }
  return n;
}

function valorEnLinea(resto: string, n: number): string | string[] | null {
  const r = resto.trim();
  if (r === "") return null; // el valor es un bloque en las líneas siguientes
  if (r.startsWith("[")) {
    if (!r.endsWith("]")) throw new Error(`línea ${n}: secuencia mal cerrada`);
    return elementos(r.slice(1, -1));
  }
  if (r.startsWith("{")) return r; // mapas en flujo (p. ej. uuids): se conservan como texto
  return escalar(r);
}

/** Lee un mapa a partir de `inicio`, con todas sus claves en la columna `sangria`. */
function leerMapa(ls: Linea[], inicio: number, sangria: number): [Bloque, number] {
  const mapa: Bloque = {};
  let i = inicio;
  while (i < ls.length) {
    const l = ls[i]!;
    if (l.sangria < sangria) break;
    if (l.sangria > sangria) throw new Error(`línea ${l.n}: sangría inesperada`);
    if (l.texto.startsWith("- ")) break;
    const m = /^([A-Za-z0-9_$.-]+):(.*)$/.exec(l.texto);
    if (!m) throw new Error(`línea ${l.n}: no es "clave: valor": ${l.texto.slice(0, 60)}`);
    const clave = m[1]!;
    const v = valorEnLinea(m[2]!, l.n);
    i++;
    if (v !== null) { mapa[clave] = v; continue; }
    // Bloque: secuencia de mapas (`- clave: v`) o de escalares (`- v`).
    if (i >= ls.length || ls[i]!.sangria < sangria) { mapa[clave] = ""; continue; }
    const s = ls[i]!.sangria;
    if (!ls[i]!.texto.startsWith("- ")) throw new Error(`línea ${ls[i]!.n}: se esperaba una secuencia "- "`);
    const items: Bloque[] = [];
    const escalares: string[] = [];
    while (i < ls.length && ls[i]!.sangria === s && ls[i]!.texto.startsWith("- ")) {
      const primera = ls[i]!;
      const cuerpo = primera.texto.slice(2);
      if (/^[A-Za-z0-9_$.-]+:/.test(cuerpo)) {
        const sub: Linea[] = [{ n: primera.n, sangria: s + 2, texto: cuerpo }];
        i++;
        while (i < ls.length && ls[i]!.sangria > s) { sub.push(ls[i]!); i++; }
        const [b, fin] = leerMapa(sub, 0, s + 2);
        if (fin !== sub.length) throw new Error(`línea ${sub[fin]!.n}: estructura no reconocida`);
        items.push(b);
      } else {
        escalares.push(escalar(cuerpo));
        i++;
      }
    }
    if (items.length && escalares.length) throw new Error(`línea ${l.n}: secuencia mixta`);
    mapa[clave] = items.length ? items : escalares;
  }
  return [mapa, i];
}

const lista = (v: Valor | undefined): string[] => (Array.isArray(v) && v.every((x) => typeof x === "string") ? (v as string[]) : typeof v === "string" && v ? [v] : []);

/** v4: `armv7-ios` → `armv7`. */
const archDeTarget = (t: string) => t.replace(/-(ios|ios-simulator|macos|tvos|watchos)$/, "");

function documento(version: 1 | 2 | 3 | 4, mapa: Bloque, n: number): DocumentoTbd {
  const installName = typeof mapa["install-name"] === "string" ? (mapa["install-name"] as string) : "";
  if (!installName) throw new Error(`documento de la línea ${n}: falta install-name`);
  const archs = version === 4 ? lista(mapa.targets).map(archDeTarget) : lista(mapa.archs);
  if (!archs.length) throw new Error(`documento de la línea ${n}: no declara arquitecturas`);
  const exportsPorArch = new Map<string, Set<string>>();
  const reexportsPorArch = new Map<string, string[]>();
  for (const a of archs) {
    if (!ARCHS_CONOCIDAS.has(a)) throw new Error(`${installName}: arquitectura desconocida ${a}`);
    exportsPorArch.set(a, new Set()); reexportsPorArch.set(a, []);
  }
  const soloEnExports = new Set<string>();
  const secciones = [...(Array.isArray(mapa.exports) ? (mapa.exports as Bloque[]) : []),
    ...(version === 4 && Array.isArray(mapa["reexported-libraries"]) ? (mapa["reexported-libraries"] as Bloque[]) : [])];
  for (const sec of secciones) {
    if (typeof sec !== "object") continue;
    const aplica = version === 4 ? lista(sec.targets).map(archDeTarget) : lista(sec.archs);
    const simbolos = [...lista(sec.symbols), ...lista(sec["weak-def-symbols"]), ...lista(sec["weak-symbols"]), ...lista(sec["thread-local-symbols"])];
    // v1/v2 escriben las clases con `_` delante; v3/v4 sin él.
    const quitar = (s: string) => (version <= 2 && s.startsWith("_") ? s.slice(1) : s);
    for (const c of lista(sec["objc-classes"]).map(quitar)) simbolos.push(`_OBJC_CLASS_$_${c}`, `_OBJC_METACLASS_$_${c}`);
    for (const c of lista(sec["objc-eh-types"]).map(quitar)) simbolos.push(`_OBJC_EHTYPE_$_${c}`);
    for (const c of lista(sec["objc-ivars"]).map(quitar)) simbolos.push(`_OBJC_IVAR_$_${c}`);
    const reex = [...lista(sec["re-exports"]), ...lista(sec.libraries)];
    for (const a of aplica) {
      const conj = exportsPorArch.get(a);
      if (!conj) {
        // Antes esto era un error y abortó N4 (2026-11-08) antes de llegar a ld; ver docs/NATIVO_IPAD2_IOS9.md §7.
        if (!ARCHS_CONOCIDAS.has(a)) throw new Error(`${installName}: exports para la arquitectura desconocida ${a}`);
        soloEnExports.add(a);
        continue;
      }
      for (const s of simbolos) conj.add(s);
      reexportsPorArch.get(a)!.push(...reex);
    }
  }
  return { version, installName, archs, exportsPorArch, reexportsPorArch, archsSoloEnExports: [...soloEnExports].sort() };
}

export function leerTbd(texto: string): DocumentoTbd[] {
  const crudas = texto.replace(/\r\n/g, "\n").split("\n");
  const docs: DocumentoTbd[] = [];
  let version: 1 | 2 | 3 | 4 | null = null;
  let actual: Linea[] = [];
  let inicio = 0;
  const cerrar = () => {
    if (version === null) return;
    const ls = lineasLogicas(actual);
    const [mapa, fin] = leerMapa(ls, 0, 0);
    if (fin !== ls.length) throw new Error(`línea ${ls[fin]!.n}: estructura no reconocida`);
    docs.push(documento(version, mapa, inicio));
    version = null;
    actual = [];
  };
  crudas.forEach((cruda, idx) => {
    const n = idx + 1;
    const sinComentario = cruda.replace(/\s+#.*$/, "");
    if (/^\s*#/.test(cruda) || !sinComentario.trim()) return;
    const v = etiqueta(sinComentario);
    if (v !== null) { cerrar(); version = v; inicio = n; return; }
    if (sinComentario.trim() === "...") { cerrar(); return; }
    if (version === null) throw new Error(`línea ${n}: contenido fuera de un documento TBD`);
    const sangria = sinComentario.length - sinComentario.trimStart().length;
    actual.push({ n, sangria, texto: sinComentario.trim() });
  });
  cerrar();
  if (!docs.length) throw new Error("no hay ningún documento TBD");
  return docs;
}

/**
 * Resuelve símbolos indefinidos contra un conjunto de bibliotecas enlazadas (por install-name) y sus
 * reexportaciones, para una arquitectura. Devuelve, por símbolo, la biblioteca que lo exporta o null.
 */
export function resolverSimbolos(
  requeridos: Iterable<string>,
  enlazadas: readonly string[],
  documentos: readonly DocumentoTbd[],
  arch = "armv7",
): Map<string, string | null> {
  const porNombre = new Map(documentos.map((d) => [d.installName, d]));
  const visibles: DocumentoTbd[] = [];
  const pendientes = [...enlazadas];
  const vistos = new Set<string>();
  while (pendientes.length) {
    const nombre = pendientes.shift()!;
    if (vistos.has(nombre)) continue;
    vistos.add(nombre);
    const d = porNombre.get(nombre);
    if (!d) continue;
    if (!d.archs.includes(arch)) continue;
    visibles.push(d);
    pendientes.push(...(d.reexportsPorArch.get(arch) ?? []));
  }
  const out = new Map<string, string | null>();
  for (const s of requeridos) {
    const d = visibles.find((x) => x.exportsPorArch.get(arch)?.has(s));
    out.set(s, d ? d.installName : null);
  }
  return out;
}

/** install-names que se enlazaron pero cuyo .tbd no está entre los documentos leídos. */
export function reexportsSinDocumento(enlazadas: readonly string[], documentos: readonly DocumentoTbd[], arch = "armv7"): string[] {
  const nombres = new Set(documentos.map((d) => d.installName));
  const faltan = new Set<string>();
  const pend = [...enlazadas];
  const vistos = new Set<string>();
  while (pend.length) {
    const n = pend.shift()!;
    if (vistos.has(n)) continue;
    vistos.add(n);
    if (!nombres.has(n)) { faltan.add(n); continue; }
    const d = documentos.find((x) => x.installName === n)!;
    pend.push(...(d.reexportsPorArch.get(arch) ?? []));
  }
  return [...faltan].sort();
}
