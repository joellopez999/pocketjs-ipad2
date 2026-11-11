// Ayuda compartida de las pruebas de toques (Fase 4i): compila la app UNA vez por archivo de prueba en
// un directorio temporal y devuelve una función que ejecuta tests/ayudas/arnes-toques.ts sobre el bundle.
import { beforeAll, afterAll } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const RAIZ = resolve(import.meta.dir, "../..");
const UP = resolve(RAIZ, "upstream/pocketjs");
const r = (p: string) => resolve(RAIZ, p);

/** Compila la app en un directorio temporal y ejecuta el arnés de toques sobre el bundle. */
export function prepararArnes() {
  const estado = { dir: "", js: "", pak: "" };
  beforeAll(() => {
    estado.dir = mkdtempSync(join(tmpdir(), "calendario-toques-"));
    const p = Bun.spawnSync([process.execPath, join(UP, "tools/pocket.ts"), "compile", "--manifest", "app/calendario/pocket.app.json", "--project-root", ".",
      "--target", "perfiles/ipad2-ios9-dev/pocket.host.json", "--outdir", join(estado.dir, "build"), "--output", join(estado.dir, "calendario.pocket")], { cwd: RAIZ, env: { ...process.env } });
    if (p.exitCode !== 0) throw new Error("pocket compile falló:\n" + p.stdout.toString() + p.stderr.toString());
    estado.js = join(estado.dir, "build", "calendario-ipad2-main.js");
    estado.pak = join(estado.dir, "build", "calendario-ipad2-main.pak");
  }, 120000);
  afterAll(() => { if (estado.dir) rmSync(estado.dir, { recursive: true, force: true }); });
  /** `http` (Fase 5): host de red simulado; ver tests/ayudas/arnes-toques.ts. */
  /** Fase 5 «calendarios reales»: `cacheDisco` = ruta del texto inicial de la caché en disco simulada (o null: vacía). */
  return (ms: number, toques: string[], http?: { respuesta: string | null; status: number; retraso: number; backend: unknown; cacheDisco?: string | null }) => {
    const args = [process.execPath, "--no-env-file", "--no-install", r("tests/ayudas/arnes-toques.ts"), estado.js, estado.pak, String(ms), toques.join(",")];
    if (http) args.push(JSON.stringify(http));
    const p = Bun.spawnSync(args, { cwd: RAIZ });
    if (p.exitCode !== 0) throw new Error(p.stderr.toString());
    return JSON.parse(p.stdout.toString()) as {
      inicial: { titulo: string; relativa: string };
      textosIniciales: string[];
      pasos: { toque: string; titulo: string; relativa: string; acciones: [string, number][]; textos: string[]; nodos: number }[];
      ops: string[];
      nodos: number;
      http: { url: string; cabeceras: string }[];
      cacheEscrito: string | null;
    };
  };
}

