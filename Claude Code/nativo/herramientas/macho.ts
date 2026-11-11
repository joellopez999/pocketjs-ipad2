// Lector mínimo de Mach-O de 32 bits (little endian) para comprobar el ejecutable del fork ipad2-ios9
// ANTES de empaquetarlo. Lee los bytes del archivo; no confía en su nombre, su extensión ni en texto.
// En el Mac se contrasta además con `xcrun otool-classic -l` (nativo/herramientas/ipad2-ios9.ts).

export const MH_MAGIC = 0xfeedface;
export const CPU_TYPE_ARM = 12;
export const CPU_SUBTYPE_ARM_V7 = 9;
export const MH_EXECUTE = 2;
export const MH_NOUNDEFS = 0x1;
export const MH_DYLDLINK = 0x4;
export const MH_TWOLEVEL = 0x80;
export const MH_PIE = 0x200000;

export const LC = {
  SEGMENT: 0x1,
  SYMTAB: 0x2,
  UNIXTHREAD: 0x5,
  DYSYMTAB: 0xb,
  LOAD_DYLIB: 0xc,
  LOAD_DYLINKER: 0xe,
  UUID: 0x1b,
  CODE_SIGNATURE: 0x1d,
  ENCRYPTION_INFO: 0x21,
  DYLD_INFO_ONLY: 0x80000022,
  VERSION_MIN_IPHONEOS: 0x25,
  FUNCTION_STARTS: 0x26,
  DATA_IN_CODE: 0x29,
  SOURCE_VERSION: 0x2a,
  MAIN: 0x80000028,
  BUILD_VERSION: 0x32,
} as const;

/** Nombre que imprime otool para cada load command (para contrastar otool con los bytes). */
export const NOMBRE_LC: ReadonlyMap<number, string> = new Map(Object.entries(LC).map(([k, v]) => [v as number, `LC_${k}`]));

/** CSMAGIC_EMBEDDED_SIGNATURE: el SuperBlob de la firma (big endian), en `dataoff` de LC_CODE_SIGNATURE. */
export const CSMAGIC_EMBEDDED_SIGNATURE = 0xfade0cc0;

export interface MachO {
  cputype: number;
  cpusubtype: number;
  filetype: number;
  flags: number;
  comandos: number[];
  dylibs: string[];
  secciones: string[]; // "__SEG,__sect"
  versionMin: { version: string; sdk: string } | null;
  entradaMain: boolean;
  unixThread: boolean;
  firma: boolean;
  /** LC_CODE_SIGNATURE: dónde está el blob y si empieza por CSMAGIC_EMBEDDED_SIGNATURE. */
  firmaDatos: { dataoff: number; datasize: number; magicCorrecto: boolean; ultimoComando: boolean } | null;
  uuid: boolean;
  sizeofcmds: number;
  segmentos: { nombre: string; fileoff: number; filesize: number }[];
}

const cstr = (b: Uint8Array, desde: number, hasta: number) => {
  let fin = desde;
  while (fin < hasta && b[fin] !== 0) fin++;
  return new TextDecoder().decode(b.subarray(desde, fin));
};

/** xxxx.yy.zz codificado como en Mach-O: 0xXXXXYYZZ. */
export const version = (v: number) => {
  const p = [(v >>> 16) & 0xffff, (v >>> 8) & 0xff, v & 0xff];
  return p[2] ? p.join(".") : `${p[0]}.${p[1]}`;
};

