// Pruebas del CONTRATO del perfil ipad2-ios9-dev. No prueban el runtime nativo: no hay host
// compilado ni dispositivo. Usan la admisión de paquetes del propio upstream (fddc5f3), sin modificarlo.
import { test, expect, describe } from "bun:test";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { readPocketProfile, hashPocketProfile } from "../upstream/pocketjs/framework/src/profile.ts";
import { admissionHost, selectVariant } from "../upstream/pocketjs/contracts/spec/admission.ts";
import { decodePocketPackage, POCKET_SECTION } from "../upstream/pocketjs/contracts/spec/pocket-package.ts";
import {
  PERFIL_ID, PANTALLA, admitirPlan, drawableEsperado, transformacionVista, infoPlist, archivosIpa,
  comprobarIpa, INSTALACION, rutaApp,
} from "../perfiles/ipad2-ios9-dev/contrato.ts";
import { validarManifiesto, hashAceptable, generarTbd, simbolosFaltantes, SIMBOLOS_HOST, SYSROOT_REQUERIDO } from "../perfiles/ipad2-ios9-dev/manifiesto.ts";

const RAIZ = resolve(import.meta.dir, "..");
const r = (p: string) => resolve(RAIZ, p);
const perfil = readPocketProfile(r("perfiles/ipad2-ios9-dev/pocket.host.json"));
const perfilIpod = readPocketProfile(r("upstream/pocketjs/hosts/ipodtouch4-dev/pocket.host.json"), { builtin: true });
const hostIpad = admissionHost(perfil, hashPocketProfile(perfil));
const hostIpod = admissionHost(perfilIpod, hashPocketProfile(perfilIpod));
const POCKET_IPAD = r("dist/ipad2-ios9-dev/calendario.pocket");
const POCKET_WEB = r("dist/web-app/calendario.pocket");
const identidad = { id: "dev.local.calendario-ipad2", titulo: "Calendario (ficticio)", version: "0.1.0", ejecutable: "PocketJSiPad2" };

function planDe(pocketPath: string): any {
  const pkg = decodePocketPackage(new Uint8Array(readFileSync(pocketPath)));
  const sec = pkg.variants[0]!.sections.find((s) => s.kind === POCKET_SECTION.plan)!;
  return JSON.parse(new TextDecoder().decode(sec.bytes));
}

describe("contrato pocket-host/2 de ipad2-ios9-dev (validador del upstream)", () => {
  test("el documento pasa el esquema del upstream", () => {
    expect(perfil.id).toBe(PERFIL_ID);
    expect(perfil.display.logicalViewports).toEqual([[1024, 768]]);
    expect(perfil.display.rasterDensity).toBe(1);
    expect(perfil.panel.primary).toEqual([768, 1024]);
    expect(perfil.platform).toBe("ios");
  });
  test("no reutiliza el id ni el hash del perfil iPod", () => {
    expect(hostIpad.profileHash).not.toBe(hostIpod.profileHash);
    expect(perfil.id).not.toBe(perfilIpod.id);
  });
});

describe("admisión del .pocket compilado (requiere tools/validar.sh antes)", () => {
  const hay = existsSync(POCKET_IPAD) && existsSync(POCKET_WEB);
  test.if(hay)("el paquete ipad2-ios9-dev lo admite este perfil", () => {
    const sel = selectVariant(decodePocketPackage(new Uint8Array(readFileSync(POCKET_IPAD))), hostIpad);
    expect(sel.ok).toBe(true);
  });
  test.if(hay)("el host iPod rechaza el paquete del iPad", () => {
    const sel = selectVariant(decodePocketPackage(new Uint8Array(readFileSync(POCKET_IPAD))), hostIpod);
    expect(sel.ok).toBe(false);
  });
  // Hallazgo (2026-11-08): la admisión del upstream se basa en hechos (viewport, densidad,
  // capacidades, ABI), no en el id del target. Un paquete web-app de 1024x768 @1 con
  // text.glyphs.baked PASA selectVariant en este perfil. Si el host nativo exige el target
  // exacto, lo tiene que hacer aparte: eso hace admitirPlan, que se prueba abajo.
  test.if(hay)("selectVariant del upstream admite también el paquete web-app (admisión por hechos)", () => {
    const sel = selectVariant(decodePocketPackage(new Uint8Array(readFileSync(POCKET_WEB))), hostIpad);
    expect(sel.ok).toBe(true);
    expect(planDe(POCKET_WEB).target.id).toBe("web-app");
  });
  test.if(hay)("admitirPlan (regla que tendrá el host nativo) con planes reales", () => {
    expect(admitirPlan(planDe(POCKET_IPAD))).toEqual({ ok: true });
    const web = admitirPlan(planDe(POCKET_WEB));
    expect(web.ok).toBe(false);
  });
});

