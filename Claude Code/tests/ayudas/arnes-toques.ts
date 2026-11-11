// Arnés de toques: ejecuta el bundle COMPILADO de la app (el mismo app.js que el host del iPad
// mete en QuickJS) en Bun con un namespace `ui` simulado, y le entrega toques por la misma vía
// que el host nativo: globalThis.frame(botones, analógico, toques empaquetados, hit facts).
//
// Qué es real: el bundle (framework PocketJS + Solid + app), el empaquetado de toques
// (__packTouchWide de upstream framework/src/touch.ts, el formato para viewports de hasta 1024),
// el reconocedor de toques del framework (touch-activation.ts → pressNode → onPress) y la llamada
// a ui.__reportAppAction. Qué NO es real: el layout/raster (núcleo Rust) — el «hit fact» que el
// host calcula con hitTestBounds aquí lo da el arnés con el id del nodo de texto del botón, igual
// que el iPad informó last_touch_hit=147. No se prueba aquí el mapeo coordenadas → nodo.
//
//   bun --no-env-file arnes-toques.ts <app.js> <app.pak> <ms fijo> <etiqueta>[,<etiqueta>...] [<http JSON>]
// Imprime JSON: { inicial, textosIniciales, pasos: [{ toque, titulo, relativa, acciones, textos, nodos }], ops,
// nodos, http }.
// Fase 5: el 5.º argumento opcional instala un host de red SIMULADO (la API propuesta en el encargo HOST,
// src/data/fuente.js): { respuesta: ruta de un JSON del contrato | null, status, retraso (polls pendientes),
// backend: { url, token } }. Sin red real: get() solo anota la petición; poll() devuelve el archivo. Cada etiqueta se toca en su PRIMER nodo de texto montado en orden de documento; con el prefijo
// «^» (p. ej. "^20"), en el ÚLTIMO (Fase 4i: los paneles flotantes van al final del árbol).
// Fase 4k: «~etiqueta:dy» ARRASTRA en vertical: el dedo baja sobre ese nodo (hit fact = su id, como en el
// iPad), se mueve dy px en 12 fotogramas (dy < 0 = hacia arriba, el contenido sube y se ve lo de abajo) y se
// suelta; luego corren 240 fotogramas (4 s a 60 Hz) para que la inercia y el tope elástico asienten. Lo
// reconocen createGesture (gesture-core.ts) y createScroller (kinetics-core.ts) REALES del bundle.
// Fase 4l: «↔etiqueta:dx[:dy]» arrastra en HORIZONTAL (deslizamiento del mes fijo).
// Fase 5 «calendarios reales»: con `cacheDisco` en el JSON de http (texto o null) se instala también la caché en
// disco SIMULADA del host (globalThis.cacheCalendario); lo que la app escriba sale en `cacheEscrito`.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const [jsRuta, pakRuta, msTexto, guion, httpTexto] = Bun.argv.slice(2);
if (!jsRuta || !pakRuta || !msTexto || guion === undefined) throw new Error("uso: arnes-toques.ts <app.js> <app.pak> <ms> <etiquetas>");
const UP = resolve(import.meta.dir, "../../upstream/pocketjs");
const { __packTouchWide } = (await import(resolve(UP, "framework/src/touch.ts"))) as { __packTouchWide: (id: number, x: number, y: number) => number };