export function leerMachO(bytes: Uint8Array): MachO {
  if (bytes.length < 28) throw new Error(`no es Mach-O: ${bytes.length} bytes`);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = dv.getUint32(0, true);
  if (dv.getUint32(0, false) === 0xcafebabe) throw new Error("es un Mach-O universal (fat); se espera un armv7 delgado");
  if (magic === 0xfeedfacf) throw new Error("es un Mach-O de 64 bits; se espera armv7 de 32 bits");
  if (magic !== MH_MAGIC) throw new Error(`no es Mach-O de 32 bits (magic 0x${magic.toString(16)})`);
  const cputype = dv.getInt32(4, true);
  const cpusubtype = dv.getInt32(8, true) & 0x00ffffff;
  const filetype = dv.getUint32(12, true);
  const ncmds = dv.getUint32(16, true);
  const sizeofcmds = dv.getUint32(20, true);
  const flags = dv.getUint32(24, true);
  if (28 + sizeofcmds > bytes.length) throw new Error("los load commands exceden el archivo");
  const r: MachO = { cputype, cpusubtype, filetype, flags, comandos: [], dylibs: [], secciones: [], versionMin: null, entradaMain: false, unixThread: false, firma: false, firmaDatos: null, uuid: false, sizeofcmds, segmentos: [] };
  let off = 28;
  for (let i = 0; i < ncmds; i++) {
    if (off + 8 > 28 + sizeofcmds) throw new Error(`load command ${i} fuera de sizeofcmds`);
    const cmd = dv.getUint32(off, true);
    const size = dv.getUint32(off + 4, true);
    if (size < 8 || off + size > 28 + sizeofcmds) throw new Error(`load command ${i} con cmdsize ${size} inválido`);
    r.comandos.push(cmd);
    if (cmd === LC.LOAD_DYLIB) r.dylibs.push(cstr(bytes, off + dv.getUint32(off + 8, true), off + size));
    else if (cmd === LC.SEGMENT) {
      const seg = cstr(bytes, off + 8, off + 24);
      r.segmentos.push({ nombre: seg, fileoff: dv.getUint32(off + 32, true), filesize: dv.getUint32(off + 36, true) });
      const nsects = dv.getUint32(off + 48, true);
      for (let s = 0; s < nsects; s++) {
        const so = off + 56 + s * 68;
        if (so + 68 > off + size) throw new Error(`segmento ${seg}: sección ${s} fuera del comando`);
        r.secciones.push(`${seg},${cstr(bytes, so, so + 16)}`);
      }
    } else if (cmd === LC.VERSION_MIN_IPHONEOS) r.versionMin = { version: version(dv.getUint32(off + 8, true)), sdk: version(dv.getUint32(off + 12, true)) };
    else if (cmd === LC.MAIN) r.entradaMain = true;
    else if (cmd === LC.UNIXTHREAD) r.unixThread = true;
    else if (cmd === LC.CODE_SIGNATURE) {
      r.firma = true;
      const dataoff = dv.getUint32(off + 8, true), datasize = dv.getUint32(off + 12, true);
      const magicCorrecto = datasize >= 12 && dataoff + datasize <= bytes.length && dv.getUint32(dataoff, false) === CSMAGIC_EMBEDDED_SIGNATURE;
      r.firmaDatos = { dataoff, datasize, magicCorrecto, ultimoComando: i === ncmds - 1 };
    }
    else if (cmd === LC.UUID) r.uuid = true;
    off += size;
  }
  return r;
}

export interface Expectativas {
  pie: boolean;
  entrada: "LC_MAIN" | "csu-start";
  versionMin: string;
  sdk: string;
  /** __DATA,__pocket_js y __DATA,__pocket_pak: el guest va embebido. */
  embebido: boolean;
  firmado: boolean;
  /** Bibliotecas permitidas; cualquier otra es un error. */
  dylibsPermitidas: readonly string[];
  dylibsObligatorias: readonly string[];
}

export const DYLIBS_HOST = [
  "/System/Library/Frameworks/UIKit.framework/UIKit",
  "/System/Library/Frameworks/Foundation.framework/Foundation",
  "/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics",
  "/System/Library/Frameworks/OpenGLES.framework/OpenGLES",
  "/usr/lib/libobjc.A.dylib",
  "/usr/lib/libSystem.B.dylib",
] as const;
export const DYLIB_LIBGCC = "/usr/lib/libgcc_s.1.dylib";