describe("admisión: casos sintéticos", () => {
  const base = { target: { id: PERFIL_ID }, viewport: { logical: [1024, 768], rasterDensity: 1, presentation: "native" } };
  test("acepta 1024x768 @1 native", () => expect(admitirPlan(base).ok).toBe(true));
  test("rechaza 480x320 @2 (perfil iPod)", () => {
    const x = admitirPlan({ ...base, viewport: { logical: [480, 320], rasterDensity: 2, presentation: "native" } });
    expect(x).toEqual({ ok: false, motivo: "el plan pide 480x320 @2; este panel es 1024x768 @1" });
  });
  test("rechaza vertical 768x1024", () => expect(admitirPlan({ ...base, viewport: { ...base.viewport, logical: [768, 1024] } }).ok).toBe(false));
  test("rechaza densidad 2 en 1024x768", () => expect(admitirPlan({ ...base, viewport: { ...base.viewport, rasterDensity: 2 } }).ok).toBe(false));
  test("rechaza companions", () => expect(admitirPlan({ ...base, companions: [{}] }).ok).toBe(false));
  test("rechaza otro target", () => expect(admitirPlan({ ...base, target: { id: "ipodtouch4-dev" } }).ok).toBe(false));
});

describe("pantalla y orientación", () => {
  test("drawable GL 1024x768 a densidad 1", () => expect(drawableEsperado()).toEqual({ ancho: 1024, alto: 768 }));
  test("ventana vertical 768x1024 con vista girada 90°", () => {
    const t = transformacionVista();
    expect(t.ventana).toEqual([PANTALLA.panel[0], PANTALLA.panel[1]]);
    expect(t.vista).toEqual([PANTALLA.logico[0], PANTALLA.logico[1]]);
    expect(t.afin).toEqual([0, 1, -1, 0, 0, 0]);
  });
});

describe("Info.plist iOS 9 / iPad", () => {
  const p = infoPlist(identidad);
  test("UIDeviceFamily solo 2 (iPad)", () => {
    expect(p).toContain("<key>UIDeviceFamily</key>\n  <array>\n    <integer>2</integer>\n  </array>");
    expect(p).not.toContain("<integer>1</integer>");
  });
  test("MinimumOSVersion 9.0 (igual que LC_VERSION_MIN del manifiesto) y orientación vertical en ambas claves", () => {
    expect(p).toContain("<key>MinimumOSVersion</key>\n  <string>9.0</string>");
    expect(p).toContain("<key>UISupportedInterfaceOrientations~ipad</key>");
    expect(p.match(/UIInterfaceOrientationPortrait/g)?.length).toBe(2);
    expect(p).not.toContain("Landscape");
  });
  test("barra de estado sin controlador de vista, pantalla completa", () => {
    expect(p).toContain("<key>UIViewControllerBasedStatusBarAppearance</key>\n  <false/>");
    expect(p).toContain("<key>UIRequiresFullScreen</key>\n  <true/>");
  });
  test("iconos y arranque de iPad, sin artefactos del iPod", () => {
    expect(p).toContain("Icon-76.png");
    expect(p).toContain("{768, 1024}");
    expect(p).not.toContain("Default@2x");
    expect(p).not.toContain("PocketClassic");
  });
  test("determinista y con escape XML", () => {
    expect(infoPlist(identidad)).toBe(p);
    expect(infoPlist({ ...identidad, titulo: "Año & <ñ>" })).toContain("Año &amp; &lt;ñ&gt;");
  });
  test("rechaza id o ejecutable inválidos", () => {
    expect(() => infoPlist({ ...identidad, id: "con espacio" })).toThrow();
    expect(() => infoPlist({ ...identidad, ejecutable: "a/b" })).toThrow();
  });
});

describe("IPA e instalación", () => {
  test("lista exacta de archivos", () => {
    expect(archivosIpa(identidad)).toEqual([
      "Payload/PocketJSiPad2.app/Default-Portrait~ipad.png",
      "Payload/PocketJSiPad2.app/Icon-72.png",
      "Payload/PocketJSiPad2.app/Icon-76.png",
      "Payload/PocketJSiPad2.app/Info.plist",
      "Payload/PocketJSiPad2.app/PkgInfo",
      "Payload/PocketJSiPad2.app/PocketJSiPad2",
      "Payload/PocketJSiPad2.app/_CodeSignature/CodeResources",
      "Payload/PocketJSiPad2.app/app.pocket",
      "Payload/PocketJSiPad2.app/build-receipt.json",
    ]);
  });
  test("rechaza el instalador iOS 6 y las imágenes del iPod", () => {
    const app = rutaApp(identidad);
    const errores = comprobarIpa([...archivosIpa(identidad), `${app}/installer`, `${app}/Default@2x.png`], identidad);
    expect(errores.some((e) => e.includes("installer"))).toBe(true);
    expect(errores.some((e) => e.includes("Default@2x.png"))).toBe(true);
    expect(comprobarIpa(archivosIpa(identidad), identidad)).toEqual([]);
  });
  test("la instalación no se declara soportada", () => {
    expect(INSTALACION.soportada).toBe(false);
  });
});

