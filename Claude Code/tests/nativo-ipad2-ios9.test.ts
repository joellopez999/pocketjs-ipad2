// Pruebas del fork NATIVO ipad2-ios9 que se pueden hacer sin Mac ni iPad:
//   - el parche reproduce el fork a partir del blob exacto del upstream fddc5f3;
//   - el código fuente del host declara solo símbolos y clases inventariados;
//   - el manifiesto del SDK 9.3 coincide con la evidencia medida y el validador rechaza variantes falsas;
//   - el lector de TBD y el comprobador de Mach-O se comportan como se documenta (fixtures SINTÉTICOS);
//   - el empaquetado exige un Mach-O armv7 y es determinista;
//   - el plan de comandos lleva las decisiones del manifiesto (PIE, LC_MAIN, -platform_version);
//   - las entradas reales del .pocket se preparan con el código del upstream.
// NADA de esto compila, enlaza ni ejecuta el host: no es prueba de runtime, render ni compatibilidad.
import { test, expect, describe } from "bun:test";
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";
import { construirToolchain } from "../nativo/herramientas/generar_toolchain.ts";
import { validarManifiestoSdk, SIMBOLOS_HOST, SYSROOT_REQUERIDO, generarTbd } from "../perfiles/ipad2-ios9-dev/manifiesto.ts";
import { leerTbd, resolverSimbolos, reexportsSinDocumento } from "../nativo/herramientas/tbd.ts";
import { comprobarEjecutable, leerMachO, DYLIBS_HOST, DYLIB_LIBGCC, leerOtoolL, comprobarOtoolL, contrastarOtoolConBytes, compararAntesYDespuesDeFirmar, comprobarCodesignDv, NOMBRE_LC } from "../nativo/herramientas/macho.ts";
import { prepararApp, empaquetarIpa, comprobarAppFirmada, leerApp, leerZip, zip, expectativas, icono, crc32 } from "../nativo/herramientas/empaquetar.ts";
import { comprobarCodesignDvBundle, recursosSellables, leerPlistXml } from "../nativo/herramientas/firma.ts";
import { machoFirmadoSintetico, refirmarSintetico, codeResourcesSintetico } from "./ayudas/firma-sintetica.ts";
import { comprobarAlcance, lineasConCondicion } from "../nativo/herramientas/alcance_c.ts";
import { planDeComandos, planComoTexto, decisiones, prepararEntradas, informeSimbolos, leerOpciones, IDENTIDAD, BASE_UPSTREAM, comprobarRutasEnlace, rutasDeBusqueda, versionesMinimasObjetos, informeRust } from "../nativo/herramientas/ipad2-ios9.ts";
import { archivosIpa } from "../perfiles/ipad2-ios9-dev/contrato.ts";
import { machoSintetico } from "./ayudas/macho-sintetico.ts";

const RAIZ = resolve(import.meta.dir, "..");
const r = (p: string) => resolve(RAIZ, p);
const UP = r("upstream/pocketjs");
const sha = (b: Uint8Array | string) => createHash("sha256").update(b).digest("hex");
const git = (...a: string[]) => {
  const x = Bun.spawnSync(["git", ...a], { stdout: "pipe", stderr: "pipe" });
  if (!x.success) throw new Error(x.stderr.toString());
  return x.stdout;
};
const tmp = () => mkdtempSync(join(tmpdir(), "ipad2-ios9-"));
const TC = JSON.parse(readFileSync(r("perfiles/ipad2-ios9-dev/toolchain.json"), "utf8"));
const IOS6 = JSON.parse(readFileSync(r("upstream/pocketjs/tools/build/toolchains/ios6/manifest.json"), "utf8"));
const EVIDENCIA = JSON.parse(readFileSync(r("Evidencia SDK/Hashes stubs SDK.json"), "utf8"));
const HOST = readFileSync(r("nativo/ipad2-ios9/host.c"), "utf8");
const copia = (o: any) => JSON.parse(JSON.stringify(o));

describe("fork del host: parche contra fddc5f3", () => {
  test("el upstream sigue en la base declarada", () => {
    expect(git("-C", UP, "rev-parse", "HEAD").toString().trim()).toBe(BASE_UPSTREAM);
  });
  for (const f of ["host.c", "runtime.c"]) {
    test(`git apply de ${f}.patch sobre el blob del upstream da exactamente nativo/ipad2-ios9/${f}`, () => {
      const d = tmp();
      try {
        mkdirSync(join(d, "programs/ipodtouch4"), { recursive: true });
        writeFileSync(join(d, `programs/ipodtouch4/${f}`), git("-C", UP, "show", `${BASE_UPSTREAM}:programs/ipodtouch4/${f}`));
        const x = Bun.spawnSync(["git", "-c", "core.autocrlf=false", "apply", "--unsafe-paths", "--directory=.", r(`nativo/ipad2-ios9/${f}.patch`)], { cwd: d, stdout: "pipe", stderr: "pipe" });
        expect(x.stderr.toString()).toBe("");
        expect(x.success).toBe(true);
        expect(sha(readFileSync(join(d, `programs/ipad2-ios9/${f}`)))).toBe(sha(readFileSync(r(`nativo/ipad2-ios9/${f}`))));
      } finally { rmSync(d, { recursive: true, force: true }); }
    });
  }
});