/** Lista de errores: el ejecutable solo se empaqueta si está vacía. */
export function comprobarEjecutable(bytes: Uint8Array, x: Expectativas): string[] {
  let m: MachO;
  try { m = leerMachO(bytes); } catch (err) { return [(err as Error).message]; }
  const e: string[] = [];
  if (m.cputype !== CPU_TYPE_ARM || m.cpusubtype !== CPU_SUBTYPE_ARM_V7) e.push(`CPU ${m.cputype}/${m.cpusubtype}; se espera ARM/V7 (12/9)`);
  if (m.filetype !== MH_EXECUTE) e.push(`filetype ${m.filetype}; se espera MH_EXECUTE`);
  if (!(m.flags & MH_DYLDLINK)) e.push("falta MH_DYLDLINK");
  if (!(m.flags & MH_TWOLEVEL)) e.push("falta MH_TWOLEVEL");
  if (!(m.flags & MH_NOUNDEFS)) e.push("falta MH_NOUNDEFS");
  if (Boolean(m.flags & MH_PIE) !== x.pie) e.push(x.pie ? "falta MH_PIE" : "lleva MH_PIE y se pidió -no_pie");
  if (x.entrada === "LC_MAIN") {
    if (!m.entradaMain) e.push("falta LC_MAIN");
    if (m.unixThread) e.push("lleva LC_UNIXTHREAD (arranque Csu) y se pidió LC_MAIN");
  } else {
    if (!m.unixThread) e.push("falta LC_UNIXTHREAD (arranque Csu)");
    if (m.entradaMain) e.push("lleva LC_MAIN y se pidió arranque Csu");
  }
  if (!m.versionMin) e.push("falta LC_VERSION_MIN_IPHONEOS");
  else {
    if (m.versionMin.version !== x.versionMin) e.push(`LC_VERSION_MIN_IPHONEOS version ${m.versionMin.version}; se espera ${x.versionMin}`);
    if (m.versionMin.sdk !== x.sdk) e.push(`LC_VERSION_MIN_IPHONEOS sdk ${m.versionMin.sdk}; se espera ${x.sdk}`);
  }
  if (m.comandos.includes(LC.BUILD_VERSION)) e.push("lleva LC_BUILD_VERSION, que dyld de iOS 9 no conoce");
  if (!m.comandos.includes(LC.LOAD_DYLINKER)) e.push("falta LC_LOAD_DYLINKER");
  for (const s of ["__DATA,__pocket_js", "__DATA,__pocket_pak"]) {
    if (m.secciones.includes(s) !== x.embebido) e.push(x.embebido ? `falta la sección ${s}` : `no debe llevar ${s}`);
  }
  if (m.firma !== x.firmado) e.push(x.firmado ? "falta LC_CODE_SIGNATURE" : "lleva LC_CODE_SIGNATURE y no se pidió firma");
  if (m.comandos.filter((c) => c === LC.CODE_SIGNATURE).length > 1) e.push("lleva más de un LC_CODE_SIGNATURE");
  if (x.firmado && m.firmaDatos) {
    // Forma de la firma, no su validez: la validez criptográfica la decide `codesign --verify` en el Mac.
    if (!m.firmaDatos.magicCorrecto) e.push(`LC_CODE_SIGNATURE no apunta a un SuperBlob 0xfade0cc0 dentro del archivo (dataoff ${m.firmaDatos.dataoff}, datasize ${m.firmaDatos.datasize})`);
    if (!m.firmaDatos.ultimoComando) e.push("LC_CODE_SIGNATURE no es el último load command");
  }
  for (const d of m.dylibs) if (!x.dylibsPermitidas.includes(d)) e.push(`enlaza una biblioteca no prevista: ${d}`);
  for (const d of x.dylibsObligatorias) if (!m.dylibs.includes(d)) e.push(`no enlaza ${d}`);
  return e;
}

/** Un load command tal como lo imprime `otool -l` (otool-classic o moderno). */
export interface ComandoOtool { cmd: string; campos: Record<string, string>; secciones: { sectname: string; segname: string }[] }

/**
 * Lee `otool -l` por bloques «Load command N». No busca subcadenas sueltas en todo el texto (eso confundía,
 * p. ej., «current version 9.0» de una dylib con la versión mínima): cada campo pertenece a su comando.
 */
export function leerOtoolL(texto: string): ComandoOtool[] {
  const t = texto.replace(/\r\n/g, "\n");
  const inicio = t.search(/^Load command \d+\s*$/m); // antes va la línea «/ruta/al/archivo:»
  if (inicio < 0) return [];
  const bloques = t.slice(inicio).split(/\n(?=Load command \d+\s*$)/m);
  return bloques.map((b) => {
    const lineas = b.split("\n").slice(1);
    const campos: Record<string, string> = {};
    const secciones: { sectname: string; segname: string }[] = [];
    let seccion: { sectname: string; segname: string } | null = null;
    for (const l of lineas) {
      const t = l.trim();
      if (t === "Section") { seccion = { sectname: "", segname: "" }; secciones.push(seccion); continue; }
      const m = /^(\S+)\s+(.*)$/.exec(t);
      if (!m) continue;
      if (seccion && (m[1] === "sectname" || m[1] === "segname")) seccion[m[1]] = m[2]!;
      else if (!seccion && !(m[1]! in campos)) campos[m[1]!] = m[2]!;
    }
    if (!campos.cmd) throw new Error(`otool -l: bloque sin cmd: ${lineas[0] ?? ""}`);
    return { cmd: campos.cmd, campos, secciones };
  });
}

