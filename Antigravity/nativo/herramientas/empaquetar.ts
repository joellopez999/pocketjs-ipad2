// Empaquetado del fork ipad2-ios9: .app y .ipa deterministas a partir de un ejecutable ARMv7 REAL.
//
// - El ejecutable se lee como bytes y pasa comprobarEjecutable (macho.ts) antes de copiar nada: un texto,
//   un placeholder, un Mach-O de otra arquitectura o sin las secciones del guest se rechazan.
// - Info.plist sale de perfiles/ipad2-ios9-dev/contrato.ts (UIDeviceFamily 2) y el contenido del .ipa
//   se contrasta con comprobarIpa: no entra el instalador iOS 6 del iPod ni sus imágenes de arranque.
// - Iconos e imagen de arranque son PNG generados aquí sin dependencias (zlib de Bun/Node).
// - El .ipa es un ZIP sin compresión con fecha fija: mismos bytes de entrada, mismos bytes de salida.
// - El .ipa lleva el .app FIRMADO COMO BUNDLE por codesign (ver «dos fases» abajo; corrección N4c).
//
// Empaquetar NO es instalar: INSTALACION.soportada es false y este módulo no habla con ningún dispositivo.
import { createHash } from "node:crypto";
import { deflateSync } from "node:zlib";
import { mkdirSync, readFileSync, rmSync, writeFileSync, chmodSync, readdirSync, lstatSync } from "node:fs";
import { join } from "node:path";
import { archivosAppSinFirmar, CODE_RESOURCES, comprobarIpa, ICONOS, IMAGEN_ARRANQUE, infoPlist, INSTALACION, PERFIL_ID, rutaApp, type Identidad } from "../../perfiles/ipad2-ios9-dev/contrato.ts";
import { comprobarEjecutable, DYLIBS_HOST, DYLIB_LIBGCC, type Expectativas } from "./macho.ts";
import { verificarFirma, comprobarCodeResources } from "./firma.ts";

const sha256 = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

