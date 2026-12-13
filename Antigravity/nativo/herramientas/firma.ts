// Lector y verificador de la firma de código de Apple (ad hoc) de un ejecutable Mach-O y de su bundle .app.
//
// Por qué existe (N4c, 2026-11-08): el ejecutable se firmaba SUELTO y luego se copiaba a un .app sin
// _CodeSignature/CodeResources. `codesign --verify --strict` del .app falló: «code has no resources but
// signature indicates they must be present» (Info.plist=not bound, Sealed Resources=none).
//
// Qué comprueba, leyendo bytes (no texto de herramientas):
//   - SuperBlob 0xfade0cc0 en LC_CODE_SIGNATURE y cada CodeDirectory (0xfade0c02, principal y alternativos);
//   - el hash de cada página de código hasta codeLimit (lo mismo que verifica dyld/el kernel);
//   - flag ad hoc e identificador;
//   - slot especial 2 = hash del blob de requisitos;
//   - en modo bundle: slot 1 = hash de Info.plist (Info.plist «bound») y slot 3 = hash de
//     _CodeSignature/CodeResources, y que CodeResources selle con el hash correcto cada recurso del .app.
// Qué NO hace: firmar. La firma la hace `codesign` de Apple en el Mac; esto es una segunda comprobación
// independiente, que además corre en las pruebas de Windows con fixtures sintéticos.
import { createHash } from "node:crypto";
import { leerMachO } from "./macho.ts";

export const CSMAGIC = { SUPERBLOB: 0xfade0cc0, CODEDIRECTORY: 0xfade0c02, REQUIREMENTS: 0xfade0c01 } as const;
export const CSSLOT = { CODEDIRECTORY: 0, INFOSLOT: 1, REQUIREMENTS: 2, RESOURCEDIR: 3, ENTITLEMENTS: 5, ALTERNATE: 0x1000, CMS: 0x10000 } as const;
const CS_ADHOC = 0x2;
const ALGORITMOS: Record<number, { nombre: string; tamano: number; truncar?: number }> = {
  1: { nombre: "sha1", tamano: 20 },
  2: { nombre: "sha256", tamano: 32 },
  3: { nombre: "sha256", tamano: 20, truncar: 20 },
  4: { nombre: "sha384", tamano: 48 },
};

export interface DirectorioCodigo {
  tipoSlot: number;
  version: number;
  flags: number;
  identificador: string;
  hashType: number;
  hashSize: number;
  pageSize: number;
  codeLimit: number;
  nSpecialSlots: number;
  nCodeSlots: number;
  /** slot especial n (1..nSpecialSlots) → hash; un hash todo ceros significa «no usado». */
  especial(n: number): Uint8Array | null;
  codigo(i: number): Uint8Array;
}

export interface Firma {
  dataoff: number;
  datasize: number;
  directorios: DirectorioCodigo[];
  requisitos: Uint8Array | null;
}

export function hashCon(tipo: number, datos: Uint8Array): Uint8Array {
  const a = ALGORITMOS[tipo];
  if (!a) throw new Error(`hashType ${tipo} desconocido`);
  const h = new Uint8Array(createHash(a.nombre).update(datos).digest());
  return a.truncar ? h.subarray(0, a.truncar) : h;
}

const cstr = (b: Uint8Array, desde: number) => { let f = desde; while (f < b.length && b[f] !== 0) f++; return new TextDecoder().decode(b.subarray(desde, f)); };
const iguales = (a: Uint8Array | null, b: Uint8Array | null) => !!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]);
const ceros = (a: Uint8Array) => a.every((x) => x === 0);