/** Comprueba la salida de otool -l contra lo esperado (sin mirar bytes; ver contrastarOtoolConBytes). */
export function comprobarOtoolL(texto: string, x: { firmado: boolean; versionMin: string; sdk: string; entrada: "LC_MAIN" | "csu-start" }): string[] {
  const e: string[] = [];
  let cmds: ComandoOtool[];
  try { cmds = leerOtoolL(texto); } catch (err) { return [(err as Error).message]; }
  if (!cmds.length) return ["otool -l no imprimió ningún load command"];
  const de = (n: string) => cmds.filter((c) => c.cmd === n);
  const vm = de("LC_VERSION_MIN_IPHONEOS");
  if (vm.length !== 1) e.push(`otool: ${vm.length} LC_VERSION_MIN_IPHONEOS; se espera 1`);
  else {
    if (vm[0]!.campos.version !== x.versionMin) e.push(`otool: LC_VERSION_MIN_IPHONEOS version ${vm[0]!.campos.version}; se espera ${x.versionMin}`);
    if (vm[0]!.campos.sdk !== x.sdk) e.push(`otool: LC_VERSION_MIN_IPHONEOS sdk ${vm[0]!.campos.sdk}; se espera ${x.sdk}`);
  }
  if (de("LC_BUILD_VERSION").length) e.push("otool: lleva LC_BUILD_VERSION");
  if (x.entrada === "LC_MAIN" && (de("LC_MAIN").length !== 1 || de("LC_UNIXTHREAD").length)) e.push("otool: se espera exactamente un LC_MAIN y ningún LC_UNIXTHREAD");
  const secs = cmds.flatMap((c) => c.secciones.map((s) => `${s.segname},${s.sectname}`));
  for (const s of ["__DATA,__pocket_js", "__DATA,__pocket_pak"]) if (!secs.includes(s)) e.push(`otool: falta la sección ${s}`);
  const firmas = de("LC_CODE_SIGNATURE");
  if (firmas.length !== (x.firmado ? 1 : 0)) e.push(x.firmado ? `otool: ${firmas.length} LC_CODE_SIGNATURE en un binario que ya debería estar firmado` : "otool: el binario recién enlazado (-no_adhoc_codesign) ya lleva LC_CODE_SIGNATURE");
  if (x.firmado && firmas.length === 1 && cmds[cmds.length - 1]!.cmd !== "LC_CODE_SIGNATURE") e.push("otool: LC_CODE_SIGNATURE no es el último load command");
  return e;
}

/** otool y macho.ts deben ver la misma lista de comandos (y la misma firma) en el MISMO archivo. */
export function contrastarOtoolConBytes(texto: string, bytes: Uint8Array): string[] {
  const e: string[] = [];
  let cmds: ComandoOtool[], m: MachO;
  try { cmds = leerOtoolL(texto); m = leerMachO(bytes); } catch (err) { return [(err as Error).message]; }
  const firmas = cmds.filter((c) => c.cmd === "LC_CODE_SIGNATURE");
  const desdeBytes = m.comandos.map((c) => NOMBRE_LC.get(c) ?? `0x${c.toString(16)}`);
  const desdeOtool = cmds.map((c) => c.cmd);
  if (desdeBytes.join(" ") !== desdeOtool.join(" ")) e.push(`otool y los bytes no coinciden (¿otool de otro archivo o de antes de firmar?): otool [${desdeOtool.join(", ")}] / bytes [${desdeBytes.join(", ")}]`);
  if (firmas.length === 1 && m.firmaDatos) {
    if (Number(firmas[0]!.campos.dataoff) !== m.firmaDatos.dataoff || Number(firmas[0]!.campos.datasize) !== m.firmaDatos.datasize) e.push("otool y los bytes no dan el mismo dataoff/datasize de LC_CODE_SIGNATURE");
  }
  return e;
}