const g = globalThis as Record<string, unknown>;
let siguiente = 2;
const texto = new Map<number, string>();
const hijos = new Map<number, number[]>(); // árbol montado: padre → hijos en orden
const padre = new Map<number, number>(); // hijo → padre actual
const acciones: [string, number][] = [];
const usadas = new Set<string>();
const ops: Record<string, unknown> = {
  // Identidad que el host ipad2-ios9 publica (perfiles/ipad2-ios9-dev, POCKET_BINDING_GENERATION 12).
  __host: "ipad2-ios9-dev", __hostAbi: 12, __tickHz: 60, __viewport: { w: 1024, h: 768 },
  createNode: () => siguiente++,
  destroyNode: (id: number) => { texto.delete(id); hijos.delete(id); padre.delete(id); },
  insertBefore: (p: number, c: number, ancla: number) => {
    // insertBefore de un nodo ya montado lo MUEVE (reordenación de <For>): quitarlo antes de su sitio.
    const viejo = padre.get(c);
    if (viejo !== undefined) hijos.set(viejo, (hijos.get(viejo) ?? []).filter((x) => x !== c));
    padre.set(c, p);
    const l = hijos.get(p) ?? []; const i = ancla ? l.indexOf(ancla) : -1;
    if (i < 0) l.push(c); else l.splice(i, 0, c);
    hijos.set(p, l);
  },
  removeChild: (p: number, c: number) => { hijos.set(p, (hijos.get(p) ?? []).filter((x) => x !== c)); padre.delete(c); },
  setStyle: () => {}, setProp: () => {},
  setText: (id: number, s: string) => { texto.set(id, s); },
  replaceText: (id: number, s: string) => { texto.set(id, s); },
  uploadTexture: () => 900, setImage: () => {}, setSprite: () => {}, animate: () => 1, cancelAnim: () => {},
  setFocus: () => {}, setActive: () => {}, measureText: (s: string) => s.length * 8,
  loadStyles: () => {}, loadFontAtlas: () => {},
  __reportAppAction: (n: string, v: number) => { acciones.push([n, v]); },
};
g.ui = new Proxy(ops, { get(t, k) { if (typeof k === "string") usadas.add(k); return t[k as string]; } });
const pak = readFileSync(pakRuta);
g.__pak = pak.buffer.slice(pak.byteOffset, pak.byteOffset + pak.byteLength);
g.__CALENDARIO_MS_FIJO = Number(msTexto);
const peticiones: { url: string; cabeceras: string }[] = [];
let cacheEscrito: string | null = null;
if (httpTexto) {
  const cfg = JSON.parse(httpTexto) as { respuesta: string | null; status: number; retraso: number; backend: unknown; cacheDisco?: string | null };
  if ("cacheDisco" in cfg) {
    const inicial = cfg.cacheDisco ? readFileSync(cfg.cacheDisco, "utf8") : null;
    g.cacheCalendario = { leer: () => inicial, escribir: (t: string) => { cacheEscrito = t; return true; } };
  }
  const cuerpo = cfg.respuesta ? readFileSync(cfg.respuesta, "utf8") : "";
  const pendientes = new Map<number, number>();
  g.__CALENDARIO_BACKEND = cfg.backend;
  g.http = {
    get: (url: string, cabeceras: string) => { peticiones.push({ url, cabeceras }); pendientes.set(peticiones.length, cfg.retraso); return peticiones.length; },
    poll: (h: number) => {
      const n = pendientes.get(h);
      if (n === undefined) return { status: 0, body: "" };
      if (n > 0) { pendientes.set(h, n - 1); return null; }
      pendientes.delete(h);
      return { status: cfg.status, body: cuerpo };
    },
  };
}
(0, eval)(readFileSync(jsRuta, "utf8"));

type Frame = (b: number, a?: number, t?: readonly number[], h?: readonly number[]) => void;
const frame = (t?: number[], h?: number[]) => (g.frame as Frame)(0, undefined, t, h);
for (let i = 0; i < 3; i++) frame();

/** Nodos de texto MONTADOS bajo la raíz (ROOT_ID 1), en orden de documento. */
function montados(): [number, string][] {
  const out: [number, string][] = [];
  const visitar = (id: number) => { const t = texto.get(id); if (t !== undefined) out.push([id, t]); for (const h of hijos.get(id) ?? []) visitar(h); };
  visitar(1);
  return out;
}
const textos = () => montados().map(([, v]) => v);
/** Todos los nodos montados bajo la raíz (vistas y textos): coste de dibujo por fotograma en GLES1. */
function nodosMontados(): number {
  let n = 0;
  const visitar = (id: number) => { n++; for (const h of hijos.get(id) ?? []) visitar(h); };
  visitar(1);
  return n - 1;
}
/**
 * Cabecera (Fase 4h/4i): los tres primeros textos montados en orden de documento son mes/año, rango y
 * «Semana N · relativa» (app.tsx). `titulo` = "mes/año | rango", `relativa` = la tercera línea.
 */