/** Lee la firma embebida de un Mach-O armv7. Falla con un mensaje claro si no la hay o está mal formada. */
export function leerFirma(bytes: Uint8Array): Firma {
  const m = leerMachO(bytes);
  if (!m.firmaDatos) throw new Error("no hay LC_CODE_SIGNATURE");
  const { dataoff, datasize } = m.firmaDatos;
  if (dataoff + datasize > bytes.length || datasize < 12) throw new Error("LC_CODE_SIGNATURE apunta fuera del archivo");
  const sb = bytes.subarray(dataoff, dataoff + datasize);
  const dv = new DataView(sb.buffer, sb.byteOffset, sb.byteLength);
  if (dv.getUint32(0, false) !== CSMAGIC.SUPERBLOB) throw new Error("la firma no empieza por el SuperBlob 0xfade0cc0");
  const largo = dv.getUint32(4, false), n = dv.getUint32(8, false);
  if (largo > datasize || 12 + n * 8 > largo) throw new Error("SuperBlob con longitud o índice inválidos");
  const directorios: DirectorioCodigo[] = [];
  let requisitos: Uint8Array | null = null;
  for (let i = 0; i < n; i++) {
    const tipo = dv.getUint32(12 + i * 8, false), off = dv.getUint32(16 + i * 8, false);
    if (off + 8 > largo) throw new Error(`blob ${i} fuera del SuperBlob`);
    const magic = dv.getUint32(off, false), lb = dv.getUint32(off + 4, false);
    if (off + lb > largo) throw new Error(`blob ${i} excede el SuperBlob`);
    const blob = sb.subarray(off, off + lb);
    if (tipo === CSSLOT.REQUIREMENTS) {
      if (magic !== CSMAGIC.REQUIREMENTS) throw new Error("el slot de requisitos no tiene el magic 0xfade0c01");
      requisitos = blob;
    } else if (tipo === CSSLOT.CODEDIRECTORY || (tipo >= CSSLOT.ALTERNATE && tipo < CSSLOT.ALTERNATE + 5)) {
      if (magic !== CSMAGIC.CODEDIRECTORY) throw new Error(`el blob ${tipo} no es un CodeDirectory`);
      directorios.push(directorio(tipo, blob));
    }
  }
  if (!directorios.length) throw new Error("la firma no tiene CodeDirectory");
  return { dataoff, datasize, directorios, requisitos };
}

function directorio(tipoSlot: number, b: Uint8Array): DirectorioCodigo {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b.length < 44) throw new Error("CodeDirectory demasiado corto");
  const version = dv.getUint32(8, false), flags = dv.getUint32(12, false), hashOffset = dv.getUint32(16, false), identOffset = dv.getUint32(20, false);
  const nSpecialSlots = dv.getUint32(24, false), nCodeSlots = dv.getUint32(28, false), codeLimit = dv.getUint32(32, false);
  const hashSize = b[36]!, hashType = b[37]!, pageSize = b[39]! ? 1 << b[39]! : 0;
  if (!ALGORITMOS[hashType] || ALGORITMOS[hashType]!.tamano !== hashSize) throw new Error(`CodeDirectory con hashType ${hashType} y hashSize ${hashSize} incoherentes`);
  if (hashOffset < nSpecialSlots * hashSize || hashOffset + nCodeSlots * hashSize > b.length) throw new Error("CodeDirectory: hashes fuera del blob");
  if (identOffset >= b.length) throw new Error("CodeDirectory: identificador fuera del blob");
  return {
    tipoSlot, version, flags, identificador: cstr(b, identOffset), hashType, hashSize, pageSize, codeLimit, nSpecialSlots, nCodeSlots,
    especial: (n) => (n < 1 || n > nSpecialSlots ? null : b.subarray(hashOffset - n * hashSize, hashOffset - (n - 1) * hashSize)),
    codigo: (i) => b.subarray(hashOffset + i * hashSize, hashOffset + (i + 1) * hashSize),
  };
}

/**
 * Verifica la firma del ejecutable. Con `bundle`, exige además que Info.plist y CodeResources estén ligados
 * por hash a cada CodeDirectory (lo que faltaba en N4c).
 */