describe("manifiesto de toolchain: sin placeholders ni hashes iOS 6", () => {
  const ios6 = JSON.parse(readFileSync(r("upstream/pocketjs/tools/build/toolchains/ios6/manifest.json"), "utf8"));
  const requisitos = JSON.parse(readFileSync(r("perfiles/ipad2-ios9-dev/toolchain-requisitos.json"), "utf8"));
  test("el archivo de requisitos NO es un manifiesto válido", () => {
    const e = validarManifiesto(requisitos, ios6);
    expect(e.length).toBeGreaterThan(10);
    for (const f of SYSROOT_REQUERIDO) expect(e.some((x) => x.includes(f))).toBe(true);
  });
  test("hashes triviales, vacíos o mal formados se rechazan", () => {
    expect(hashAceptable("0".repeat(64))).not.toBeNull();
    expect(hashAceptable("0123456789abcdef".repeat(4))).not.toBeNull();
    expect(hashAceptable("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855")).not.toBeNull();
    expect(hashAceptable("ABC")).not.toBeNull();
    expect(hashAceptable(null)).not.toBeNull();
  });
  test("copiar los hashes iOS 6 como si fueran de iOS 9 se rechaza", () => {
    const copia = structuredClone(requisitos);
    copia.compiler.sysrootFiles = { ...ios6.compiler.sysrootFiles };
    const e = validarManifiesto(copia, ios6);
    expect(e.filter((x) => x.includes("perfil iOS 6.1.6")).length).toBe(7);
  });
  test("FIXTURE SINTÉTICO (no es un manifiesto real): la lógica acepta un manifiesto completo y revisado", async () => {
    const h = async (s: string) => Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("fixture-sintetico:" + s))).toString("hex");
    const m = structuredClone(requisitos);
    m.origen.tipo = "cache-propio-ipad";
    m.origen["cache-propio-ipad"].copiaAportadaPor = "fixture";
    m.firmware = { productType: "iPad2,1", productVersion: "9.3.5", buildVersion: "13G36", systemVersionPlistSha256: await h("plist"), sharedCacheLinkIdentitySha256: await h("cache") };
    for (const f of SYSROOT_REQUERIDO) m.compiler.sysrootFiles[f] = await h(f);
    m.compiler.minimumVersion = "6.0";
    m.compiler.csu.necesario = true;
    m.revision = { generadoPor: "a", revisadoPor: "b", fecha: "2026-11-08" };
    expect(validarManifiesto(m, ios6)).toEqual([]);
    m.revision.revisadoPor = "a";
    expect(validarManifiesto(m, ios6)).toContain("revision: quien revisa no puede ser quien generó");
  });
  test("el extractor candidato no es el de iOS 6", () => {
    expect(requisitos.extractor.revision).not.toBe(ios6.dyld.revision);
    expect(requisitos.extractor.tag).toMatch(/^dyld-360\./);
  });
});

describe("stubs TAPI deterministas", () => {
  test("mismo formato que writeTextStub del upstream y orden estable", () => {
    const a = generarTbd("/usr/lib/libobjc.A.dylib", ["_objc_msgSend", "_class_addMethod", "_objc_msgSend"]);
    const b = generarTbd("/usr/lib/libobjc.A.dylib", ["_class_addMethod", "_objc_msgSend"]);
    expect(a).toBe(b);
    expect(a).toBe(
      '--- !tapi-tbd\ntbd-version: 4\ntargets: [ armv7-ios ]\ninstall-name: "/usr/lib/libobjc.A.dylib"\nexports:\n' +
        '  - targets: [ armv7-ios ]\n    symbols: [ "_class_addMethod", "_objc_msgSend" ]\n...\n',
    );
  });
  test("detecta símbolos del host ausentes en un stub", () => {
    const objc = SIMBOLOS_HOST.enlace["/usr/lib/libobjc.A.dylib"];
    const tbd = generarTbd("/usr/lib/libobjc.A.dylib", objc.filter((s) => s !== "_objc_msgSend_stret"));
    expect(simbolosFaltantes(tbd, objc)).toEqual(["_objc_msgSend_stret"]);
  });
});