// ---------------------------------------------------------------------------------------------------
// PNG RGBA 8 bits.
const TABLA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
export function crc32(b: Uint8Array, crc = 0): number {
  let c = crc ^ 0xffffffff;
  for (let i = 0; i < b.length; i++) c = TABLA_CRC[(c ^ b[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
const u32be = (n: number) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n >>> 0, false); return b; };
const concat = (partes: Uint8Array[]) => {
  const out = new Uint8Array(partes.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of partes) { out.set(p, o); o += p.length; }
  return out;
};
const ascii = (t: string) => new TextEncoder().encode(t);
function bloque(tipo: string, datos: Uint8Array): Uint8Array {
  const t = ascii(tipo);
  return concat([u32be(datos.length), t, datos, u32be(crc32(concat([t, datos])))]);
}
export function png(ancho: number, alto: number, pixel: (x: number, y: number) => [number, number, number]): Uint8Array {
  const filas = new Uint8Array(alto * (1 + ancho * 4));
  for (let y = 0; y < alto; y++) {
    const base = y * (1 + ancho * 4);
    filas[base] = 0;
    for (let x = 0; x < ancho; x++) {
      const [r, g, b] = pixel(x, y);
      filas.set([r, g, b, 255], base + 1 + x * 4);
    }
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, ancho); dv.setUint32(4, alto);
  ihdr.set([8, 6, 0, 0, 0], 8);
  return concat([
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloque("IHDR", ihdr),
    bloque("IDAT", new Uint8Array(deflateSync(filas, { level: 9 }))),
    bloque("IEND", new Uint8Array()),
  ]);
}

const FONDO: [number, number, number] = [11, 18, 32];
/** Icono: hoja de calendario blanca con banda roja y cuadrícula, sobre fondo oscuro. */
export function icono(px: number): Uint8Array {
  return png(px, px, (x, y) => {
    const m = px * 0.16, top = px * 0.2, bot = px - px * 0.14;
    if (x < m || x >= px - m || y < top || y >= bot) return FONDO;
    if (y < top + (bot - top) * 0.25) return [214, 48, 49];
    const cw = (px - 2 * m) / 4, ch = ((bot - top) * 0.75) / 3;
    const gx = (x - m) % cw, gy = (y - top - (bot - top) * 0.25) % ch;
    return gx < 1 || gy < 1 ? [170, 178, 190] : [245, 246, 248];
  });
}
/** Arranque: panel vertical liso del color de fondo del calendario. */
export const imagenArranque = () => png(IMAGEN_ARRANQUE.ancho, IMAGEN_ARRANQUE.alto, () => FONDO);

// ---------------------------------------------------------------------------------------------------
// ZIP sin compresión, determinista.
interface Entrada { nombre: string; datos: Uint8Array; modo: number }
const u16le = (n: number) => new Uint8Array([n & 0xff, (n >>> 8) & 0xff]);
const u32le = (n: number) => new Uint8Array([n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff]);
const FECHA_DOS = (1 << 5) | 1; // 1980-01-01
export function zip(entradas: Entrada[]): Uint8Array {
  const orden = [...entradas].sort((a, b) => (a.nombre < b.nombre ? -1 : a.nombre > b.nombre ? 1 : 0));
  const locales: Uint8Array[] = [];
  const centrales: Uint8Array[] = [];
  let desplazamiento = 0;
  for (const e of orden) {
    const nombre = ascii(e.nombre);
    const crc = crc32(e.datos);
    const comun = concat([u16le(10), u16le(0x0800), u16le(0), u16le(0), u16le(FECHA_DOS), u32le(crc), u32le(e.datos.length), u32le(e.datos.length), u16le(nombre.length), u16le(0)]);
    const local = concat([u32le(0x04034b50), comun, nombre, e.datos]);
    centrales.push(concat([u32le(0x02014b50), u16le(0x031e), comun, u16le(0), u16le(0), u16le(0), u32le((e.modo << 16) >>> 0), u32le(desplazamiento), nombre]));
    locales.push(local);
    desplazamiento += local.length;
  }
  const central = concat(centrales);
  const fin = concat([u32le(0x06054b50), u16le(0), u16le(0), u16le(orden.length), u16le(orden.length), u32le(central.length), u32le(desplazamiento), u16le(0)]);
  return concat([...locales, central, fin]);
}

// ---------------------------------------------------------------------------------------------------

export interface DecisionesEnlace {
  pie: boolean;
  entrada: "LC_MAIN" | "csu-start";
  versionMin: string;
  sdk: string;
  libgccS: boolean;
}

export function expectativas(d: DecisionesEnlace, firmado: boolean): Expectativas {
  const obligatorias = [...DYLIBS_HOST];
  return {
    pie: d.pie, entrada: d.entrada, versionMin: d.versionMin, sdk: d.sdk, embebido: true, firmado,
    dylibsObligatorias: obligatorias,
    dylibsPermitidas: d.libgccS ? [...obligatorias, DYLIB_LIBGCC] : obligatorias,
  };
}

// ---------------------------------------------------------------------------------------------------
// Empaquetado en dos fases (corrección N4c). Antes, el ejecutable firmado SUELTO se copiaba a un .app y
// se metía en el .ipa: el bundle no tenía _CodeSignature/CodeResources ni Info.plist ligado y
// `codesign --verify --strict` del .app falló. Ahora:
//   1. prepararApp   escribe el .app sin firma de bundle (todo salvo _CodeSignature/).
//   2. (Mac)         `codesign --force --sign - --timestamp=none <app>` firma el BUNDLE: reescribe la firma del
//                    ejecutable con Info.plist y CodeResources ligados. Sin --deep: el ejecutable es el único
//                    código del bundle (comprobarAppFirmada rechaza cualquier otro Mach-O).
//   3. empaquetarIpa lee el .app firmado del disco, lo comprueba (firma.ts + macho.ts + contrato), lo mete
//                    tal cual en el ZIP, relee el ZIP y vuelve a comprobar lo extraído.

export interface AppPreparada {
  app: string;
  receipt: Record<string, unknown>;
}

export function prepararApp(opciones: {
  ejecutable: string;
  pocket: string;
  salida: string;
  identidad: Identidad;
  decisiones: DecisionesEnlace;
  buildId: string;
  hostAbi: number;
  /** Lo que se sabe (y lo que no) de la compatibilidad con iOS 9.3.5; va tal cual al recibo. */
  compatibilidad?: Record<string, unknown>;
}): AppPreparada {
  const exe = new Uint8Array(readFileSync(opciones.ejecutable));
  // El ejecutable llega firmado suelto (y comprobado por ipad2-ios9.ts); codesign del bundle lo refirmará.
  const errores = comprobarEjecutable(exe, expectativas(opciones.decisiones, true));
  if (errores.length) throw new Error(`el ejecutable no es el binario ARMv7 esperado:\n- ${errores.join("\n- ")}`);
  if (!/^[0-9a-f]{32}$/.test(opciones.buildId)) throw new Error("buildId: 32 hex");
  const f = opciones.identidad;
  const archivos = new Map<string, Uint8Array>();
  archivos.set(f.ejecutable, exe);
  archivos.set("Info.plist", ascii(infoPlist(f)));
  archivos.set("PkgInfo", ascii("APPL????"));
  for (const i of ICONOS) archivos.set(i.archivo, icono(i.px));
  archivos.set(IMAGEN_ARRANQUE.archivo, imagenArranque());
  archivos.set("app.pocket", new Uint8Array(readFileSync(opciones.pocket)));
  const receipt = {
    schema: 2,
    buildId: opciones.buildId,
    bundleId: f.id,
    target: PERFIL_ID,
    hostAbi: opciones.hostAbi,
    deploymentTarget: opciones.decisiones.versionMin,
    sdk: opciones.decisiones.sdk,
    ...(opciones.compatibilidad ? { compatibilidad: opciones.compatibilidad } : {}),
    // El recibo es un recurso sellado: se escribe ANTES de firmar el bundle y no puede nombrar el hash final
    // del ejecutable (codesign lo cambia). Ese hash va en resumen.json; aquí, el de antes de la firma del bundle.
    files: Object.fromEntries([...archivos].filter(([n]) => n !== f.ejecutable).sort(([a], [b]) => a.localeCompare(b)).map(([n, d]) => [n, sha256(d)])),
    ejecutableAntesDeFirmarElBundle: sha256(exe),
    firma: "ad hoc del bundle con codesign (Info.plist y _CodeSignature/CodeResources ligados); no es una firma de distribución",
    viewport: { logical: [1024, 768], physical: [1024, 768], rasterDensity: 1 },
    instalacion: INSTALACION.soportada ? "soportada" : "NO soportada: empaquetado sin camino de instalación validado",
  };
  archivos.set("build-receipt.json", ascii(JSON.stringify(receipt, null, 2) + "\n"));
  const raizApp = rutaApp(f);
  const rutas = [...archivos.keys()].map((n) => `${raizApp}/${n}`).sort();
  if (JSON.stringify(rutas) !== JSON.stringify(archivosAppSinFirmar(f))) throw new Error("archivos del .app distintos de archivosAppSinFirmar");
  const app = join(opciones.salida, `${f.ejecutable}.app`);
  rmSync(app, { recursive: true, force: true });
  mkdirSync(app, { recursive: true });
  for (const [n, d] of archivos) writeFileSync(join(app, n), d);
  try { chmodSync(join(app, f.ejecutable), 0o755); } catch { /* sistemas sin modos POSIX */ }
  return { app, receipt };
}

/** Lee un .app del disco: ruta relativa → bytes. Rechaza enlaces simbólicos y tipos raros. */
export function leerApp(app: string): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>();
  const recorrer = (rel: string) => {
    for (const n of readdirSync(join(app, rel)).sort()) {
      const r = rel ? `${rel}/${n}` : n;
      const st = lstatSync(join(app, r));
      if (st.isSymbolicLink()) throw new Error(`el .app contiene un enlace simbólico: ${r}`);
      if (st.isDirectory()) recorrer(r);
      else if (st.isFile()) out.set(r, new Uint8Array(readFileSync(join(app, r))));
      else throw new Error(`el .app contiene algo que no es archivo ni directorio: ${r}`);
    }
  };
  recorrer("");
  return out;
}

const esMachO = (d: Uint8Array) => d.length >= 4 && [0xfeedface, 0xfeedfacf, 0xcefaedfe, 0xcffaedfe, 0xcafebabe, 0xbebafeca].includes(new DataView(d.buffer, d.byteOffset, 4).getUint32(0, false));

/** Comprueba un .app FIRMADO COMO BUNDLE (archivos relativos a la raíz del .app). Lista vacía = válido. */
export function comprobarAppFirmada(archivos: ReadonlyMap<string, Uint8Array>, f: Identidad, d: DecisionesEnlace): string[] {
  const e: string[] = [];
  const raizApp = rutaApp(f);
  e.push(...comprobarIpa([...archivos.keys()].map((n) => `${raizApp}/${n}`).sort(), f));
  const exe = archivos.get(f.ejecutable);
  if (!exe) return [...e, `falta el ejecutable ${f.ejecutable}`];
  for (const [n, datos] of archivos) if (n !== f.ejecutable && esMachO(datos)) e.push(`hay otro Mach-O en el bundle (${n}); codesign sin --deep no lo firmaría`);
  e.push(...comprobarEjecutable(exe, expectativas(d, true)));
  const info = archivos.get("Info.plist");
  if (!info) return [...e, "falta Info.plist"];
  if (new TextDecoder().decode(info) !== infoPlist(f)) e.push("Info.plist no es el que genera el contrato (¿lo cambió alguien después de firmar?)");
  const cr = archivos.get(CODE_RESOURCES) ?? null;
  e.push(...verificarFirma(exe, { identificador: f.id, bundle: { infoPlist: info, codeResources: cr } }));
  if (cr) e.push(...comprobarCodeResources(cr, archivos, f.ejecutable));
  return e;
}

export interface Paquete {
  ipa: string;
  ipaSha256: string;
  ejecutableSha256: string;
  codeResourcesSha256: string;
  entradas: string[];
}

/** Mete en un .ipa el .app ya firmado como bundle, sin tocar un byte, y comprueba el resultado releyéndolo. */
export function empaquetarIpa(opciones: { app: string; salida: string; identidad: Identidad; decisiones: DecisionesEnlace }): Paquete {
  const f = opciones.identidad;
  const archivos = leerApp(opciones.app);
  const errores = comprobarAppFirmada(archivos, f, opciones.decisiones);
  if (errores.length) throw new Error(`el .app no está firmado como bundle válido:\n- ${errores.join("\n- ")}`);
  const raizApp = rutaApp(f);
  const dirs = new Set<string>(["Payload/", `${raizApp}/`]);
  for (const n of archivos.keys()) { const partes = n.split("/"); for (let i = 1; i < partes.length; i++) dirs.add(`${raizApp}/${partes.slice(0, i).join("/")}/`); }
  const entradas: Entrada[] = [
    ...[...dirs].map((nombre) => ({ nombre, datos: new Uint8Array(), modo: 0o040755 })),
    ...[...archivos].map(([n, datos]) => ({ nombre: `${raizApp}/${n}`, datos, modo: n === f.ejecutable ? 0o100755 : 0o100644 })),
  ];
  const bytes = zip(entradas);
  // Relectura: lo que hay en el ZIP es exactamente el .app firmado, y vuelve a pasar todas las comprobaciones.
  const leido = leerZip(bytes);
  const extraido = new Map<string, Uint8Array>();
  for (const [nombre, x] of leido) {
    if (nombre.endsWith("/")) continue;
    if (!nombre.startsWith(`${raizApp}/`)) throw new Error(`entrada fuera del .app: ${nombre}`);
    const rel = nombre.slice(raizApp.length + 1);
    if (x.modo !== (rel === f.ejecutable ? 0o100755 : 0o100644)) throw new Error(`modo ${x.modo.toString(8)} inesperado en ${nombre}`);
    extraido.set(rel, x.datos);
  }
  if ([...extraido.keys()].sort().join("\n") !== [...archivos.keys()].sort().join("\n")) throw new Error("el .ipa no contiene exactamente los archivos del .app");
  for (const [n, d] of archivos) if (sha256(d) !== sha256(extraido.get(n)!)) throw new Error(`el .ipa cambió ${n}`);
  const otra = comprobarAppFirmada(extraido, f, opciones.decisiones);
  if (otra.length) throw new Error(`el .app extraído del .ipa no es válido:\n- ${otra.join("\n- ")}`);
  mkdirSync(opciones.salida, { recursive: true });
  const ipa = join(opciones.salida, `${f.ejecutable}.ipa`);
  writeFileSync(ipa, bytes);
  return { ipa, ipaSha256: sha256(bytes), ejecutableSha256: sha256(archivos.get(f.ejecutable)!), codeResourcesSha256: sha256(archivos.get(CODE_RESOURCES)!), entradas: [...leido.keys()].sort() };
}

/**
 * Lector del ZIP que escribe zip(): solo STORED, CRC comprobado, nombres sin «..», sin rutas absolutas ni
 * barras invertidas (zip slip), sin duplicados; local y central deben coincidir.
 */
export function leerZip(bytes: Uint8Array): Map<string, { datos: Uint8Array; modo: number }> {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const fin = bytes.length - 22;
  if (fin < 0 || dv.getUint32(fin, true) !== 0x06054b50) throw new Error("ZIP: sin fin de directorio central (o con comentario)");
  const n = dv.getUint16(fin + 10, true), tam = dv.getUint32(fin + 12, true), ini = dv.getUint32(fin + 16, true);
  if (ini + tam !== fin) throw new Error("ZIP: directorio central mal situado");
  const out = new Map<string, { datos: Uint8Array; modo: number }>();
  let o = ini;
  for (let i = 0; i < n; i++) {
    if (dv.getUint32(o, true) !== 0x02014b50) throw new Error("ZIP: entrada central inválida");
    const metodo = dv.getUint16(o + 10, true), crc = dv.getUint32(o + 16, true), comp = dv.getUint32(o + 20, true), sin = dv.getUint32(o + 24, true);
    const ln = dv.getUint16(o + 28, true), le = dv.getUint16(o + 30, true), lc = dv.getUint16(o + 32, true);
    const modo = dv.getUint32(o + 38, true) >>> 16, local = dv.getUint32(o + 42, true);
    const nombre = new TextDecoder().decode(bytes.subarray(o + 46, o + 46 + ln));
    if (metodo !== 0 || comp !== sin) throw new Error(`ZIP: ${nombre} comprimido; solo se admite STORED`);
    if (nombre.startsWith("/") || nombre.includes("\\") || nombre.split("/").some((p) => p === ".." || p === ".")) throw new Error(`ZIP: nombre peligroso ${nombre}`);
    if (out.has(nombre)) throw new Error(`ZIP: ${nombre} repetido`);
    if (dv.getUint32(local, true) !== 0x04034b50) throw new Error(`ZIP: cabecera local de ${nombre} inválida`);
    const lnl = dv.getUint16(local + 26, true), lel = dv.getUint16(local + 28, true);
    if (new TextDecoder().decode(bytes.subarray(local + 30, local + 30 + lnl)) !== nombre) throw new Error(`ZIP: nombre local distinto de ${nombre}`);
    const datos = bytes.subarray(local + 30 + lnl + lel, local + 30 + lnl + lel + sin);
    if (datos.length !== sin || crc32(datos) !== crc) throw new Error(`ZIP: CRC o tamaño de ${nombre} no coinciden`);
    out.set(nombre, { datos, modo });
    o += 46 + ln + le + lc;
  }
  return out;
}