const estado = () => {
  const t = textos();
  return { titulo: t.length >= 3 ? t[0] + " | " + t[1] : null, relativa: t[2] ?? null };
};
const inicial = estado();
const textosIniciales = textos();
const pasos = [];
for (const etiqueta of guion ? guion.split(",") : []) {
  if (etiqueta.startsWith("↔")) {
    // Fase 4l: «↔etiqueta:dx» o «↔etiqueta:dx:dy» ARRASTRA en horizontal (con dy opcional, para probar que
    // un arrastre dominado por y no cambia el mes). Mismo protocolo que «~»: hit fact = el nodo, 12
    // fotogramas de movimiento, suelta y 240 para asentar. El dedo se queda dentro de 0–1023 × 0–767.
    const m = /^↔(.+?):(-?\d+)(?::(-?\d+))?$/.exec(etiqueta);
    if (!m) throw new Error(`«${etiqueta}»: formato ↔etiqueta:dx[:dy]`);
    const [, buscada, dxT, dyT] = m;
    const dx = Number(dxT), dy = Number(dyT ?? 0);
    const ids = montados().filter(([, v]) => v === buscada).map(([k]) => k);
    if (ids.length === 0) throw new Error(`«${buscada}»: ningún nodo de texto montado para arrastrar`);
    if (Math.abs(dx) > 900 || Math.abs(dy) > 300) throw new Error("arrastre fuera de la pantalla");
    const x0 = dx < 0 ? 1000 : 20, y0 = 400;
    for (let f = 0; f <= 12; f++) {
      const p = __packTouchWide(1, Math.round(x0 + (dx * f) / 12), Math.round(y0 + (dy * f) / 12));
      frame([p], [ids[0]!]);
    }
    for (let f = 0; f < 240; f++) frame();
    pasos.push({ toque: etiqueta, ...estado(), acciones: acciones.slice(), textos: textos(), nodos: nodosMontados() });
    continue;
  }
  if (etiqueta.startsWith("~")) {
    const sep = etiqueta.lastIndexOf(":");
    // Fase 4l: «~^etiqueta:dy» arrastra sobre la ÚLTIMA aparición (p. ej. la columna y no el panel de hoy).
    const ultimo = etiqueta.startsWith("~^");
    const buscada = etiqueta.slice(ultimo ? 2 : 1, sep);
    const dy = Number(etiqueta.slice(sep + 1));
    const ids = montados().filter(([, v]) => v === buscada).map(([k]) => k);
    if (ids.length === 0 || !Number.isFinite(dy)) throw new Error(`«${buscada}»: ningún nodo de texto montado para arrastrar`);
    const id = ultimo ? ids[ids.length - 1]! : ids[0]!;
    // El dedo se queda dentro de la pantalla (0–767): el empaquetado de coordenadas es sin signo y una y
    // negativa se envolvería. Hacia arriba empieza abajo; hacia abajo, arriba. |dy| ≤ 680.
    if (Math.abs(dy) > 680) throw new Error("arrastre de más de 680 px: no cabe en 768");
    const y0 = dy < 0 ? 740 : 40;
    for (let f = 0; f <= 12; f++) {
      const p = __packTouchWide(1, 300, Math.round(y0 + (dy * f) / 12));
      frame([p], [id]);
    }
    for (let f = 0; f < 240; f++) frame();
    pasos.push({ toque: etiqueta, ...estado(), acciones: acciones.slice(), textos: textos(), nodos: nodosMontados() });
    continue;
  }
  // El primero en orden de documento: la cabecera (con los botones) va antes que el panel «Hoy».
  const ultimo = etiqueta.startsWith("^");
  const buscada = ultimo ? etiqueta.slice(1) : etiqueta;
  const ids = montados().filter(([, v]) => v === buscada).map(([k]) => k);
  if (ids.length === 0) throw new Error(`«${buscada}»: ningún nodo de texto montado`);
  const id = ultimo ? ids[ids.length - 1]! : ids[0]!;
  const p = __packTouchWide(1, 512, 32);
  // Un toque: dos fotogramas con el contacto (down + held) y dos sin contactos (up).
  frame([p], [id]); frame([p], [id]); frame(); frame();
  pasos.push({ toque: etiqueta, ...estado(), acciones: acciones.slice(), textos: textos(), nodos: nodosMontados() });
}
console.log(JSON.stringify({ inicial, textosIniciales, pasos, ops: [...usadas].sort(), nodos: nodosMontados(), http: peticiones, cacheEscrito }));