/**
 * Compara el binario antes y después de `codesign`: la firma solo puede AÑADIR un LC_CODE_SIGNATURE al final
 * y el blob en __LINKEDIT. Código, datos (incluido el guest embebido), dylibs y versiones deben quedar igual.
 */
export function compararAntesYDespuesDeFirmar(antes: Uint8Array, despues: Uint8Array): string[] {
  const e: string[] = [];
  let a: MachO, d: MachO;
  try { a = leerMachO(antes); d = leerMachO(despues); } catch (err) { return [(err as Error).message]; }
  if (a.firma) e.push("el binario ya estaba firmado antes de codesign");
  if (!d.firma) e.push("codesign no añadió LC_CODE_SIGNATURE");
  if (d.comandos.join(",") !== [...a.comandos, LC.CODE_SIGNATURE].join(",")) e.push("codesign cambió la lista de load commands además de añadir LC_CODE_SIGNATURE al final");
  for (const k of ["cputype", "cpusubtype", "filetype", "flags"] as const) if (a[k] !== d[k]) e.push(`codesign cambió ${k}`);
  if (JSON.stringify([a.dylibs, a.secciones, a.versionMin, a.entradaMain, a.unixThread]) !== JSON.stringify([d.dylibs, d.secciones, d.versionMin, d.entradaMain, d.unixThread])) e.push("codesign cambió dylibs, secciones, versión o entrada");
  const inicioDatos = 28 + d.sizeofcmds;
  for (const sa of a.segmentos) {
    const sd = d.segmentos.find((x) => x.nombre === sa.nombre);
    if (!sd) { e.push(`desapareció el segmento ${sa.nombre}`); continue; }
    if (sa.nombre === "__LINKEDIT") {
      const hasta = Math.min(antes.length, d.firmaDatos?.dataoff ?? antes.length);
      if (sd.fileoff !== sa.fileoff || !igual(antes, despues, sa.fileoff, hasta)) e.push("codesign cambió el contenido previo de __LINKEDIT");
      continue;
    }
    if (sd.fileoff !== sa.fileoff || sd.filesize !== sa.filesize) e.push(`codesign movió o redimensionó ${sa.nombre}`);
    else if (!igual(antes, despues, Math.max(sa.fileoff, inicioDatos), sa.fileoff + sa.filesize)) e.push(`codesign cambió bytes de ${sa.nombre}`);
  }
  return e;
}

function igual(a: Uint8Array, b: Uint8Array, desde: number, hasta: number): boolean {
  if (hasta > a.length || hasta > b.length) return false;
  for (let i = desde; i < hasta; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** `codesign -d --verbose=4` (stderr): formato, firma ad hoc y versiones que codesign leyó del binario. */
export function comprobarCodesignDv(texto: string, x: { versionMin: string; sdk: string }): string[] {
  const kv = new Map(texto.replace(/\r\n/g, "\n").split("\n").map((l) => /^([A-Za-z ]+)=(.*)$/.exec(l.trim())).filter((m): m is RegExpExecArray => !!m).map((m) => [m[1]!, m[2]!] as [string, string]));
  const e: string[] = [];
  if (kv.get("Format") !== "Mach-O thin (armv7)") e.push(`codesign: Format=${kv.get("Format")}; se espera Mach-O thin (armv7)`);
  if (kv.get("Signature") !== "adhoc") e.push(`codesign: Signature=${kv.get("Signature")}; se espera adhoc`);
  if (!/\(adhoc\)/.test(kv.get("CodeDirectory v") ?? "")) e.push("codesign: el CodeDirectory no marca adhoc");
  if (kv.get("VersionPlatform") !== "2") e.push(`codesign: VersionPlatform=${kv.get("VersionPlatform")}; se espera 2 (iOS)`);
  const cod = (v: string) => { const [M = 0, m = 0, p = 0] = v.split(".").map(Number); return String((M << 16) | (m << 8) | p); };
  if (kv.get("VersionMin") !== cod(x.versionMin)) e.push(`codesign: VersionMin=${kv.get("VersionMin")}; se espera ${cod(x.versionMin)} (${x.versionMin})`);
  if (kv.get("VersionSDK") !== cod(x.sdk)) e.push(`codesign: VersionSDK=${kv.get("VersionSDK")}; se espera ${cod(x.sdk)} (${x.sdk})`);
  return e;
}