describe("fork del host: contenido del código fuente (no es compilación)", () => {
  test("admite solo 1024x768 @1 y no conserva superficies del iPod", () => {
    expect(HOST).toContain("g_package.raster_density != 1 ||\n      g_package.view_width != 1024 || g_package.view_height != 768");
    expect(HOST).not.toMatch(/\b(320|480|640|960)\b/);
    expect(HOST).toContain("static int g_package_width = 768;");
  });
  test("crea un controlador raíz solo vertical y lo asigna antes de makeKeyAndVisible", () => {
    const asigna = HOST.indexOf('send_void_object(g_window, "setRootViewController:", g_root_controller);');
    const visible = HOST.indexOf('send_void(g_window, "makeKeyAndVisible");');
    expect(asigna).toBeGreaterThan(0);
    expect(visible).toBeGreaterThan(asigna);
    expect(HOST).toContain('objc_getClass("UIViewController"), "PocketJSRuntimeViewController"');
    expect(HOST).toContain("#define POCKET_INTERFACE_ORIENTATION_MASK_PORTRAIT 2U");
    expect(HOST).toContain('(void (*)(void))pocket_controller_supported_orientations, "I@:"');
    expect(HOST).toMatch(/register_view_class\(\) == NULL \|\| register_error_view_class\(\) == NULL \|\| register_view_controller_class\(\) == NULL/);
  });
  test("conserva la rotación de cuarto de vuelta del iPod sobre la vista del controlador", () => {
    expect(HOST).toContain("CGAffineTransform quarter_turn = {0.0f, 1.0f, -1.0f, 0.0f, 0.0f, 0.0f};");
    expect(HOST).toContain('send_void_object(g_root_container, "addSubview:", g_view);');
  });
  test("cada función externa declarada está en SIMBOLOS_HOST", () => {
    const declaradas = [...HOST.matchAll(/^extern [^(;]*?\**\b([A-Za-z_][A-Za-z0-9_]*)\s*\(/gm)].map((m) => `_${m[1]}`);
    const inventario = new Set(Object.values(SIMBOLOS_HOST.enlace).flat() as string[]);
    expect(declaradas.length).toBeGreaterThan(15);
    expect(declaradas.filter((s) => !inventario.has(s))).toEqual([]);
  });
  test("cada clase de objc_getClass y cada dlsym está inventariada", () => {
    const propias = new Set(["PocketJSRuntimeView", "PocketJSErrorView", "PocketJSRuntimeViewController", "PocketJSRuntimeDelegate", "PocketJSHttpDelegate"]);
    const clases = new Set([...HOST.matchAll(/objc_getClass\("([A-Za-z]+)"\)/g)].map((m) => m[1]!).filter((c) => !propias.has(c)));
    expect([...clases].filter((c) => !(SIMBOLOS_HOST.clasesObjC as readonly string[]).includes(c))).toEqual([]);
    const dl = [...HOST.matchAll(/dlsym\([a-z]+, "([A-Za-z]+)"\)/g)].map((m) => m[1]!);
    const inv = new Set(Object.values(SIMBOLOS_HOST.dlsym).flat() as string[]);
    expect(dl.length).toBe(11);
    expect(dl.filter((s) => !inv.has(s))).toEqual([]);
  });
  test("no referencia el instalador iOS 6 ni MobileInstallation", () => {
    for (const f of ["host.c", "runtime.c"]) expect(readFileSync(r(`nativo/ipad2-ios9/${f}`), "utf8")).not.toMatch(/installer|MobileInstallation/);
  });
});

describe("manifiesto del SDK 9.3 (toolchain.json)", () => {
  test("se regenera byte a byte desde la evidencia del coordinador", () => {
    expect(JSON.stringify(construirToolchain(EVIDENCIA), null, 2) + "\n").toBe(readFileSync(r("perfiles/ipad2-ios9-dev/toolchain.json"), "utf8"));
  });
  test("los 7 stubs y SDKSettings llevan exactamente los hashes medidos", () => {
    const ev = new Map(EVIDENCIA.map((e: any) => [e.path, e]));
    for (const p of SYSROOT_REQUERIDO) {
      expect(TC.compiler.sysrootFiles[p].sha256).toBe((ev.get(p) as any).sha256);
      expect(TC.compiler.sysrootFiles[p].archs).toContain("armv7");
    }
    expect(TC.sdk.sdkSettingsSha256).toBe((ev.get("SDKSettings.plist") as any).sha256);
    expect(TC.compiler.sysrootFiles["usr/lib/libgcc_s.1.tbd"].archs).toEqual(["armv7", "armv7s"]);
  });
  test("procedencia válida, pero NO aprobado: faltan digest oficial y revisión humana", () => {
    const v = validarManifiestoSdk(TC, IOS6);
    expect(v.errores).toEqual([]);
    expect(v.aprobado).toBe(false);
    expect(v.pendientes.length).toBe(2);
    expect(TC.revision.revisadoPor).toBeNull();
  });
  test("ningún hash coincide con el manifiesto iOS 6 del upstream", () => {
    const ios6 = new Set([...Object.values(IOS6.compiler.sysrootFiles), IOS6.firmware.sharedCacheLinkIdentitySha256]);
    for (const p of SYSROOT_REQUERIDO) expect(ios6.has(TC.compiler.sysrootFiles[p].sha256)).toBe(false);
  });
  const casos: [string, (m: any) => void, RegExp][] = [
    ["un campo archivoXip", (m) => { m.origen.archivoXipSha256 = m.origen.archivoSha256; }, /DMG, no un XIP/],
    ["contenedor xip", (m) => { m.origen.contenedor = "xip"; }, /contenedor/],
    ["SDK confundido con el firmware", (m) => { m.sdk.version = "9.3.5"; m.compiler.sdkVersion = "9.3.5"; }, /iphoneos9.3/],
    ["objetivo 9.3 en vez de 9.3.5", (m) => { m.objetivo.productVersion = "9.3"; }, /9\.3\.5/],
    ["firmware inventado", (m) => { m.firmware = { productVersion: "9.3.5" }; }, /firmware/],
    ["hash placeholder", (m) => { m.compiler.sysrootFiles["usr/lib/libobjc.tbd"].sha256 = "0".repeat(64); }, /placeholder/],
    ["hash de archivo vacío", (m) => { m.sdk.sdkSettingsSha256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"; }, /vacío/],
    ["hash iOS 6 reutilizado", (m) => { m.compiler.sysrootFiles["usr/lib/libSystem.tbd"].sha256 = IOS6.compiler.sysrootFiles["usr/lib/libSystem.tbd"]; }, /iOS 6/],
    ["stub sin armv7", (m) => { m.compiler.sysrootFiles["usr/lib/libgcc_s.1.tbd"].archs = ["arm64"]; }, /armv7/],
    ["stub ausente", (m) => { delete m.compiler.sysrootFiles["System/Library/Frameworks/OpenGLES.framework/OpenGLES.tbd"]; }, /falta/],
    ["Csu contradice LC_MAIN", (m) => { m.compiler.csu.necesario = true; }, /contradice/],
    ["mínimo por encima del SDK", (m) => { m.compiler.minimumVersion = "9.4"; m.compiler.target = "armv7-apple-ios9.4"; m.compiler.platformVersion = ["ios", "9.4", "9.3"]; }, /superar/],
    ["platform_version incoherente", (m) => { m.compiler.platformVersion = ["ios", "9.0", "9.0"]; }, /platformVersion/],
    ["revisor = quien midió", (m) => { m.revision.revisadoPor = m.revision.medidoPor; }, /quien revisa/],
    ["un agente como revisor", (m) => { m.revision.revisadoPor = "Claude Code"; }, /agente/],
    ["SDK transferido", (m) => { m.origen.transferidoFueraDelMac = true; }, /redistribuye/],
  ];
  for (const [nombre, mutar, patron] of casos) {
    test(`rechaza: ${nombre}`, () => {
      const m = copia(TC);
      mutar(m);
      const v = validarManifiestoSdk(m, IOS6);
      expect(v.errores.join("\n")).toMatch(patron);
      expect(v.aprobado).toBe(false);
    });
  }
  test("solo con revisión humana registrada y digest oficial pasa a aprobado (FIXTURE: revisor ficticio)", () => {
    const m = copia(TC);
    m.revision.revisadoPor = "REVISOR FICTICIO DE PRUEBA";
    m.origen.shaContrastadoConDigestOficial = true;
    expect(validarManifiestoSdk(m, IOS6)).toEqual({ errores: [], pendientes: [], aprobado: true });
  });
});

describe("lector de TBD (fixtures SINTÉTICOS con el formato de Xcode 7, no archivos de Apple)", () => {
  const V1 = [
    "---",
    "archs:           [ armv7, armv7s, arm64 ]",
    "platform:        ios",
    "install-name:    /usr/lib/libSystem.B.dylib",
    "current-version: 1226.10.1",
    "exports:         ",
    "  - archs:           [ armv7, armv7s, arm64 ]",
    "    re-exports:      [ /usr/lib/system/libsistema_falso.dylib ]",
    "    symbols:         [ _malloc, _free, _dlsym,",
    "                       _getsectdata, '_$ld$hide$os4.3$_x' ]",
    "  - archs:           [ arm64 ]",
    "    symbols:         [ _solo_arm64 ]",
    "...",
    "--- !tapi-tbd-v2",
    "archs:           [ armv7, arm64 ]",
    "install-name:    /usr/lib/system/libsistema_falso.dylib",
    "exports:",
    "  - archs:           [ armv7 ]",
    "    symbols:         [ _gettimeofday ]",
    "    objc-classes:    [ _ClaseFalsa ]",
    "...",
    "",
  ].join("\n");
  test("lee varios documentos, secuencias en varias líneas y comillas", () => {
    const d = leerTbd(V1);
    expect(d.map((x) => x.installName)).toEqual(["/usr/lib/libSystem.B.dylib", "/usr/lib/system/libsistema_falso.dylib"]);
    expect(d[0]!.version).toBe(1);
    expect([...d[0]!.exportsPorArch.get("armv7")!].sort()).toEqual(["_$ld$hide$os4.3$_x", "_dlsym", "_free", "_getsectdata", "_malloc"]);
    expect(d[0]!.exportsPorArch.get("arm64")!.has("_solo_arm64")).toBe(true);
    expect(d[0]!.exportsPorArch.get("armv7")!.has("_solo_arm64")).toBe(false);
    expect(d[1]!.exportsPorArch.get("armv7")!.has("_OBJC_CLASS_$_ClaseFalsa")).toBe(true);
  });
  test("resuelve a través de re-exports y respeta la arquitectura", () => {
    const d = leerTbd(V1);
    const res = resolverSimbolos(["_malloc", "_gettimeofday", "_solo_arm64", "_inexistente"], ["/usr/lib/libSystem.B.dylib"], d);
    expect(Object.fromEntries(res)).toEqual({
      _malloc: "/usr/lib/libSystem.B.dylib",
      _gettimeofday: "/usr/lib/system/libsistema_falso.dylib",
      _solo_arm64: null,
      _inexistente: null,
    });
    expect(reexportsSinDocumento(["/usr/lib/libSystem.B.dylib", "/usr/lib/libobjc.A.dylib"], d)).toEqual(["/usr/lib/libobjc.A.dylib"]);
  });
  test("lee también el formato v4 que escribe generarTbd", () => {
    const d = leerTbd(generarTbd("/usr/lib/libobjc.A.dylib", ["_objc_msgSend", "_sel_registerName"]));
    expect(d[0]!.version).toBe(4);
    expect([...d[0]!.exportsPorArch.get("armv7")!]).toEqual(["_objc_msgSend", "_sel_registerName"]);
  });
  test("falla con número de línea ante lo que no reconoce, en vez de adivinar", () => {
    expect(() => leerTbd("---\narchs: [ armv7 ]\ninstall-name: /x\nesto no es yaml\n...\n")).toThrow(/línea 4/);
    expect(() => leerTbd("---\narchs: [ armv7,\ninstall-name: /x\n")).toThrow(/sin cerrar/);
    expect(() => leerTbd("texto suelto")).toThrow(/fuera de un documento/);
  });
  test("informe de símbolos: separa los definidos en el enlace de los que pide al SDK", () => {
    const d = leerTbd(V1);
    const inf = informeSimbolos("a.o:\n_malloc\n_gettimeofday\n_interno\n_falta\n", "b.o:\n_interno\n", d, ["/usr/lib/libSystem.B.dylib"]);
    expect(inf.externos).toBe(3);
    expect(inf.sinResolver).toEqual(["_falta"]);
    expect(inf.porBiblioteca["/usr/lib/system/libsistema_falso.dylib"]).toEqual(["_gettimeofday"]);
  });
});

describe("comprobador de Mach-O (cabeceras SINTÉTICAS)", () => {
  const x = expectativas(decisiones(TC), true);
  test("acepta armv7 PIE + LC_MAIN + version 9.0 / sdk 9.3 + secciones del guest + firma", () => {
    expect(comprobarEjecutable(machoSintetico(), x)).toEqual([]);
    const m = leerMachO(machoSintetico());
    expect(m.versionMin).toEqual({ version: "9.0", sdk: "9.3" });
    expect(m.dylibs).toEqual([...DYLIBS_HOST]);
  });
  test("acepta libgcc_s.1 porque el manifiesto decide enlazarla", () => {
    expect(comprobarEjecutable(machoSintetico({ dylibs: [...DYLIBS_HOST, DYLIB_LIBGCC] }), x)).toEqual([]);
  });
  const malos: [string, Uint8Array, RegExp][] = [
    ["texto placeholder", new TextEncoder().encode("PLACEHOLDER: aquí irá el binario ARMv7 del Mac\n"), /no es Mach-O/],
    ["universal (fat)", new Uint8Array([0xca, 0xfe, 0xba, 0xbe, 0, 0, 0, 1, ...new Array(24).fill(0)]), /universal/],
    ["arm64", machoSintetico({ magic: 0xfeedfacf }), /64 bits/],
    ["armv7s en vez de armv7", machoSintetico({ cpusubtype: 11 }), /ARM\/V7/],
    ["dylib en vez de ejecutable", machoSintetico({ filetype: 6 }), /MH_EXECUTE/],
    ["sin PIE", machoSintetico({ pie: false }), /MH_PIE/],
    ["arranque Csu (LC_UNIXTHREAD)", machoSintetico({ main: false, unixThread: true }), /LC_MAIN/],
    ["sdk 9.0 (el defecto del driver clang que vio el coordinador)", machoSintetico({ sdk: [9, 0] }), /sdk 9\.0; se espera 9\.3/],
    ["mínimo 6.0 del iPod", machoSintetico({ versionMin: [6, 0] }), /version 6\.0/],
    ["LC_BUILD_VERSION", machoSintetico({ buildVersion: true }), /LC_BUILD_VERSION/],
    ["sin guest embebido", machoSintetico({ secciones: [] }), /__pocket_js/],
    ["sin firma", machoSintetico({ firma: false }), /LC_CODE_SIGNATURE/],
    ["biblioteca no prevista", machoSintetico({ dylibs: [...DYLIBS_HOST, "/usr/lib/libc++.1.dylib"] }), /no prevista/],
    ["falta UIKit", machoSintetico({ dylibs: DYLIBS_HOST.slice(1) }), /no enlaza .*UIKit/],
  ];
  for (const [n, b, p] of malos) test(`rechaza: ${n}`, () => expect(comprobarEjecutable(b, x).join("\n")).toMatch(p));
});

describe("empaquetado (ejecutable SINTÉTICO; el .ipa resultante solo existe en un directorio temporal)", () => {
  const preparar = (exe: Uint8Array) => {
    const d = tmp();
    writeFileSync(join(d, "exe"), exe);
    return d;
  };
  const opciones = (d: string, salida: string) => ({ ejecutable: join(d, "exe"), pocket: r("dist/ipad2-ios9-dev/calendario.pocket"), salida, identidad: IDENTIDAD, decisiones: decisiones(TC), buildId: "0123456789abcdef0123456789abcdef", hostAbi: 12 });
  test("se niega a preparar el .app con un texto en lugar del binario", () => {
    const d = preparar(new TextEncoder().encode("binario pendiente del Mac"));
    try { expect(() => prepararApp(opciones(d, join(d, "a")))).toThrow(/no es Mach-O/); expect(existsSync(join(d, "a"))).toBe(false); }
    finally { rmSync(d, { recursive: true, force: true }); }
  });
  test("se niega a preparar el .app con un Mach-O sin firma o sin PIE", () => {
    for (const exe of [machoSintetico({ firma: false }), machoSintetico({ pie: false })]) {
      const d = preparar(exe);
      try { expect(() => prepararApp(opciones(d, join(d, "a")))).toThrow(/no es el binario ARMv7 esperado/); }
      finally { rmSync(d, { recursive: true, force: true }); }
    }
  });
  test("contenido exacto del contrato, ZIP legible por Python y bytes deterministas (firma de bundle SIMULADA)", () => {
    const d = preparar(machoFirmadoSintetico({ identificador: "PocketJSiPad2-suelto" }));
    try {
      const hacer = (sub: string) => {
        const { app, receipt } = prepararApp(opciones(d, join(d, sub)));
        firmarBundleSimulado(app);
        return { receipt, app, ...empaquetarIpa({ app, salida: join(d, sub), identidad: IDENTIDAD, decisiones: decisiones(TC) }) };
      };
      const a = hacer("a"), b = hacer("b");
      expect(a.ipaSha256).toBe(b.ipaSha256);
      const py = Bun.spawnSync(["python", "-I", "-c", "import sys,zipfile,json;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print(json.dumps(sorted(i.filename for i in z.infolist() if not i.filename.endswith('/'))))", a.ipa], { stdout: "pipe", stderr: "pipe" });
      expect(py.stderr.toString()).toBe("");
      expect(JSON.parse(py.stdout.toString())).toEqual(archivosIpa(IDENTIDAD));
      expect(archivosIpa(IDENTIDAD)).toContain(`Payload/${IDENTIDAD.ejecutable}.app/_CodeSignature/CodeResources`);
      expect(a.entradas).toContain(`Payload/${IDENTIDAD.ejecutable}.app/_CodeSignature/`);
      expect(a.receipt.instalacion).toMatch(/NO soportada/);
      expect(a.receipt.deploymentTarget).toBe("9.0");
      expect(a.receipt.sdk).toBe("9.3");
      expect(Object.keys(a.receipt.files as object)).not.toContain(IDENTIDAD.ejecutable); // codesign del bundle lo cambia
      const plist = readFileSync(join(a.app, "Info.plist"), "utf8");
      expect(plist).toContain("<integer>2</integer>");
      expect(plist).toContain(`<key>MinimumOSVersion</key>\n  <string>${TC.compiler.minimumVersion}</string>`);
    } finally { rmSync(d, { recursive: true, force: true }); }
  });
  test("los PNG generados tienen firma, IHDR con el tamaño pedido y CRC correctos", () => {
    const p = icono(76);
    expect([...p.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const dv = new DataView(p.buffer, p.byteOffset);
    expect(dv.getUint32(16)).toBe(76);
    expect(dv.getUint32(20)).toBe(76);
    let o = 8;
    while (o < p.length) {
      const n = dv.getUint32(o);
      expect(crc32(p.subarray(o + 4, o + 8 + n))).toBe(dv.getUint32(o + 8 + n));
      o += 12 + n;
    }
    expect(o).toBe(p.length);
  });
});

describe("plan de comandos del build nativo", () => {
  const pasos = planDeComandos(TC, { features: { "text.glyphs.baked": true }, hostAbi: 12, offline: false });
  const texto = planComoTexto(pasos);
  const enlace = pasos.find((p) => p.id === "enlace")!.cmd;
  test("enlace con ld-classic, -platform_version ios 9.0 9.3, PIE y LC_MAIN (sin Csu ni -e start)", () => {
    expect(enlace[0]).toBe("$LD");
    expect(enlace.join(" ")).toContain("-platform_version ios 9.0 9.3 -Z -syslibroot $SDK -L$SDK/usr/lib -F$SDK/System/Library/Frameworks");
    expect(enlace).toContain("-pie");
    for (const no of ["-no_pie", "-e", "-iphoneos_version_min", "-no_uuid"]) expect(enlace).not.toContain(no);
    const comandos = pasos.map((p) => p.cmd.join(" ")).join("\n");
    expect(comandos).not.toMatch(/start\.s|dyld_glue|crt_globals|ldid|installer/);
    expect(texto).toContain("# enlace: DIFIERE del iPod");
    expect(enlace.slice(-2)).toEqual(["-lSystem", "-lgcc_s.1"]);
  });
  test("compila el runtime del fork y el resto del upstream sin cambios", () => {
    const rt = pasos.find((p) => p.id === "runtime")!.cmd;
    expect(rt).toContain("$FORK/runtime.c");
    expect(rt).toContain("-DPOCKET_LOGICAL_WIDTH=1024");
    expect(rt).toContain("-DPOCKET_LOGICAL_HEIGHT=768");
    expect(rt).toContain("-DPOCKET_RASTER_DENSITY=1");
    expect(rt).not.toContain("-DPOCKET_PACKAGE_RUNTIME");
    expect(pasos.filter((p) => p.cmd[0] === "$CLANG").every((p) => p.cmd.includes("armv7-apple-ios9.0"))).toBe(true);
    expect(pasos.map((p) => p.id)).toEqual(["runtime-sintaxis", "prueba-arranque-compilar", "quickjs-quickjs", "quickjs-cutils", "quickjs-dtoa", "quickjs-libregexp", "quickjs-libunicode", "rust-deployment-target", "rust-core", "offload", "qjs-program", "guest-adapter", "libc", "runtime", "nm-indefinidos", "nm-definidos", "nm-rust-indefinidos", "otool-rust", "enlace", "otool-sin-firmar", "nm-enlazado", "firma", "codesign-verificar", "codesign-mostrar", "otool-firmado", "prueba-arranque", "firma-bundle", "codesign-verificar-bundle", "codesign-mostrar-bundle", "ipa-extraer", "codesign-verificar-ipa"]);
    expect(pasos.find((p) => p.id === "rust-core")!.env!.IPHONEOS_DEPLOYMENT_TARGET).toBe("9.0");
  });
  test("las decisiones salen del manifiesto: con pie=false y Csu el plan cambia", () => {
    const m = copia(TC);
    m.compiler.pie = false;
    m.compiler.libgccS.enlazar = false;
    m.compiler.crtGlobals.enlazar = true;
    const otro = planDeComandos(m, { features: {}, hostAbi: 12, offline: true });
    const e = otro.find((p) => p.id === "enlace")!.cmd;
    expect(e).toContain("-no_pie");
    expect(e).not.toContain("-lgcc_s.1");
    expect(otro.some((p) => p.id === "crt-globals")).toBe(true);
    expect(otro.find((p) => p.id === "rust-core")!.cmd).toContain("--offline");
  });
  test("con ui.physics compila las operaciones 52..56, como el iPod", () => {
    const f = planDeComandos(TC, { features: { "ui.physics": true }, hostAbi: 12, offline: false });
    expect(f.find((p) => p.id === "qjs-program")!.cmd).toContain("-DPOCKET_PHYSICS");
    expect(pasos.find((p) => p.id === "qjs-program")!.cmd).not.toContain("-DPOCKET_PHYSICS");
  });
});

describe("entradas reales del .pocket (código del upstream, sin compilar nada)", () => {
  test("plan, JS y PAK del calendario para ipad2-ios9-dev, deterministas", async () => {
    const hashes: string[][] = [];
    for (let i = 0; i < 2; i++) {
      const d = tmp();
      try {
        const e = await prepararEntradas(leerOpciones(["--out", d]));
        expect(e.inputs.target).toBe("ipad2-ios9-dev");
        expect(e.inputs.viewport).toEqual({ logical: [1024, 768], physical: [1024, 768], presentation: "native", rasterDensity: 1 });
        const cab = readFileSync(e.cabecera, "utf8");
        expect(cab).toContain("#define POCKET_PROFILE_WIDTH 768u");
        expect(cab).toContain("#define POCKET_PROFILE_HEIGHT 1024u");
        const js = readFileSync(join(d, "native/app.js.bin"));
        expect(js[js.length - 1]).toBe(0);
        hashes.push([sha(readFileSync(e.app.planPath)), sha(js), sha(readFileSync(join(d, "native/app.pak"))), sha(cab)]);
      } finally { rmSync(d, { recursive: true, force: true }); }
    }
    expect(hashes[0]).toEqual(hashes[1]);
  });
  test("rechaza el .pocket del host web-app", async () => {
    const d = tmp();
    try { await expect(prepararEntradas(leerOpciones(["--out", d, "--pocket", r("dist/web-app/calendario.pocket")]))).rejects.toThrow(); }
    finally { rmSync(d, { recursive: true, force: true }); }
  });
});

// ---------------------------------------------------------------------------------------------------
// Corrección del fallo N4 (2026-11-08). Evidencia: «Evidencia fallo enlace minima/». Las salidas de ld y
// otool de estas pruebas son SINTÉTICAS (escritas a mano con el formato de ld64/otool); no son del Mac.
describe("fallo N4: el lector TBD abortaba antes de ld", () => {
  const ERR = r("Evidencia fallo enlace minima/N4-compilar.err.txt");
  test("la evidencia muestra el error del lector (no de ld) y el aviso de rustc", () => {
    const t = readFileSync(ERR, "utf8");
    expect(t).toContain("/usr/lib/libSystem.B.dylib: exports para armv7k, que no está en archs");
    expect(t).not.toMatch(/^ld: /m); // ld no llegó a ejecutarse
    expect(t).toContain("was set to 9.0, but the minimum supported by `rustc` is 10.0");
  });
  const CON_ARMV7K = [
    "---",
    "archs:           [ armv7, armv7s, arm64 ]",
    "platform:        ios",
    "install-name:    /usr/lib/libSystem.B.dylib",
    "exports:",
    "  - archs:           [ armv7, armv7s, armv7k, arm64 ]",
    "    symbols:         [ _malloc ]",
    "  - archs:           [ armv7k ]",
    "    symbols:         [ _solo_reloj ]",
    "...",
    "",
  ].join("\n");
  test("una sección exports con armv7k fuera de archs se ignora sin asignarla a armv7 (fixture SINTÉTICO)", () => {
    const [d] = leerTbd(CON_ARMV7K);
    expect(d!.archsSoloEnExports).toEqual(["armv7k"]);
    expect([...d!.exportsPorArch.get("armv7")!]).toEqual(["_malloc"]);
    expect(d!.exportsPorArch.has("armv7k")).toBe(false);
    expect(Object.fromEntries(resolverSimbolos(["_malloc", "_solo_reloj"], ["/usr/lib/libSystem.B.dylib"], [d!]))).toEqual({ _malloc: "/usr/lib/libSystem.B.dylib", _solo_reloj: null });
  });
  test("una arquitectura desconocida sigue siendo error", () => {
    expect(() => leerTbd(CON_ARMV7K.replace("[ armv7k ]", "[ armv9z ]"))).toThrow(/desconocida armv9z/);
    expect(() => leerTbd(CON_ARMV7K.replace("[ armv7, armv7s, arm64 ]", "[ armv7, inventada ]"))).toThrow(/desconocida inventada/);
  });
  test("compilar lee los TBD antes de compilar nada", () => {
    const fuente = readFileSync(r("nativo/herramientas/ipad2-ios9.ts"), "utf8");
    const cuerpo = fuente.slice(fuente.indexOf("async function compilar"));
    expect(cuerpo.indexOf("documentosSdk(o.sdk)")).toBeGreaterThan(0);
    expect(cuerpo.indexOf("documentosSdk(o.sdk)")).toBeLessThan(cuerpo.indexOf("prepararEntradas(o)"));
    expect(cuerpo.match(/documentosSdk\(/g)!.length).toBe(1);
  });
});

describe("fallo N4: el enlace no debe tocar rutas del Mac", () => {
  const pasos = planDeComandos(TC, { features: {}, hostAbi: 12, offline: false });
  const enlace = pasos.find((p) => p.id === "enlace")!.cmd;
  test("el comando de N4 llevaba -L/usr/lib y -F/System/Library/Frameworks; el plan actual no", () => {
    const n4 = readFileSync(r("Evidencia fallo enlace minima/comando-enlace-extraido.txt"), "utf8");
    expect(n4).toContain(" -L/usr/lib -F/System/Library/Frameworks ");
    const todo = pasos.map((p) => p.cmd.join(" ")).join("\n");
    expect(todo).not.toContain("-L/usr/lib");
    expect(todo).not.toContain("-F/System/Library/Frameworks");
  });
  test("toda -L/-F está dentro de $SDK, con -Z y -syslibroot $SDK", () => {
    const rutas = enlace.filter((a) => /^-[LF]/.test(a));
    expect(rutas).toEqual(["-L$SDK/usr/lib", "-F$SDK/System/Library/Frameworks"]);
    expect(enlace).toContain("-Z");
    expect(enlace[enlace.indexOf("-syslibroot") + 1]).toBe("$SDK");
    expect(enlace.filter((a) => a === "-syslibroot")).toHaveLength(1);
    for (const a of enlace) expect(a).not.toMatch(/^-[LF]?\/(usr|System|Library|opt)\b/);
    expect(enlace).toContain("-v");
    expect(enlace).toContain("-t");
  });
  const SDK = "/Users/x/Library/Caches/PocketJS setup/SDK iOS 9.3/iPhoneOS9.3.sdk";
  const OUT = "/Users/x/Library/Caches/PocketJS setup/integración PocketJS/proyecto/build/ipad2-ios9";
  const v = (libs: string[], fws: string[]) =>
    ["@(#)PROGRAM:ld-classic  PROJECT:ld64-SINTETICO", "configured to support archs: armv6 armv7 armv7s arm64", "Library search paths:", ...libs.map((l) => `\t${l}`), "Framework search paths:", ...fws.map((f) => `\t${f}`), "ld: warning: object file (x.a(y.o)) was built for newer iOS version (10.0) than being linked (9.0)"].join("\n");
  const traza = [`${OUT}/native/runtime.o`, `${OUT}/rust-target/armv7-apple-ios/release/libpocket_native_program.a(pocket.o)`, `${SDK}/usr/lib/libSystem.tbd`, `${SDK}/usr/lib/system/libsystem_c.tbd`, `${SDK}/System/Library/Frameworks/UIKit.framework/UIKit.tbd`].join("\n");
  const raices = { sdk: [SDK], propios: [OUT] };
  test("acepta un enlace que solo buscó y cargó dentro del SDK (salida SINTÉTICA de ld -v -t)", () => {
    const res = comprobarRutasEnlace(v([`${SDK}/usr/lib`], [`${SDK}/System/Library/Frameworks/`]), traza, raices);
    expect(res.errores).toEqual([]);
    expect(res.cargadosDelSdk).toHaveLength(3);
  });
  test("rechaza la caída a rutas del Mac que hace ld cuando el SDK no tiene /usr/local/lib o /Library/Frameworks", () => {
    const res = comprobarRutasEnlace(v([`${SDK}/usr/lib`, "/usr/local/lib"], ["/Library/Frameworks/", `${SDK}/System/Library/Frameworks/`]), traza, raices);
    expect(res.errores.join("\n")).toContain("ruta de bibliotecas fuera del SDK: /usr/local/lib");
    expect(res.errores.join("\n")).toContain("ruta de frameworks fuera del SDK: /Library/Frameworks/");
  });
  test("rechaza un libSystem cargado del Mac aunque las rutas parezcan bien", () => {
    const res = comprobarRutasEnlace(v([`${SDK}/usr/lib`], [`${SDK}/System/Library/Frameworks`]), traza.replace(`${SDK}/usr/lib/libSystem.tbd`, "/usr/lib/libSystem.B.dylib"), raices);
    expect(res.errores.join("\n")).toContain("fuera del SDK y de $OUT: /usr/lib/libSystem.B.dylib");
    expect(res.errores.join("\n")).toContain("no muestra libSystem cargado desde el SDK");
  });
  test("sin la sección de rutas de ld -v no da el enlace por demostrado", () => {
    expect(rutasDeBusqueda("@(#)PROGRAM:ld\n")).toBeNull();
    expect(comprobarRutasEnlace("", traza, raices).errores[0]).toMatch(/no imprimió/);
  });
  test("compara en NFC: una ruta de ld en NFD («integración») sigue siendo de $OUT", () => {
    const nfd = traza.normalize("NFD");
    expect(nfd).not.toBe(traza);
    expect(comprobarRutasEnlace(v([`${SDK}/usr/lib`], [`${SDK}/System/Library/Frameworks`]), nfd, raices).errores).toEqual([]);
  });
});

describe("Rust frente a iOS 9.3.5 (el aviso de rustc no se oculta ni se convierte en 10.0)", () => {
  const pasos = planDeComandos(TC, { features: {}, hostAbi: 12, offline: false });
  test("se pide 9.0, el manifiesto registra que rustc usa 10.0, y el binario y el Info.plist siguen en 9.0", () => {
    expect(pasos.find((p) => p.id === "rust-core")!.env!.IPHONEOS_DEPLOYMENT_TARGET).toBe("9.0");
    expect(TC.compiler.rustDeploymentTarget).toMatchObject({ pedido: "9.0", minimoRustc: "10.0" });
    expect(TC.compiler.minimumVersion).toBe("9.0");
    expect(TC.compiler.platformVersion).toEqual(["ios", "9.0", "9.3"]);
    const diag = pasos.find((p) => p.id === "rust-deployment-target")!;
    expect(diag.opcional).toBe(true);
    expect(diag.cmd.slice(0, 3)).toEqual(["$RUSTC", "--print", "deployment-target"]);
    expect(pasos.find((p) => p.id === "otool-rust")!.cmd.at(-1)).toContain("libpocket_native_program.a");
  });
  const OTOOL = [
    "libpocket_native_program.a(a.o):", "Load command 0", "      cmd LC_SEGMENT", "Load command 1", "      cmd LC_VERSION_MIN_IPHONEOS", "  cmdsize 16", "  version 10.0", "      sdk n/a",
    "libpocket_native_program.a(b.o):", "Load command 0", "      cmd LC_VERSION_MIN_IPHONEOS", "  cmdsize 16", "  version 10.0", "      sdk n/a",
    "Load command 1", "      cmd LC_BUILD_VERSION", "  cmdsize 24", " platform 2", "    minos 9.0", "      sdk 9.3",
  ].join("\n");
  test("mide la versión de cada objeto en la salida de otool -l (SINTÉTICA)", () => {
    expect(versionesMinimasObjetos(OTOOL)).toEqual({ "10.0": 2, "9.0": 1 });
  });
  test("el informe Rust separa lo que existe en el SDK 9.3 de lo que no, y marca los objetos por encima de 9.0", () => {
    const docs = leerTbd(["---", "archs: [ armv7 ]", "install-name: /usr/lib/libSystem.B.dylib", "exports:", "  - archs: [ armv7 ]", "    symbols: [ _memcpy, _malloc ]", "..."].join("\n"));
    const inf = informeRust({ nmRust: "x.o:\n_malloc\n_pocket_host_draw\n_os_unfair_lock_lock\n", nmDefinidos: "runtime.o:\n_pocket_host_draw\n", otoolRust: OTOOL, rustcDeploymentTarget: "10.0", pedido: "9.0" }, docs, ["/usr/lib/libSystem.B.dylib"]);
    expect(inf.porBiblioteca).toEqual({ "/usr/lib/libSystem.B.dylib": ["_malloc"] });
    expect(inf.sinResolverEnSdk93).toEqual(["_os_unfair_lock_lock"]);
    expect(inf.objetosPorEncimaDelPedido).toEqual(["10.0"]);
    expect(inf.alcance).toContain("NO prueba");
  });
});

// ---------------------------------------------------------------------------------------------------
// Corrección del fallo N4b (2026-11-08): «otool-classic no muestra LC_CODE_SIGNATURE». Evidencia REAL de
// Apple en «Evidencia firma N4b/» (otool -l y codesign -dv del binario armv7 firmado, sha 273d119f…).
// Los Mach-O de estas pruebas son SINTÉTICOS (tests/ayudas/macho-sintetico.ts): su «firma» es un SuperBlob
// vacío que solo tiene la FORMA; la validez criptográfica la decide `codesign --verify` en el Mac.
describe("fallo N4b: otool se leía ANTES de firmar", () => {
  const EV = (f: string) => readFileSync(r(`Evidencia firma N4b/${f}`), "utf8");
  const OTOOL_REAL = EV("03-otool-l-completo.txt");
  const DV_REAL = EV("06-codesign-dv.txt");
  const x = { versionMin: "9.0", sdk: "9.3", entrada: "LC_MAIN" as const };
  // Lo que otool-classic imprimía en N4b: el mismo binario sin el último comando (-no_adhoc_codesign). DERIVADO.
  const OTOOL_SIN_FIRMA = OTOOL_REAL.slice(0, OTOOL_REAL.indexOf("Load command 18"));

  test("la salida real de otool -l del binario firmado se lee por comandos: 19, el último LC_CODE_SIGNATURE", () => {
    const c = leerOtoolL(OTOOL_REAL);
    expect(c).toHaveLength(19);
    expect(c.at(-1)).toMatchObject({ cmd: "LC_CODE_SIGNATURE", campos: { dataoff: "4511408", datasize: "75776" } });
    expect(c.find((k) => k.cmd === "LC_VERSION_MIN_IPHONEOS")!.campos).toMatchObject({ version: "9.0", sdk: "9.3" });
    expect(c.flatMap((k) => k.secciones.map((s) => s.sectname))).toContain("__pocket_pak");
    expect([...new Set(c.map((k) => k.cmd))].every((n) => [...NOMBRE_LC.values()].includes(n))).toBe(true);
  });
  test("REPRODUCE N4b: la salida de antes de firmar, exigida como firmada, da el error de N4b", () => {
    expect(comprobarOtoolL(OTOOL_SIN_FIRMA, { ...x, firmado: true }).join("\n")).toMatch(/0 LC_CODE_SIGNATURE/);
  });
  test("con la corrección: antes de firmar se exige SIN firma, y después CON firma (salida real de Apple)", () => {
    expect(comprobarOtoolL(OTOOL_SIN_FIRMA, { ...x, firmado: false })).toEqual([]);
    expect(comprobarOtoolL(OTOOL_REAL, { ...x, firmado: true })).toEqual([]);
    expect(comprobarOtoolL(OTOOL_REAL, { ...x, firmado: false }).join("\n")).toMatch(/ya lleva LC_CODE_SIGNATURE/);
  });
  test("los demás controles siguen: versión, sdk, entrada y guest se comprueban por comando, no por subcadena", () => {
    const vm = OTOOL_REAL.replace("  version 9.0\n      sdk 9.3", "  version 6.0\n      sdk 9.0");
    expect(vm).not.toBe(OTOOL_REAL);
    expect(vm).toContain("current version"); // «current version …» de las dylibs ya no puede pasar por «version 9.0»
    expect(comprobarOtoolL(vm, { ...x, firmado: true }).join("\n")).toMatch(/version 6\.0; se espera 9\.0[\s\S]*sdk 9\.0; se espera 9\.3/);
    expect(comprobarOtoolL(OTOOL_REAL.replace("cmd LC_MAIN", "cmd LC_UNIXTHREAD"), { ...x, firmado: true }).join("\n")).toMatch(/LC_MAIN/);
    expect(comprobarOtoolL(OTOOL_REAL.replace("sectname __pocket_js", "sectname __otra"), { ...x, firmado: true }).join("\n")).toMatch(/__pocket_js/);
    expect(comprobarOtoolL("", { ...x, firmado: true })).toEqual(["otool -l no imprimió ningún load command"]);
  });
  test("codesign -dv real: thin armv7, ad hoc, VersionMin 9.0 y VersionSDK 9.3", () => {
    expect(comprobarCodesignDv(DV_REAL, x)).toEqual([]);
    expect(comprobarCodesignDv(DV_REAL.replace("VersionSDK=590592", "VersionSDK=589824"), x).join("\n")).toMatch(/VersionSDK=589824; se espera 590592/);
    expect(comprobarCodesignDv(DV_REAL.replace("Format=Mach-O thin (armv7)", "Format=Mach-O universal (armv7 arm64)"), x).join("\n")).toMatch(/Format/);
    expect(comprobarCodesignDv(DV_REAL.replace("Signature=adhoc", "Signature=size=9000"), x).join("\n")).toMatch(/Signature/);
  });
  test("el plan lee el binario sin firmar ANTES de firmar y vuelve a leerlo DESPUÉS; ya no hay un «otool» ambiguo", () => {
    const ids = planDeComandos(TC, { features: {}, hostAbi: 12, offline: false }).map((p) => p.id);
    const i = (n: string) => ids.indexOf(n);
    expect(ids).not.toContain("otool");
    expect(i("enlace")).toBeLessThan(i("otool-sin-firmar"));
    expect(i("otool-sin-firmar")).toBeLessThan(i("firma"));
    expect(i("firma")).toBeLessThan(i("codesign-verificar"));
    expect(i("codesign-verificar")).toBeLessThan(i("otool-firmado"));
    expect(i("codesign-mostrar")).toBeLessThan(i("otool-firmado"));
    expect(i("otool-firmado")).toBeLessThan(i("firma-bundle")); // N4c: después viene la firma del bundle
    const enlace = planDeComandos(TC, { features: {}, hostAbi: 12, offline: false }).find((p) => p.id === "enlace")!.cmd;
    expect(enlace).toContain("-no_adhoc_codesign"); // por eso el binario recién enlazado no lleva firma
  });
  test("compilar ya no busca marcas en salidas.otool y cada lectura usa su comprobación", () => {
    const f = readFileSync(r("nativo/herramientas/ipad2-ios9.ts"), "utf8");
    expect(f).not.toContain("salidas.otool");
    expect(f).not.toMatch(/\.includes\(marca\)/);
    expect(f).toMatch(/comprobarOtoolL\(salidas\[p\.id\]!, \{ \.\.\.xOtool, firmado: false \}\)/);
    expect(f).toMatch(/comprobarOtoolL\(salidas\[p\.id\]!, \{ \.\.\.xOtool, firmado: true \}\)/);
    expect(f).toContain("compararAntesYDespuesDeFirmar(sinFirmar!, firmado)");
  });
});

describe("firma: bytes antes y después de codesign (Mach-O SINTÉTICOS)", () => {
  const xs = expectativas(decisiones(TC), false);
  const xf = expectativas(decisiones(TC), true);
  const antes = machoSintetico({ firma: false, cuerpoFijo: 1024 });
  const despues = machoSintetico({ firma: true, cuerpoFijo: 1024 });
  const otoolDe = (b: Uint8Array) => {
    // Texto con el formato de otool -l generado desde los bytes (SINTÉTICO), para el contraste otool/bytes.
    const m = leerMachO(b);
    return ["/x:", ...m.comandos.map((c, i) => `Load command ${i}\n      cmd ${NOMBRE_LC.get(c)}\n  cmdsize 0` + (c === 0x1d ? `\n  dataoff ${m.firmaDatos!.dataoff}\n datasize ${m.firmaDatos!.datasize}` : ""))].join("\n");
  };
  test("sin firmar: pasa como no firmado y falla como firmado; firmado: al revés", () => {
    expect(comprobarEjecutable(antes, xs)).toEqual([]);
    expect(comprobarEjecutable(antes, xf).join("\n")).toMatch(/falta LC_CODE_SIGNATURE/);
    expect(comprobarEjecutable(despues, xf)).toEqual([]);
    expect(comprobarEjecutable(despues, xs).join("\n")).toMatch(/no se pidió firma/);
  });
  test("un LC_CODE_SIGNATURE que no apunta a un SuperBlob 0xfade0cc0 dentro del archivo no cuenta como firma", () => {
    expect(comprobarEjecutable(machoSintetico({ blobFirma: "basura" }), xf).join("\n")).toMatch(/SuperBlob/);
    expect(comprobarEjecutable(machoSintetico({ blobFirma: "fuera" }), xf).join("\n")).toMatch(/SuperBlob/);
  });
  test("la firma solo añade LC_CODE_SIGNATURE: se acepta; cualquier otro cambio se rechaza", () => {
    expect(compararAntesYDespuesDeFirmar(antes, despues)).toEqual([]);
    const tocado = despues.slice();
    tocado[900] = 0x41; // un byte de __TEXT después de los load commands
    expect(compararAntesYDespuesDeFirmar(antes, tocado).join("\n")).toMatch(/cambió bytes de __TEXT/);
    expect(compararAntesYDespuesDeFirmar(antes, machoSintetico({ firma: true, cuerpoFijo: 1024, pie: false })).join("\n")).toMatch(/flags/);
    expect(compararAntesYDespuesDeFirmar(antes, machoSintetico({ firma: true, cuerpoFijo: 1024, dylibs: [...DYLIBS_HOST, DYLIB_LIBGCC] })).join("\n")).toMatch(/load commands/);
    expect(compararAntesYDespuesDeFirmar(despues, despues).join("\n")).toMatch(/ya estaba firmado/);
    expect(compararAntesYDespuesDeFirmar(antes, antes).join("\n")).toMatch(/no añadió/);
  });
  test("contraste otool/bytes: detecta un otool tomado antes de firmar o de otro archivo", () => {
    expect(contrastarOtoolConBytes(otoolDe(antes), antes)).toEqual([]);
    expect(contrastarOtoolConBytes(otoolDe(despues), despues)).toEqual([]);
    expect(contrastarOtoolConBytes(otoolDe(antes), despues).join("\n")).toMatch(/antes de firmar/);
    expect(contrastarOtoolConBytes(otoolDe(despues).replace(/dataoff \d+/, "dataoff 4"), despues).join("\n")).toMatch(/dataoff/);
  });
});

// ---------------------------------------------------------------------------------------------------
// Corrección N4c (2026-11-08): el .app no estaba firmado como bundle. Evidencia REAL en «Evidencia firma
// recursos N4c/» (codesign -dv y --verify del .app de N4c). Los ejecutables y firmas de estas pruebas son
// SINTÉTICOS (tests/ayudas/firma-sintetica.ts imita la estructura de codesign); en el Mac firma codesign.
/** Simula `codesign --force --sign - <app>`: CodeResources + refirma del ejecutable con slots 1 y 3. SOLO PRUEBAS. */
function firmarBundleSimulado(app: string) {
  const archivos = leerApp(app);
  const recursos = new Map(recursosSellables([...archivos.keys()], IDENTIDAD.ejecutable).map((n) => [n, archivos.get(n)!] as [string, Uint8Array]));
  const cr = codeResourcesSintetico(recursos);
  mkdirSync(join(app, "_CodeSignature"), { recursive: true });
  writeFileSync(join(app, "_CodeSignature/CodeResources"), cr);
  const exe = archivos.get(IDENTIDAD.ejecutable)!;
  const sinBlob = exe.subarray(0, leerMachO(exe).firmaDatos!.dataoff);
  writeFileSync(join(app, IDENTIDAD.ejecutable), refirmarSintetico(sinBlob, { identificador: IDENTIDAD.id, infoPlist: archivos.get("Info.plist")!, codeResources: cr }));
}

describe("fallo N4c: .app con el ejecutable firmado suelto, sin sello de bundle", () => {
  const EV = (f: string) => readFileSync(r(`Evidencia firma recursos N4c/${f}`), "utf8");
  const dec = decisiones(TC);
  const conApp = (fn: (d: string, app: string) => void) => {
    const d = tmp();
    try {
      writeFileSync(join(d, "exe"), machoFirmadoSintetico({ identificador: "PocketJSiPad2-suelto" }));
      const { app } = prepararApp({ ejecutable: join(d, "exe"), pocket: r("dist/ipad2-ios9-dev/calendario.pocket"), salida: join(d, "p"), identidad: IDENTIDAD, decisiones: dec, buildId: "0123456789abcdef0123456789abcdef", hostAbi: 12 });
      fn(d, app);
    } finally { rmSync(d, { recursive: true, force: true }); }
  };
  test("la evidencia: --strict del .app y del .app extraído fallan; codesign ve Info.plist sin ligar y sin recursos", () => {
    expect(EV("03-codesign-app-strict.txt")).toContain("code has no resources but signature indicates they must be present");
    expect(EV("11-codesign-app-from-ipa-strict.txt")).toContain("EXIT=1");
    const dv = EV("04-codesign-app-dv.txt");
    expect(dv).toContain("Info.plist=not bound");
    expect(dv).toContain("Sealed Resources=none");
    expect(EV("07-ipa-entries.txt")).not.toContain("_CodeSignature");
  });
  test("REPRODUCE N4c con la salida REAL: comprobarCodesignDvBundle rechaza el codesign -dv del .app de N4c", () => {
    const e = comprobarCodesignDvBundle(EV("04-codesign-app-dv.txt"), { identificador: IDENTIDAD.id }).join("\n");
    expect(e).toMatch(/Info\.plist=not bound/);
    expect(e).toMatch(/Sealed Resources=none/);
    expect(e).toMatch(/Identifier=PocketJSiPad2-5555/); // firmado suelto: identificador derivado, no el CFBundleIdentifier
    expect(comprobarCodesignDvBundle(EV("12-codesign-app-from-ipa-dv.txt"), { identificador: IDENTIDAD.id }).length).toBeGreaterThan(0);
  });
  test("con la forma de un bundle bien firmado, codesign -dv pasa (texto SINTÉTICO basado en el real)", () => {
    const bien = EV("04-codesign-app-dv.txt").replace(/Identifier=.*/, `Identifier=${IDENTIDAD.id}`).replace("Info.plist=not bound", "Info.plist entries=21").replace("Sealed Resources=none", "Sealed Resources version=2 rules=10 files=5");
    expect(comprobarCodesignDvBundle(bien, { identificador: IDENTIDAD.id })).toEqual([]);
  });
  test("REPRODUCE N4c sin Mac: el .app recién preparado (ejecutable firmado suelto) NO se empaqueta", () => {
    conApp((d, app) => {
      expect(existsSync(join(app, "_CodeSignature"))).toBe(false);
      const e = comprobarAppFirmada(leerApp(app), IDENTIDAD, dec).join("\n");
      expect(e).toMatch(/falta Payload\/PocketJSiPad2\.app\/_CodeSignature\/CodeResources/);
      expect(e).toMatch(/Info\.plist no está ligado/);
      expect(e).toMatch(/identificador PocketJSiPad2-suelto/);
      expect(() => empaquetarIpa({ app, salida: join(d, "p"), identidad: IDENTIDAD, decisiones: dec })).toThrow(/no está firmado como bundle/);
      expect(existsSync(join(d, "p", `${IDENTIDAD.ejecutable}.ipa`))).toBe(false);
    });
  });
  test("con la firma de bundle: .app y .app extraído del .ipa pasan; el ejecutable sigue siendo ARMv7", () => {
    conApp((d, app) => {
      firmarBundleSimulado(app);
      const a = leerApp(app);
      expect(comprobarAppFirmada(a, IDENTIDAD, dec)).toEqual([]);
      expect(leerMachO(a.get(IDENTIDAD.ejecutable)!)).toMatchObject({ cputype: 12, cpusubtype: 9 });
      const pq = empaquetarIpa({ app, salida: join(d, "p"), identidad: IDENTIDAD, decisiones: dec });
      const zipLeido = leerZip(new Uint8Array(readFileSync(pq.ipa)));
      const raiz = `Payload/${IDENTIDAD.ejecutable}.app/`;
      const extraido = new Map([...zipLeido].filter(([n]) => !n.endsWith("/")).map(([n, x]) => [n.slice(raiz.length), x.datos] as [string, Uint8Array]));
      expect(comprobarAppFirmada(extraido, IDENTIDAD, dec)).toEqual([]);
      expect(zipLeido.get(`${raiz}${IDENTIDAD.ejecutable}`)!.modo).toBe(0o100755);
      expect(pq.ejecutableSha256).toBe(sha(a.get(IDENTIDAD.ejecutable)!));
    });
  });
  const manipulaciones: [string, (app: string) => void, RegExp][] = [
    ["app.pocket cambiado después de firmar", (app) => writeFileSync(join(app, "app.pocket"), "otro guest"), /hash2 \(sha256\) de app\.pocket no coincide/],
    ["Info.plist cambiado después de firmar", (app) => writeFileSync(join(app, "Info.plist"), readFileSync(join(app, "Info.plist"), "utf8").replace("9.0", "10.0")), /Info\.plist del slot 1 no coincide/],
    ["CodeResources cambiado", (app) => writeFileSync(join(app, "_CodeSignature/CodeResources"), readFileSync(join(app, "_CodeSignature/CodeResources"), "utf8").replace("<true/>", "<false/>")), /CodeResources del slot 3 no coincide/],
    ["un byte de código cambiado", (app) => { const b = readFileSync(join(app, IDENTIDAD.ejecutable)); b[3000] ^= 1; writeFileSync(join(app, IDENTIDAD.ejecutable), b); }, /páginas no coinciden/],
    ["un recurso añadido sin sellar", (app) => writeFileSync(join(app, "extra.txt"), "x"), /sobra .*extra\.txt|no sella extra\.txt/],
    ["CodeResources borrado", (app) => rmSync(join(app, "_CodeSignature"), { recursive: true }), /falta _CodeSignature\/CodeResources/],
    ["un segundo Mach-O dentro del bundle", (app) => writeFileSync(join(app, "app.pocket"), machoSintetico()), /otro Mach-O/],
  ];
  for (const [nombre, tocar, patron] of manipulaciones) {
    test(`rechaza tras firmar: ${nombre}`, () => {
      conApp((d, app) => {
        firmarBundleSimulado(app);
        tocar(app);
        expect(comprobarAppFirmada(leerApp(app), IDENTIDAD, dec).join("\n")).toMatch(patron);
        expect(() => empaquetarIpa({ app, salida: join(d, "p"), identidad: IDENTIDAD, decisiones: dec })).toThrow();
      });
    });
  }
  test("leerZip rechaza zip slip, compresión y CRC alterado", () => {
    const ok = zip([{ nombre: "Payload/a", datos: new Uint8Array([1, 2]), modo: 0o100644 }]);
    expect(leerZip(ok).get("Payload/a")!.datos).toEqual(new Uint8Array([1, 2]));
    expect(() => leerZip(zip([{ nombre: "Payload/../x", datos: new Uint8Array(), modo: 0o100644 }]))).toThrow(/peligroso/);
    expect(() => leerZip(zip([{ nombre: "/abs", datos: new Uint8Array(), modo: 0o100644 }]))).toThrow(/peligroso/);
    const roto = ok.slice(); roto[30 + "Payload/a".length] ^= 1;
    expect(() => leerZip(roto)).toThrow(/CRC/);
  });
  test("el plan firma el BUNDLE después de otool-firmado, sin --deep, y verifica con --strict el .app y el .app extraído", () => {
    const pasos = planDeComandos(TC, { features: {}, hostAbi: 12, offline: false });
    const ids = pasos.map((p) => p.id);
    const i = (n: string) => ids.indexOf(n);
    expect(ids.slice(i("otool-firmado"))).toEqual(["otool-firmado", "prueba-arranque", "firma-bundle", "codesign-verificar-bundle", "codesign-mostrar-bundle", "ipa-extraer", "codesign-verificar-ipa"]);
    const cmd = (n: string) => pasos.find((p) => p.id === n)!.cmd;
    expect(cmd("firma-bundle")).toEqual(["codesign", "--force", "--sign", "-", "--timestamp=none", "$OUT/paquete/PocketJSiPad2.app"]);
    for (const p of pasos) expect(p.cmd).not.toContain("--deep");
    expect(cmd("codesign-verificar-bundle")).toEqual(["codesign", "--verify", "--strict", "--verbose=2", "$OUT/paquete/PocketJSiPad2.app"]);
    expect(cmd("codesign-verificar-ipa")).toEqual(["codesign", "--verify", "--strict", "--verbose=2", "$OUT/ipa-extraida/Payload/PocketJSiPad2.app"]);
    expect(cmd("ipa-extraer")[0]).toBe("ditto");
  });
  test("compilar prepara el .app antes de firmar el bundle y solo arma el .ipa tras comprobarlo", () => {
    const f = readFileSync(r("nativo/herramientas/ipad2-ios9.ts"), "utf8");
    const c = f.slice(f.indexOf("async function compilar"));
    expect(c).not.toMatch(/\bempaquetar\(/);
    expect(c.indexOf('p.id === "firma-bundle"')).toBeLessThan(c.indexOf("prepararApp("));
    const mostrar = c.indexOf('p.id === "codesign-mostrar-bundle"');
    expect(mostrar).toBeGreaterThan(0);
    expect(c.indexOf("comprobarCodesignDvBundle(", mostrar)).toBeLessThan(c.indexOf("empaquetarIpa(", mostrar));
    expect(c.indexOf("comprobarAppFirmada(", mostrar)).toBeLessThan(c.indexOf("empaquetarIpa(", mostrar));
    expect(c).toContain("compararAntesYDespuesDeFirmar(sinFirmar!, archivos.get(IDENTIDAD.ejecutable)!)");
  });
  test("el lector de plist rechaza lo que no entiende", () => {
    expect(leerPlistXml('<plist version="1.0"><dict><key>a</key><data>AAE=</data></dict></plist>')).toEqual({ a: new Uint8Array([0, 1]) });
    expect(() => leerPlistXml("<plist><dict><key>a</key><raro/></dict></plist>")).toThrow(/no admitida/);
    expect(() => leerPlistXml("<plist><dict><key>a</key><true/><key>a</key><true/></dict></plist>")).toThrow(/repetida/);
  });
});

// ---------------------------------------------------------------------------------------------------
// Corrección N4d (2026-11-08): pantalla negra y «PocketJS program allocation or configuration failed» en
// el iPad 2 con iOS 9.3.5. Evidencia REAL en «Evidencia arranque iPad N4d/» (pocketjs.status del iPad) y
// en «Evidencia firma N4b/03-otool-l-completo.txt» (direcciones de las secciones del binario armv7 real).
// Aquí no hay compilador C: la prueba que EJECUTA arranque.h es el paso «prueba-arranque» del Mac.
describe("fallo N4d: getsectdata() sin desplazamiento ASLR en un ejecutable PIE", () => {
  const status = Object.fromEntries(readFileSync(r("Evidencia arranque iPad N4d/pocketjs.status"), "utf8").replace(/\r\n/g, "\n").trim().split("\n").map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
  const OTOOL = leerOtoolL(readFileSync(r("Evidencia firma N4b/03-otool-l-completo.txt"), "utf8"));
  const HOST_N4D = readFileSync(r("nativo/ipad2-ios9/host.c"), "utf8");
  const ARRANQUE = readFileSync(r("nativo/ipad2-ios9/arranque.h"), "utf8");
  const seg = (n: string) => OTOOL.find((c) => c.cmd === "LC_SEGMENT" && c.campos.segname === n)!.campos;
  const sec = (n: string) => {
    const c = OTOOL.find((k) => k.secciones.some((s) => s.sectname === n))!;
    const i = c.secciones.findIndex((s) => s.sectname === n);
    // leerOtoolL solo guarda sectname/segname; addr y size se leen del texto real del bloque.
    const bloque = readFileSync(r("Evidencia firma N4b/03-otool-l-completo.txt"), "utf8").replace(/\r\n/g, "\n").split("Section\n").find((b) => b.includes(`sectname ${n}\n`))!;
    return { indice: i, addr: Number(/addr (0x[0-9a-f]+)/.exec(bloque)![1]), size: Number(/size (0x[0-9a-f]+)/.exec(bloque)![1]) };
  };
  test("la evidencia: estado failed, sin GL, 0 frames y el mensaje genérico del upstream", () => {
    expect(status).toMatchObject({ schema: "2", state: "failed", renderer: "none", guest_frames: "0", drawable_width: "0", error: "PocketJS program allocation or configuration failed" });
    const upstream = readFileSync(r("upstream/pocketjs/programs/native/quickjs/pocket_qjs_program.c"), "utf8").replace(/\r\n/g, "\n");
    expect(upstream).toContain('if (!s->last_error[0]) set_error(s, "PocketJS program allocation or configuration failed");');
  });
  test("el binario real es PIE y lleva el guest en __DATA (direcciones de archivo de otool)", () => {
    const js = sec("__pocket_js"), pak = sec("__pocket_pak");
    expect(js).toMatchObject({ addr: 0x1b4d58, size: 0x30b47 });
    expect(pak).toMatchObject({ addr: 0x1e589f, size: 0x1b73f0 });
    expect(readFileSync(r("Evidencia firma N4b/02-otool-hv.txt"), "utf8")).toMatch(/\bPIE\b/);
    expect(planDeComandos(TC, { features: {}, hostAbi: 12, offline: false }).find((p) => p.id === "enlace")!.cmd).toContain("-pie");
  });
  test("MODELO con la disposición real: con cualquier desplazamiento de 4 KiB a 1 MiB, la dirección sin desplazar cae DENTRO de la imagen (memoria legible, otro contenido)", () => {
    const text = seg("__TEXT"), link = seg("__LINKEDIT");
    const inicio = Number(text.vmaddr), fin = Number(link.vmaddr) + Number(link.vmsize);
    const js = sec("__pocket_js"), pak = sec("__pocket_pak");
    for (let d = 0x1000; d <= 0x100000; d += 0x1000) {
      // La imagen cargada ocupa [inicio + d, fin + d). getsectdata() da js.addr; los datos reales están en js.addr + d.
      for (const s of [js, pak]) {
        expect(s.addr >= inicio + d && s.addr + s.size <= fin + d).toBe(true); // se lee sin fallo de página...
        expect(s.addr).not.toBe(s.addr + d); // ...pero no son los bytes del guest
      }
    }
  });
  test("el app.js.bin real del calendario no tiene NUL interior: lo que Rust rechazaba no era el guest real", async () => {
    const d = tmp();
    let js: Buffer;
    try { await prepararEntradas(leerOpciones(["--out", d])); js = readFileSync(join(d, "native/app.js.bin")); }
    finally { rmSync(d, { recursive: true, force: true }); }
    expect(js.at(-1)).toBe(0);
    expect(js.subarray(0, js.length - 1).includes(0)).toBe(false);
    const enc = readFileSync(r("upstream/pocketjs/engine/package/src/embedded.rs"), "utf8").replace(/\r\n/g, "\n");
    expect(enc).toContain("if code.contains(&0) {\n        return Err(EncodeError::InvalidJavaScript);");
  });
  test("el host ya no usa getsectdata(): localiza las secciones desde _mh_execute_header con arranque.h", () => {
    expect(HOST_N4D).not.toMatch(/getsectdata\s*\("/); // ninguna llamada (el comentario que explica el fallo sí la nombra)
    expect(HOST_N4D).toContain('#include "arranque.h"');
    expect(HOST_N4D).toContain("extern const uint8_t _mh_execute_header[];");
    expect(HOST_N4D).toContain('pocket_buscar_seccion(_mh_execute_header, "__DATA", "__pocket_js", &js_section)');
    expect(HOST_N4D).toContain('pocket_buscar_seccion(_mh_execute_header, "__DATA", "__pocket_pak", &pak_section)');
    expect(ARRANQUE).toContain("out->datos = cabecera + (addr - vmaddr_text);");
    expect(ARRANQUE).not.toMatch(/#include <(string|stdlib|stdio)\.h>/); // sin libc: compila igual en el host armv7
    expect(SIMBOLOS_HOST.enlace["/usr/lib/libSystem.B.dylib"]).not.toContain("_getsectdata");
    // El host del iPod (upstream, -no_pie) sigue usando getsectdata y no se toca.
    expect(readFileSync(r("upstream/pocketjs/programs/ipodtouch4/host.c"), "utf8").replace(/\r\n/g, "\n")).toContain('getsectdata("__DATA", "__pocket_js"');
  });
  test("el plan ejecuta en el Mac la MISMA función sobre el binario real antes de firmar el bundle", () => {
    const pasos = planDeComandos(TC, { features: {}, hostAbi: 12, offline: false });
    const ids = pasos.map((p) => p.id);
    expect(ids.indexOf("prueba-arranque-compilar")).toBe(1); // N4e: al principio, no depende de nada
    expect(ids.indexOf("prueba-arranque")).toBe(ids.indexOf("otool-firmado") + 1);
    expect(ids.indexOf("prueba-arranque")).toBeLessThan(ids.indexOf("firma-bundle"));
    expect(pasos.find((p) => p.id === "prueba-arranque")!.cmd).toEqual(["$OUT/prueba_arranque", "$OUT/native/sign/PocketJSiPad2", "$OUT/native/app.js.bin", "$OUT/native/app.pak"]);
    const c = readFileSync(r("nativo/ipad2-ios9/pruebas/prueba_arranque.c"), "utf8");
    expect(c).toContain('#include "../arranque.h"');
    expect(c).toMatch(/memcmp\(s\.datos, esperado, n_esperado\)/);
    expect(c).toContain("0x100000 + 3 * 4096"); // dos desplazamientos distintos
  });
});

describe("N4d: error detallado en pocketjs.status y visible en pantalla (código; sin dispositivo)", () => {
  const H = readFileSync(r("nativo/ipad2-ios9/host.c"), "utf8");
  test("status schema 3 con etapa, desplazamiento, tamaños y vista de error", () => {
    expect(H).toContain('"schema=3\\nbuild_id=%s');
    expect(H).toContain('"boot_stage=%s\\nimage_slide=0x%lx\\njs_bytes=%lu\\npak_bytes=%lu\\nerror_view=%s\\n"');
    expect(H).toContain("char record[2048];"); // Fase 5 calendarios reales: antes 1536
    expect(H).toContain("#define POCKET_STATUS_CAPACITY 512");
  });
  test("cada etapa del arranque tiene nombre y el fallo de Rust ya no es el texto genérico", () => {
    for (const etapa of ["sections", "preflight", "preflight.js", "preflight.pak", "preflight.abi", "preflight.profile", "qjs.create", "rust.create", "qjs.boot", "gl.setup", "gl.initialize", "running"]) {
      expect(H).toContain(`"${etapa}"`);
    }
    expect(H).toContain('"boot stage %s: %s [js=%lu pak=%lu slide=0x%lx target=%s abi=%u %dx%d@%d]"');
    expect(H).toMatch(/text_equal\(upstream_error, "PocketJS program allocation or configuration failed"\)\) \{\n\s+fail_boot\("rust.create"/);
    // La comprobación previa va antes de crear el programa de Rust.
    expect(H.indexOf("preflight_embedded(java_script, java_script_length, pack, pack_length)")).toBeLessThan(H.indexOf("pocket_qjs_program_boot(g_program,"));
  });
  test("la comprobación previa replica create()/encode de Rust: NUL en el JS, ABI, id, densidad y viewport del perfil", () => {
    const pre = H.slice(H.indexOf("static int preflight_embedded"), H.indexOf("static int boot_embedded_runtime"));
    expect(pre).toContain("pocket_comprobar_js(java_script, java_script_length, &nul) < 0");
    expect(pre).toContain("pocket_profile.host_abi != (uint32_t)POCKET_BINDING_GENERATION");
    expect(pre).toContain("facts->display->raster_density != (uint32_t)POCKET_RASTER_DENSITY");
    expect(pre).toContain("facts->display->logical[0] != (uint32_t)POCKET_LOGICAL_WIDTH");
    expect(H).toContain('#if defined(POCKETJS_HOST_ABI) && POCKETJS_HOST_ABI != POCKET_BINDING_GENERATION');
    const rust = readFileSync(r("upstream/pocketjs/programs/native/runtime/src/program.rs"), "utf8").replace(/\r\n/g, "\n");
    expect(rust).toContain("if profile.id != target || profile.density != density {"); // lo que replica
  });
  test("fail_runtime muestra una vista de error con CALayer encima de la CAEAGLLayer (antes: pantalla negra)", () => {
    const fr = H.slice(H.indexOf("static void fail_runtime(const char *message) {"), H.indexOf("static void logical_touch_point"));
    expect(fr.indexOf("show_error_view();")).toBeGreaterThan(0);
    expect(fr.indexOf("show_error_view();")).toBeLessThan(fr.indexOf("write_acceptance_record();")); // el status dice error_view=shown
    expect(H).toContain('objc_allocateClassPair(objc_getClass("UIView"), "PocketJSErrorView", 0)');
    expect(H).toContain('send_void_object(g_view, "addSubview:", g_error_view);');
    const ev = H.slice(H.indexOf("static void pocket_error_draw_rect"), H.indexOf("static void show_error_view(void) {"));
    expect(ev).toContain('draw_status(context, send_rect(self, "bounds"));');
    expect(H).toMatch(/register_view_class\(\) == NULL \|\| register_error_view_class\(\) == NULL \|\| register_view_controller_class\(\) == NULL/);
    // La clase de error no define layerClass: su capa es CALayer y drawRect: sí se ve.
    const reg = H.slice(H.indexOf("static Class register_error_view_class"), H.indexOf("static Class register_view_controller_class"));
    expect(reg).not.toContain("layerClass");
  });
});

// ---------------------------------------------------------------------------------------------------
// Corrección N4e (2026-11-08): `host.c:1302: use of undeclared identifier 'g_package_error'` al compilar
// runtime.c para armv7 con -Werror. Evidencia REAL en «Evidencia fallo N4e/». Aquí no hay compilador C:
// alcance_c.ts es un análisis (no una compilación) y la compilación con -Werror es «runtime-sintaxis»,
// el primer paso del plan en el Mac.
describe("fallo N4e: identificador declarado bajo #ifdef y usado fuera", () => {
  const H = readFileSync(r("nativo/ipad2-ios9/host.c"), "utf8");
  // El host.c de N4e: el actual con la línea 1302 tal como la muestra la evidencia. DERIVADO del archivo real.
  const LINEA_N4E = "  if (g_error_view != NULL || g_view == NULL || g_package_error[0] != '\\0') return; /* un paquete rechazado ya usa CALayer */";
  const H_N4E = H.replace(/  if \(g_error_view != NULL \|\| g_view == NULL\) return;\n#ifdef POCKET_PACKAGE_RUNTIME\n[^\n]*\n  if \(g_package_error\[0\] != '\\0'\) return;\n#endif/, LINEA_N4E);
  test("la evidencia: clang -Werror para armv7-apple-ios9.0 se detuvo en host.c:1302 por g_package_error", () => {
    const err = readFileSync(r("Evidencia fallo N4e/N4e-compilar.err"), "utf8");
    expect(err).toContain("host.c:1302:49: error: use of undeclared identifier 'g_package_error'");
    expect(err).toContain("1 error generated.");
    expect(err).toMatch(/-target armv7-apple-ios9\.0 .*-Wall -Wextra -Werror/);
    expect(readFileSync(r("Evidencia fallo N4e/host.c-1302-context.txt"), "utf8")).toContain(LINEA_N4E.trim());
  });
  test("REPRODUCE N4e sin compilador: alcance_c señala g_package_error en la línea de show_error_view", () => {
    expect(H_N4E).not.toBe(H);
    const h = comprobarAlcance(H_N4E);
    expect(h.map((x) => x.nombre)).toEqual(["g_package_error"]);
    expect(h[0]!.condicionesDeclaracion).toEqual(["POCKET_PACKAGE_RUNTIME"]);
    expect(h[0]!.condicionesUso).toEqual([]);
    expect(H_N4E.split("\n")[h[0]!.linea - 1]).toBe(LINEA_N4E);
  });
  test("con la corrección: host.c, runtime.c y arranque.h sin usos fuera de alcance; el host original del iPod tampoco (sin falsos positivos)", () => {
    for (const f of ["host.c", "runtime.c", "arranque.h"]) expect(comprobarAlcance(readFileSync(r(`nativo/ipad2-ios9/${f}`), "utf8"))).toEqual([]);
    expect(comprobarAlcance(git("-C", UP, "show", `${BASE_UPSTREAM}:programs/ipodtouch4/host.c`).toString())).toEqual([]);
    const usos = lineasConCondicion(H).filter((l) => /\bg_package_error\b/.test(l.texto));
    expect(usos.length).toBeGreaterThan(5);
    expect(usos.every((l) => l.pila.includes("POCKET_PACKAGE_RUNTIME"))).toBe(true);
  });
  test("el análisis entiende #else, #ifndef y #if defined, e ignora comentarios y cadenas", () => {
    const c = [
      "#ifdef A", "static int x = 1;", "#else", "static int x = 2;", "#endif",
      "#ifndef B", "static int y;", "#endif",
      "#if defined(C)", "static void solo_c(void) {}", "#endif",
      "int usa(void) { /* y solo_c */ const char *t = \"y\"; return x; }",
      "#ifndef B", "int usa_y(void) { return y; }", "#endif",
      "int mal(void) { return y; }",
      "#ifdef C", "void ok(void) { solo_c(); }", "#endif",
      "void mal2(void) { solo_c(); }",
    ].join("\n");
    expect(comprobarAlcance(c).map((h) => `${h.nombre}@${h.linea}`)).toEqual(["y@16", "solo_c@20"]);
    expect(() => lineasConCondicion("#ifdef A\nint a;\n")).toThrow(/sin cerrar/);
  });
  test("primer paso del plan: el comando exacto de «runtime» con -fsyntax-only (mismos flags ARMv7/iOS 9, -Werror)", () => {
    const pasos = planDeComandos(TC, { features: { "text.glyphs.baked": true }, hostAbi: 12, offline: false });
    const rt = pasos.find((p) => p.id === "runtime")!.cmd;
    const sx = pasos[0]!;
    expect(sx.id).toBe("runtime-sintaxis");
    const i = rt.indexOf("-c");
    expect(sx.cmd).toEqual([...rt.slice(0, i), "-fsyntax-only", "$FORK/runtime.c"]);
    for (const f of ["-target", "armv7-apple-ios9.0", "-Wall", "-Wextra", "-Werror", "-include", '-DPOCKETJS_TARGET_ID="ipad2-ios9-dev"']) expect(sx.cmd).toContain(f);
    expect(sx.cmd).not.toContain("-o");
    expect(pasos.findIndex((p) => p.id === "quickjs-quickjs")).toBeGreaterThan(0);
  });
  test("validar.sh ejecuta el análisis de alcance sobre el C del fork", () => {
    const v = readFileSync(r("tools/validar.sh"), "utf8");
    expect(v).toContain("nativo/herramientas/alcance_c.ts nativo/ipad2-ios9/host.c nativo/ipad2-ios9/runtime.c nativo/ipad2-ios9/arranque.h");
  });
});
