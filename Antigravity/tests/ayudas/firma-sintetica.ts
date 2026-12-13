// FIXTURE SINTÉTICO, SOLO PARA PRUEBAS: imita la ESTRUCTURA de la firma ad hoc que escribe `codesign`
// (SuperBlob con CodeDirectory sha1 + alternativo sha256, requisitos vacíos y CMS vacío) y el
// _CodeSignature/CodeResources de un bundle. No la produce Apple, no la acepta ningún iPad y el código de
// producción no la usa: en el Mac firma `codesign`. Sirve para probar nativo/herramientas/firma.ts y el
// empaquetado en Windows, incluidos los casos de manipulación.
import { createHash } from "node:crypto";
import { machoSintetico, type OpcionesSinteticas } from "./macho-sintetico.ts";

const PAGINA = 4096;
const u32 = (dv: DataView, o: number, v: number) => dv.setUint32(o, v >>> 0, false);
const h = (alg: "sha1" | "sha256", d: Uint8Array) => new Uint8Array(createHash(alg).update(d).digest());

export interface OpcionesFirma {
  identificador: string;
  /** Si se dan, se ligan en los slots 1 y 3 (firma de bundle). Sin ellos: firma de ejecutable suelto (caso N4c). */
  infoPlist?: Uint8Array;
  codeResources?: Uint8Array;
}

/** Mach-O armv7 sintético con una firma de estructura codesign que cubre sus bytes reales. */
export function machoFirmadoSintetico(firma: OpcionesFirma, opciones: OpcionesSinteticas = {}, cuerpo = 6000): Uint8Array {
  const base = machoSintetico({ ...opciones, firma: true, cuerpoFijo: cuerpo });
  return refirmarSintetico(base.subarray(0, cuerpo), firma);
}

/**
 * Refirma `cuerpo` (Mach-O cuyo último load command es LC_CODE_SIGNATURE, sin el blob): pone dataoff/datasize
 * y añade el SuperBlob al final. Lo mismo que hace codesign --force sobre un ejecutable ya firmado.
 */
export function refirmarSintetico(cuerpoOriginal: Uint8Array, f: OpcionesFirma): Uint8Array {
  const n = cuerpoOriginal.length;
  const ident = new TextEncoder().encode(f.identificador + "\0");
  const bundle = !!(f.infoPlist && f.codeResources);
  const nEspeciales = bundle ? 3 : 2;
  const nCodigo = Math.ceil(n / PAGINA);
  const req = new Uint8Array(12);
  { const dv = new DataView(req.buffer); u32(dv, 0, 0xfade0c01); u32(dv, 4, 12); u32(dv, 8, 0); }
  const cms = new Uint8Array(8);
  { const dv = new DataView(cms.buffer); u32(dv, 0, 0xfade0b01); u32(dv, 4, 8); }
  const largoCd = (tam: number) => 88 + ident.length + (nEspeciales + nCodigo) * tam;
  const cds = [{ tipo: 0, alg: "sha1" as const, tam: 20, hashType: 1 }, { tipo: 0x1000, alg: "sha256" as const, tam: 32, hashType: 2 }];
  const blobs: [number, number][] = [[0, largoCd(20)], [2, req.length], [0x1000, largoCd(32)], [0x10000, cms.length]];
  const cabecera = 12 + blobs.length * 8;
  const total = cabecera + blobs.reduce((s, [, l]) => s + l, 0);
  const out = new Uint8Array(n + total);
  out.set(cuerpoOriginal);
  const dvo = new DataView(out.buffer);
  // LC_CODE_SIGNATURE es el último comando: termina en 28 + sizeofcmds.
  const fin = 28 + dvo.getUint32(20, true);
  if (dvo.getUint32(fin - 16, true) !== 0x1d) throw new Error("fixture: el último load command no es LC_CODE_SIGNATURE");
  dvo.setUint32(fin - 8, n, true);
  dvo.setUint32(fin - 4, total, true);
  // SuperBlob
  u32(dvo, n, 0xfade0cc0); u32(dvo, n + 4, total); u32(dvo, n + 8, blobs.length);
  let off = cabecera;
  blobs.forEach(([tipo, l], i) => { u32(dvo, n + 12 + i * 8, tipo); u32(dvo, n + 16 + i * 8, off); off += l; });
  const codigo = out.subarray(0, n);
  let pos = n + cabecera;
  for (const [tipo, l] of blobs) {
    const cd = cds.find((c) => c.tipo === tipo);
    if (cd) {
      const b = out.subarray(pos, pos + l), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
      const hashOffset = 88 + ident.length + nEspeciales * cd.tam;
      u32(dv, 0, 0xfade0c02); u32(dv, 4, l); u32(dv, 8, 0x20400); u32(dv, 12, 0x2 /* adhoc */);
      u32(dv, 16, hashOffset); u32(dv, 20, 88); u32(dv, 24, nEspeciales); u32(dv, 28, nCodigo); u32(dv, 32, n);
      b[36] = cd.tam; b[37] = cd.hashType; b[38] = 0; b[39] = 12;
      b.set(ident, 88);
      const especial = (slot: number, d: Uint8Array) => b.set(h(cd.alg, d), hashOffset - slot * cd.tam);
      especial(2, req);
      if (bundle) { especial(1, f.infoPlist!); especial(3, f.codeResources!); }
      for (let i = 0; i < nCodigo; i++) b.set(h(cd.alg, codigo.subarray(i * PAGINA, Math.min((i + 1) * PAGINA, n))), hashOffset + i * cd.tam);
    } else if (tipo === 2) out.set(req, pos);
    else out.set(cms, pos);
    pos += l;
  }
  return out;
}

const b64 = (d: Uint8Array) => Buffer.from(d).toString("base64");

/** CodeResources con la forma del de codesign (files v1 + files2 v2), para los recursos dados. */
export function codeResourcesSintetico(recursos: ReadonlyMap<string, Uint8Array>): Uint8Array {
  const nombres = [...recursos.keys()].sort();
  const files = nombres.map((r) => `\t\t<key>${r}</key>\n\t\t<data>\n\t\t${b64(h("sha1", recursos.get(r)!))}\n\t\t</data>\n`).join("");
  const files2 = nombres.map((r) => `\t\t<key>${r}</key>\n\t\t<dict>\n\t\t\t<key>hash</key>\n\t\t\t<data>\n\t\t\t${b64(h("sha1", recursos.get(r)!))}\n\t\t\t</data>\n\t\t\t<key>hash2</key>\n\t\t\t<data>\n\t\t\t${b64(h("sha256", recursos.get(r)!))}\n\t\t\t</data>\n\t\t</dict>\n`).join("");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n<dict>\n\t<key>files</key>\n\t<dict>\n${files}\t</dict>\n\t<key>files2</key>\n\t<dict>\n${files2}\t</dict>\n\t<key>rules</key>\n\t<dict>\n\t\t<key>^.*</key>\n\t\t<true/>\n\t</dict>\n\t<key>rules2</key>\n\t<dict>\n\t\t<key>^.*</key>\n\t\t<true/>\n\t\t<key>^Info\\.plist$</key>\n\t\t<dict>\n\t\t\t<key>omit</key>\n\t\t\t<true/>\n\t\t\t<key>weight</key>\n\t\t\t<real>20</real>\n\t\t</dict>\n\t</dict>\n</dict>\n</plist>\n`;
  return new TextEncoder().encode(xml);
}