export function verificarFirma(bytes: Uint8Array, x: { identificador?: string; bundle?: { infoPlist: Uint8Array; codeResources: Uint8Array | null } }): string[] {
  let f: Firma;
  try { f = leerFirma(bytes); } catch (err) { return [(err as Error).message]; }
  const e: string[] = [];
  for (const cd of f.directorios) {
    const q = `CodeDirectory ${cd.tipoSlot === 0 ? "principal" : `alternativo 0x${cd.tipoSlot.toString(16)}`} (${ALGORITMOS[cd.hashType]!.nombre})`;
    if (!(cd.flags & CS_ADHOC)) e.push(`${q}: no es ad hoc (flags 0x${cd.flags.toString(16)})`);
    if (x.identificador !== undefined && cd.identificador !== x.identificador) e.push(`${q}: identificador ${cd.identificador}; se espera ${x.identificador}`);
    if (cd.codeLimit !== f.dataoff) e.push(`${q}: codeLimit ${cd.codeLimit} distinto del inicio de la firma ${f.dataoff}`);
    if (!cd.pageSize) e.push(`${q}: pageSize 0 (hash de archivo entero) no esperado`);
    else {
      const paginas = Math.ceil(cd.codeLimit / cd.pageSize);
      if (paginas !== cd.nCodeSlots) e.push(`${q}: ${cd.nCodeSlots} slots de código para ${paginas} páginas`);
      let malas = 0;
      for (let i = 0; i < Math.min(paginas, cd.nCodeSlots); i++) {
        if (!iguales(cd.codigo(i), hashCon(cd.hashType, bytes.subarray(i * cd.pageSize, Math.min((i + 1) * cd.pageSize, cd.codeLimit))))) malas++;
      }
      if (malas) e.push(`${q}: ${malas} páginas no coinciden con su hash (el código cambió después de firmar)`);
    }
    const req = cd.especial(CSSLOT.REQUIREMENTS);
    if (f.requisitos && !iguales(req, hashCon(cd.hashType, f.requisitos))) e.push(`${q}: el slot de requisitos no coincide con el blob de requisitos`);
    if (x.bundle) {
      const info = cd.especial(CSSLOT.INFOSLOT);
      if (!info || ceros(info)) e.push(`${q}: Info.plist no está ligado a la firma (slot 1 vacío; caso N4c)`);
      else if (!iguales(info, hashCon(cd.hashType, x.bundle.infoPlist))) e.push(`${q}: el hash de Info.plist del slot 1 no coincide con el Info.plist del bundle`);
      const res = cd.especial(CSSLOT.RESOURCEDIR);
      if (!x.bundle.codeResources) e.push("falta _CodeSignature/CodeResources (recursos sin sellar; caso N4c)");
      else if (!res || ceros(res)) e.push(`${q}: CodeResources no está ligado a la firma (slot 3 vacío)`);
      else if (!iguales(res, hashCon(cd.hashType, x.bundle.codeResources))) e.push(`${q}: el hash de CodeResources del slot 3 no coincide con el archivo`);
    }
  }
  return e;
}

// ---------------------------------------------------------------------------------------------------
// plist XML (lo que escribe codesign en CodeResources). Subconjunto: dict, array, key, string, data,
// integer, real, true, false, date. Falla ante cualquier otra etiqueta.
export type ValorPlist = string | number | boolean | Uint8Array | ValorPlist[] | { [k: string]: ValorPlist };

