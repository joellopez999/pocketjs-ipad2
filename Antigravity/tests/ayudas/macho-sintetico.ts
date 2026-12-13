// FIXTURE SINTÉTICO: construye cabeceras Mach-O armv7 mínimas para probar macho.ts y empaquetar.ts.
// No es un binario de Apple, no contiene código ejecutable y no se compiló con ningún toolchain.
import { LC, MH_MAGIC, CPU_TYPE_ARM, CPU_SUBTYPE_ARM_V7, MH_EXECUTE, MH_NOUNDEFS, MH_DYLDLINK, MH_TWOLEVEL, MH_PIE, DYLIBS_HOST } from "../../nativo/herramientas/macho.ts";

export interface OpcionesSinteticas {
  magic?: number;
  cputype?: number;
  cpusubtype?: number;
  filetype?: number;
  pie?: boolean;
  main?: boolean;
  unixThread?: boolean;
  versionMin?: [number, number];
  sdk?: [number, number];
  buildVersion?: boolean;
  secciones?: string[];
  dylibs?: string[];
  firma?: boolean;
  /** Bytes del falso blob de firma: por defecto un SuperBlob vacío 0xfade0cc0 (SOLO forma, no es una firma). */
  blobFirma?: "superblob" | "basura" | "fuera";
  /** Tamaño fijo de lo que precede a la firma; __TEXT lo cubre entero (para comparar antes/después de firmar). */
  cuerpoFijo?: number;
}

const pad = (n: number) => (n + 3) & ~3;
const enc = (v: [number, number]) => ((v[0] << 16) | (v[1] << 8)) >>> 0;

export function machoSintetico(o: OpcionesSinteticas = {}): Uint8Array {
  const cmds: Uint8Array[] = [];
  const nuevo = (cmd: number, size: number, rellenar: (dv: DataView, b: Uint8Array) => void) => {
    const b = new Uint8Array(size);
    const dv = new DataView(b.buffer);
    dv.setUint32(0, cmd, true);
    dv.setUint32(4, size, true);
    rellenar(dv, b);
    cmds.push(b);
  };
  const nombre = (b: Uint8Array, at: number, t: string) => b.set(new TextEncoder().encode(t), at);
  nuevo(LC.SEGMENT, 56, (dv, b) => { nombre(b, 8, "__TEXT"); if (o.cuerpoFijo) dv.setUint32(36, o.cuerpoFijo, true); });
  const secs = o.secciones ?? ["__pocket_js", "__pocket_pak"];
  nuevo(LC.SEGMENT, 56 + 68 * secs.length, (dv, b) => {
    nombre(b, 8, "__DATA");
    dv.setUint32(48, secs.length, true);
    secs.forEach((s, i) => { nombre(b, 56 + i * 68, s); nombre(b, 56 + i * 68 + 16, "__DATA"); });
  });
  nuevo(LC.LOAD_DYLINKER, pad(12 + 14), (dv, b) => { dv.setUint32(8, 12, true); nombre(b, 12, "/usr/lib/dyld"); });
  if (o.versionMin !== undefined || o.sdk !== undefined || !o.buildVersion) {
    nuevo(LC.VERSION_MIN_IPHONEOS, 16, (dv) => { dv.setUint32(8, enc(o.versionMin ?? [9, 0]), true); dv.setUint32(12, enc(o.sdk ?? [9, 3]), true); });
  }
  if (o.buildVersion) nuevo(LC.BUILD_VERSION, 24, () => {});
  if (o.main ?? true) nuevo(LC.MAIN, 24, () => {});
  if (o.unixThread) nuevo(LC.UNIXTHREAD, 84, () => {});
  for (const d of o.dylibs ?? [...DYLIBS_HOST]) nuevo(LC.LOAD_DYLIB, pad(24 + d.length + 1), (dv, b) => { dv.setUint32(8, 24, true); nombre(b, 24, d); });
  const firma = o.firma ?? true;
  if (firma) nuevo(LC.CODE_SIGNATURE, 16, () => {});
  const sizeofcmds = cmds.reduce((s, c) => s + c.length, 0);
  const cuerpo = o.cuerpoFijo ?? 28 + sizeofcmds + 64;
  if (cuerpo < 28 + sizeofcmds) throw new Error("cuerpoFijo menor que los load commands");
  const out = new Uint8Array(cuerpo + (firma ? 16 : 0));
  if (firma) {
    const lc = cmds[cmds.length - 1]!, ldv = new DataView(lc.buffer);
    ldv.setUint32(8, o.blobFirma === "fuera" ? out.length : cuerpo, true);
    ldv.setUint32(12, 12, true);
    const bdv = new DataView(out.buffer);
    if (o.blobFirma !== "basura" && o.blobFirma !== "fuera") { bdv.setUint32(cuerpo, 0xfade0cc0, false); bdv.setUint32(cuerpo + 4, 12, false); bdv.setUint32(cuerpo + 8, 0, false); }
  }
  const dv = new DataView(out.buffer);
  dv.setUint32(0, o.magic ?? MH_MAGIC, true);
  dv.setInt32(4, o.cputype ?? CPU_TYPE_ARM, true);
  dv.setInt32(8, o.cpusubtype ?? CPU_SUBTYPE_ARM_V7, true);
  dv.setUint32(12, o.filetype ?? MH_EXECUTE, true);
  dv.setUint32(16, cmds.length, true);
  dv.setUint32(20, sizeofcmds, true);
  dv.setUint32(24, (MH_NOUNDEFS | MH_DYLDLINK | MH_TWOLEVEL | ((o.pie ?? true) ? MH_PIE : 0)) >>> 0, true);
  let off = 28;
  for (const c of cmds) { out.set(c, off); off += c.length; }
  return out;
}