export function leerPlistXml(texto: string): ValorPlist {
  const t = texto.replace(/<\?xml[^>]*\?>/, "").replace(/<!DOCTYPE[^>]*>/, "").replace(/<!--[\s\S]*?-->/g, "");
  const fichas = [...t.matchAll(/<(\/?)([a-z]+)(?:\s+[a-z]+="[^"]*")*(\s*\/)?>|([^<]+)/g)];
  if (fichas.some((f) => f[4] !== undefined && f[4].includes(">"))) throw new Error("plist: etiqueta no reconocida");
  let i = 0;
  const sig = () => fichas[i++];
  const texto_ = (fin: string) => {
    let s = "";
    for (;;) {
      const f = sig();
      if (!f) throw new Error(`plist: falta </${fin}>`);
      if (f[4] !== undefined) { s += f[4]; continue; }
      if (f[1] === "/" && f[2] === fin) return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
      throw new Error(`plist: etiqueta inesperada <${f[1]}${f[2]}> dentro de <${fin}>`);
    }
  };
  const valor = (): ValorPlist => {
    let f = sig();
    while (f && f[4] !== undefined && !f[4].trim()) f = sig();
    if (!f || f[4] !== undefined || f[1] === "/") throw new Error("plist: se esperaba un valor");
    const etq = f[2]!, vacia = !!f[3];
    switch (etq) {
      case "plist": { const v = valor(); cerrar("plist"); return v; }
      case "dict": {
        const d: { [k: string]: ValorPlist } = {};
        if (vacia) return d;
        for (;;) {
          let k = sig();
          while (k && k[4] !== undefined && !k[4].trim()) k = sig();
          if (!k) throw new Error("plist: dict sin cerrar");
          if (k[1] === "/" && k[2] === "dict") return d;
          if (k[2] !== "key" || k[1]) throw new Error(`plist: se esperaba <key> y llegó <${k[1] ?? ""}${k[2] ?? "texto"}>`);
          const clave = texto_("key");
          if (clave in d) throw new Error(`plist: clave repetida ${clave}`);
          d[clave] = valor();
        }
      }
      case "array": {
        const a: ValorPlist[] = [];
        if (vacia) return a;
        for (;;) {
          const g = i;
          let k = sig();
          while (k && k[4] !== undefined && !k[4].trim()) k = sig();
          if (k && k[1] === "/" && k[2] === "array") return a;
          i = g;
          a.push(valor());
        }
      }
      case "string": return vacia ? "" : texto_("string");
      case "data": return vacia ? new Uint8Array() : new Uint8Array(Buffer.from(texto_("data").replace(/\s+/g, ""), "base64"));
      case "integer": case "real": { const n = Number(texto_(etq).trim()); if (!Number.isFinite(n)) throw new Error("plist: número inválido"); return n; }
      case "date": return texto_("date");
      case "true": if (!vacia) cerrar("true"); return true;
      case "false": if (!vacia) cerrar("false"); return false;
      default: throw new Error(`plist: etiqueta <${etq}> no admitida`);
    }
  };
  const cerrar = (etq: string) => {
    let f = sig();
    while (f && f[4] !== undefined && !f[4].trim()) f = sig();
    if (!f || f[1] !== "/" || f[2] !== etq) throw new Error(`plist: falta </${etq}>`);
  };
  const v = valor();
  return v;
}

/** Recursos que el bundle sella por contenido: todo salvo el ejecutable, _CodeSignature/, Info.plist (va en el slot 1) y PkgInfo. */
export function recursosSellables(rutas: readonly string[], ejecutable: string): string[] {
  return rutas.filter((r) => r !== ejecutable && !r.startsWith("_CodeSignature/") && r !== "Info.plist" && r !== "PkgInfo").sort();
}

/**
 * Comprueba _CodeSignature/CodeResources contra los archivos reales del .app: cada recurso sellable está en
 * `files2` con su sha256 (`hash2`) y, si lo hay, su sha1 (`hash`); `files2` no nombra archivos que no existan;
 * y si existe `files` (formato v1) también coincide.
 */
export function comprobarCodeResources(xml: Uint8Array, archivos: ReadonlyMap<string, Uint8Array>, ejecutable: string): string[] {
  let p: ValorPlist;
  try { p = leerPlistXml(new TextDecoder().decode(xml)); } catch (err) { return [`CodeResources ilegible: ${(err as Error).message}`]; }
  if (typeof p !== "object" || p instanceof Uint8Array || Array.isArray(p)) return ["CodeResources no es un dict"];
  const e: string[] = [];
  const files2 = p.files2;
  if (typeof files2 !== "object" || files2 instanceof Uint8Array || Array.isArray(files2)) return ["CodeResources sin files2 (sello de recursos v2)"];
  if (typeof p.rules2 !== "object") e.push("CodeResources sin rules2");
  const h = (alg: string, d: Uint8Array) => new Uint8Array(createHash(alg).update(d).digest());
  for (const r of recursosSellables([...archivos.keys()], ejecutable)) {
    const v = files2[r];
    if (v === undefined) { e.push(`CodeResources no sella ${r}`); continue; }
    if (typeof v !== "object" || v instanceof Uint8Array || Array.isArray(v)) { e.push(`CodeResources: entrada de ${r} no es un dict`); continue; }
    if (v.optional === true) e.push(`CodeResources marca ${r} como opcional`);
    if (!(v.hash2 instanceof Uint8Array) || !iguales(v.hash2, h("sha256", archivos.get(r)!))) e.push(`CodeResources: hash2 (sha256) de ${r} no coincide`);
    if (v.hash !== undefined && (!(v.hash instanceof Uint8Array) || !iguales(v.hash, h("sha1", archivos.get(r)!)))) e.push(`CodeResources: hash (sha1) de ${r} no coincide`);
  }
  for (const r of Object.keys(files2)) {
    if (!archivos.has(r)) e.push(`CodeResources sella ${r}, que no está en el bundle`);
    else if (r === ejecutable || r.startsWith("_CodeSignature/")) e.push(`CodeResources no debe sellar ${r}`);
    else if (r === "Info.plist" || r === "PkgInfo") {
      // Las reglas habituales de codesign los omiten; si aun así los sella, el hash también tiene que cuadrar.
      const v = files2[r];
      const h2 = typeof v === "object" && !(v instanceof Uint8Array) && !Array.isArray(v) ? v.hash2 : undefined;
      if (!(h2 instanceof Uint8Array) || !iguales(h2, h("sha256", archivos.get(r)!))) e.push(`CodeResources: hash2 (sha256) de ${r} no coincide`);
    }
  }
  const files = p.files;
  if (files !== undefined && typeof files === "object" && !(files instanceof Uint8Array) && !Array.isArray(files)) {
    for (const [r, v] of Object.entries(files)) {
      const datos = archivos.get(r);
      const sha1 = v instanceof Uint8Array ? v : typeof v === "object" && !Array.isArray(v) && v.hash instanceof Uint8Array ? v.hash : null;
      if (!datos) { if (!(typeof v === "object" && !Array.isArray(v) && !(v instanceof Uint8Array) && v.optional === true)) e.push(`CodeResources (files) sella ${r}, que no está en el bundle`); }
      else if (!sha1 || !iguales(sha1, h("sha1", datos))) e.push(`CodeResources (files): sha1 de ${r} no coincide`);
    }
  }
  return e;
}

/** `codesign -d --verbose=4` de un .app: tiene que verse como bundle con Info.plist ligado y recursos sellados. */
export function comprobarCodesignDvBundle(texto: string, x: { identificador: string }): string[] {
  // Formato real: «Info.plist entries=24» / «Sealed Resources version=2 rules=10 files=5» cuando están, e
  // «Info.plist=not bound» / «Sealed Resources=none» cuando no (evidencia N4c, 04-codesign-app-dv.txt).
  const lineas = texto.replace(/\r\n/g, "\n").split("\n").map((l) => l.trim());
  const valor = (k: string) => lineas.find((l) => l.startsWith(`${k}=`))?.slice(k.length + 1);
  const linea = (prefijo: string) => lineas.find((l) => l.startsWith(prefijo)) ?? "(ausente)";
  const e: string[] = [];
  if (valor("Format") !== "app bundle with Mach-O thin (armv7)") e.push(`codesign: Format=${valor("Format")}; se espera app bundle with Mach-O thin (armv7)`);
  if (valor("Identifier") !== x.identificador) e.push(`codesign: Identifier=${valor("Identifier")}; se espera ${x.identificador}`);
  if (valor("Signature") !== "adhoc") e.push(`codesign: Signature=${valor("Signature")}; se espera adhoc`);
  if (!/^Info\.plist entries=\d+$/.test(linea("Info.plist"))) e.push(`codesign: «${linea("Info.plist")}»; se espera Info.plist ligado (entries=N)`);
  if (!/^Sealed Resources version=2 rules=\d+ files=\d+$/.test(linea("Sealed Resources"))) e.push(`codesign: «${linea("Sealed Resources")}»; se espera Sealed Resources version=2 rules=N files=N`);
  return e;
}
