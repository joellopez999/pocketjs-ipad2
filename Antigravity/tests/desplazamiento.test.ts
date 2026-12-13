// Fase 4k (2026-11-10): desplazamiento vertical en las 3 columnas, los 3 días siguientes y el cuerpo del detalle,
// con el contrato de invitado de PocketJS (overflow-hidden + translateY + createScroller + createGesture). Sin
// iPad: matemática pura, modelo, tema/fuente del componente y el bundle COMPILADO con arrastres simulados
// (tests/ayudas/arnes-toques.ts «~etiqueta:dy»: gesture-core y kinetics-core reales del bundle).
// Fase 4l: los 3 días siguientes ya no existen; su lista desplazable es ahora el panel del DÍA ACTUAL (250 px).
// Con la fixture «muchos», hoy (9 nov) tiene 14 eventos y salen en el panel Y en la 1.ª columna: las pruebas
// separan ambas zonas por los textos que las delimitan.
import { test, expect, describe } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { OVERSCAN, PULGAR_MINIMO, apilar, maximo, masAbajo, pulgar, ventanaVisible } from "../src/ui/desplazamiento.js";
import { modeloEscritorio, detalleEvento, altoTarjeta, CAR, LINEA, DISENO_ESCRITORIO as D } from "../src/ui/escritorio.js";
import { normalizarRespuesta, DIAS_CONSULTA } from "../src/data/contrato.js";
import { ficticiosParaRango } from "../src/data/ficticios.js";
import { claveInicio } from "../src/ui/navegacion.js";
import { CLASES, CATEGORIAS_TEMA, ORDEN_CATEGORIAS, TEXTO_TODO_DIA } from "../src/ui/tema.ts";
import { prepararArnes } from "./ayudas/arnes.ts";

const RAIZ = resolve(import.meta.dir, "..");
const r = (p: string) => resolve(RAIZ, p);
const LUNES_9 = Date.UTC(2026, 10, 9, 15, 0); // lunes 9 de noviembre de 2026, 10:00 en Guayaquil
const HOY = "2026-11-09";
const MUCHOS = r("tests/fixtures/respuesta-muchos-v2.json");
const muchos = () => normalizarRespuesta(readFileSync(MUCHOS, "utf8")).eventos;
const MIN = 60000;

/** Lista remota normalizada con `n` eventos de 30 min en el día civil `clave` (todo ficticio). */
function diaLleno(clave: string, n: number, pref: string) {
  const [a, m, d] = clave.split("-").map(Number) as [number, number, number];
  const base = Date.UTC(a, m - 1, d, 12, 0); // 07:00 en Guayaquil
  return Array.from({ length: n }, (_, i) => ({
    id: pref + i, titulo: pref + " " + (i + 1), todoElDia: false, inicio: iso(base + i * 40 * MIN), fin: iso(base + i * 40 * MIN + 30 * MIN), calendario: "despacho",
  }));
}
/** Instante → RFC 3339 en −05:00 (contrato v2, Fase 5 «calendarios reales»). */
const iso = (ms: number) => new Date(ms - 5 * 3600000).toISOString().slice(0, 19) + "-05:00";
const remota = (eventos: unknown[]) =>
  normalizarRespuesta(JSON.stringify({ version: 2, zona: "America/Guayaquil", desde: "2026-11-01", hasta: "2027-01-31", generado: "2026-11-09T10:00:00-05:00", fallidos: [], avisos: 0, eventos })).eventos;

describe("matemática de desplazamiento (src/ui/desplazamiento.js)", () => {
  test("apilar, máximo y ventana de montaje (viewport ± overscan, referencias conservadas)", () => {
    expect(apilar([54, 74, 54], 8)).toEqual({ tops: [0, 62, 144], contenido: 198 });
    expect(apilar([], 8)).toEqual({ tops: [], contenido: 0 });
    expect([maximo(198, 560), maximo(860, 560)]).toEqual([0, 300]);
    const items = apilar(Array(14).fill(54), 8).tops.map((top, i) => ({ i, top, alto: 54 }));
    expect(OVERSCAN).toBe(60);
    expect(ventanaVisible(items, 0, 560).map((x) => x.i)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]); // 620 = 560 + 60
    expect(ventanaVisible(items, 300, 560).map((x) => x.i)).toEqual([4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(ventanaVisible(items, 0, 560)[3]).toBe(items[3]); // misma referencia → <For> no recrea
  });
  test("pista «N más abajo» y pulgar (sin pulgar si todo cabe; acotado en la banda elástica)", () => {
    const items = apilar(Array(14).fill(54), 8).tops.map((top) => ({ top, alto: 54 }));
    expect([masAbajo(items, 0, 560), masAbajo(items, 150, 560), masAbajo(items, 300, 560)]).toEqual([5, 3, 0]);
    expect(pulgar(0, 560, 500)).toBeNull();
    expect(pulgar(0, 560, 860)).toEqual({ alto: 365, y: 0 });
    expect(pulgar(300, 560, 860)).toEqual({ alto: 365, y: 195 });
    expect(pulgar(-40, 560, 860)!.y).toBe(0);
    expect(pulgar(340, 560, 860)!.y).toBe(195);
    expect(pulgar(0, 70, 100000)!.alto).toBe(PULGAR_MINIMO);
  });
});

describe("modelo: se exponen TODOS los eventos (Fase 4k + rediseño 3 columnas)", () => {
  test("un día con 14 eventos: las 14 tarjetas con top/alto; contenido > viewport de 624", () => {
    const v = modeloEscritorio(LUNES_9, muchos());
    const c = v.columnaHoy;
    expect([c.clave, c.total, c.items.length]).toEqual([HOY, 14, 14]);
    expect(c.items.map((i) => i.id)).toEqual(Array.from({ length: 14 }, (_, i) => "mx" + String(i + 1).padStart(2, "0")));
    let y = 0;
    for (const it of c.items) {
      expect(it.top).toBe(y);
      expect(it.alto).toBe(altoTarjeta(it.lineas.length));
      for (const l of it.lineas) expect(l.length).toBeLessThanOrEqual(CAR.columnaHoy);
      y += it.alto + D.columnaHueco;
    }
    expect(c.contenido).toBe(y - D.columnaHueco);
    expect(c.contenido).toBeGreaterThan(D.columnaLista);
    expect(altoTarjeta(1)).toBe(16 + LINEA.sm + LINEA.base);
    expect(c.items.slice(6).every((it) => it.top >= 6 * 62)).toBe(true);
  });
  test("cruce de MES y de AÑO: columnaHoy y columnaManana con eventos", () => {
    const l = remota([...diaLleno("2026-12-31", 9, "Fin de año"), ...diaLleno("2027-01-01", 7, "Año nuevo"), ...diaLleno("2026-11-30", 8, "Noviembre"), ...diaLleno("2026-12-01", 3, "Diciembre")]);
    const fin = modeloEscritorio(Date.UTC(2026, 11, 31, 15, 0), l);
    expect([[fin.columnaHoy.clave, fin.columnaHoy.total], [fin.columnaManana.clave, fin.columnaManana.total]]).toEqual([["2026-12-31", 9], ["2027-01-01", 7]]);
    expect(fin.columnaHoy.items.length).toBe(9);
    expect(fin.columnaManana.items.length).toBe(7);
    const mes = modeloEscritorio(Date.UTC(2026, 10, 30, 15, 0), l);
    expect([[mes.columnaHoy.clave, mes.columnaHoy.total], [mes.columnaManana.clave, mes.columnaManana.total]]).toEqual([["2026-11-30", 8], ["2026-12-01", 3]]);
  });
  test("detalle con notas largas: nada se recorta con «…»; renglones apilados; cuerpo ≤ 520 y se desplaza", () => {
    const d = detalleEvento(muchos(), "mx01")!;
    const notas = (JSON.parse(readFileSync(MUCHOS, "utf8")) as { eventos: { descripcion?: string }[] }).eventos[0]!.descripcion!;
    expect(d.descripcionLineas.join(" ")).toBe(notas);
    expect(d.descripcionLineas.length).toBeGreaterThan(4); // antes: 4 líneas y «…»
    expect(d.participantesLineas.join(" ")).toBe(d.participantes.join(", "));
    for (const l of [...d.tituloLineas, ...d.descripcionLineas, ...d.participantesLineas]) expect(l.endsWith("…")).toBe(false);
    for (const l of d.descripcionLineas) expect(l.length).toBeLessThanOrEqual(CAR.detalleCuerpo);
    expect(d.contenido).toBeGreaterThan(D.detalleCuerpoMax);
    expect(d.altoCuerpo).toBe(D.detalleCuerpoMax);
    const textos = d.renglones.map((x) => x.texto);
    expect(textos.slice(0, 2)).toEqual(["Sesión larga con notas (ficticia)", "Fecha"]);
    expect(textos.at(-1)).toBe("Fin de las notas."); // Fase 5 v2: sin calendarId ni participantes; las notas cierran el cuerpo
    for (let i = 1; i < d.renglones.length; i++) expect(d.renglones[i]!.top).toBeGreaterThanOrEqual(d.renglones[i - 1]!.top);
    expect(new Set(d.renglones.map((x) => x.key)).size).toBe(d.renglones.length);
    const ult = d.renglones.at(-1)!;
    expect(ult.top + ult.alto).toBe(d.contenido);
    // Un detalle normal cabe entero: sin desplazamiento.
    const corto = detalleEvento(ficticiosParaRango(HOY, 7), "g-equipo~2026-11-09")!;
    expect(corto.contenido).toBeLessThanOrEqual(D.detalleCuerpoMax);
    expect(corto.altoCuerpo).toBe(corto.contenido);
  });
  test("ficticios (≤ 5 por día): todo cabe en columnaHoy y columnaManana", () => {
    const v = modeloEscritorio(LUNES_9, ficticiosParaRango(HOY, DIAS_CONSULTA));
    expect(v.columnaHoy.contenido).toBeLessThanOrEqual(D.columnaLista);
    expect(v.columnaManana.contenido).toBeLessThanOrEqual(D.columnaLista);
  });
});

describe("presupuesto y reglas GLES1 (Fase 4k)", () => {
  const alto = (clase: string) => Number(/\bh-\[(\d+)\]/.exec(clase)?.[1] ?? NaN);
  test("alturas: columna 20 + 56 + 8 + 544 + 8 + 20 = 656; detalle 48 + 44 + 12 + 520 = 624", () => {
    expect(20 + alto(CLASES.columnaCabecera) + 8 + alto(CLASES.columnaLista) + 8 + alto(CLASES.columnaPista)).toBe(D.cuerpoAlto);
    expect(alto(CLASES.columnaLista)).toBe(D.columnaLista);
    const detalle = 48 + D.detalleCabecera + 12 + D.detalleCuerpoMax;
    expect(detalle).toBe(624);
    const arriba = (768 - detalle) / 2;
    expect(768 - arriba).toBeLessThanOrEqual(768 - 24 - 20 - 20); // el «Toca fuera para cerrar» (pb-6, 20 px) queda libre
    expect(alto(CLASES.cerrar)).toBe(D.detalleCabecera);
  });
  test("el tema no usa overflow-y/scroll/auto, opacity, animaciones, blur ni sombras; los viewports recortan sin transformar", () => {
    const todas = [...Object.values(CLASES), ...Object.values(TEXTO_TODO_DIA), ...ORDEN_CATEGORIAS.flatMap((k) => Object.values(CATEGORIAS_TEMA[k]).filter((v) => typeof v === "string"))] as string[];
    for (const c of todas) {
      expect(c).not.toMatch(/overflow-(y|x|scroll|auto)|overflow-y-|\bopacity-|\banimate-|\btransition|\bduration-|\bblur|\bshadow|\btranslate-|\bscroll/);
    }
    for (const v of [CLASES.columnaLista, CLASES.detalleLista]) expect(v).toMatch(/\boverflow-hidden\b/);
    const comp = readFileSync(r("app/calendario/desplazamiento.tsx".replace("desplazamiento.tsx", "desplazable.tsx")), "utf8");
    const codigo = comp.split("\n").filter((l) => !l.trim().startsWith("//")).join("\n");
    // El nodo que recorta (class={p.clase}) solo lleva height; el translateY va en el lienzo hijo.
    expect(codigo).toMatch(/class=\{p\.clase\} style=\{\{ height: p\.alto \}\}/);
    expect(codigo).toContain("translateY: -p.scroller.offset()");
    expect(codigo).toContain("onFrame(() => p.scroller.step());");
    expect(codigo).toContain('import { createGesture } from "@pocketjs/framework/gesture";');
    expect(codigo).toContain('from "@pocketjs/framework/kinetics"');
    expect(codigo).not.toMatch(/onTap/); // los toques siguen el camino de touch-activation → onPress
    const app = readFileSync(r("app/calendario/app.tsx"), "utf8");
    expect(app).toContain('import { createScroller } from "@pocketjs/framework/kinetics";');
    expect(app).not.toMatch(/\.slice\(0, *(D\.|DISENO)/);
    expect(app).not.toContain("columnaMas");
    const esc = readFileSync(r("src/ui/escritorio.js"), "utf8");
    expect(esc).not.toMatch(/maxItems(Columna|Siguiente)/);
    // El upstream que se cita existe tal cual (contrato, no supuesto).
    const vl = readFileSync(r("upstream/pocketjs/framework/src/virtual-list.ts"), "utf8");
    expect(vl).toContain("UNTRANSFORMED overflow-hidden viewport");
    expect(vl).toContain("translateY: -offset()");
    expect(readFileSync(r("upstream/pocketjs/framework/src/touch-activation.ts"), "utf8")).toContain("LOWEST-priority tap gesture");
  });
});

describe("arrastres sobre el bundle compilado (arnés; sin iPad ni red)", () => {
  const arnes = prepararArnes();
  const backend = { url: "https://backend.ejemplo.invalid/api/calendario", token: "token-de-prueba-0123456789abcdef" };
  const http = { respuesta: MUCHOS, status: 200, retraso: 0, backend };
  const ev = (t: string[]) => t.filter((x) => /^Evento \d\d$/.test(x));

  test("inicio: solo se monta lo visible + overscan; nodos ≤ 420", () => {
    const s = arnes(LUNES_9, [], http);
    const t = s.textosIniciales;
    expect(ev(t).length).toBeGreaterThan(0);
    expect(t.some((x) => x.startsWith("Desliza:"))).toBe(true);
    expect(s.nodos).toBeLessThanOrEqual(420);
  }, 60000);

  test("arrastrar la columna hacia arriba muestra «Evento 14» y su toque abre el detalle; × lo cierra sin perder la posición", () => {
    const s = arnes(LUNES_9, ["~^Evento 03:-500", "Evento 14", "×", "~^Evento 14:300"], http);
    const [arrastre, abrir, cerrar, volver] = s.pasos;
    expect(ev(arrastre!.textos)).toContain("Evento 14");
    expect(ev(arrastre!.textos)).not.toContain("Evento 02");
    expect(arrastre!.acciones).toEqual([]);
    expect(abrir!.acciones.at(-1)).toEqual(["evento.abrir", 1]);
    for (const x of ["Fecha", "Hora", "15:45 – 16:15", "UTM"]) expect(abrir!.textos).toContain(x);
    expect(cerrar!.acciones.at(-1)).toEqual(["evento.cerrar", 0]);
    expect(cerrar!.textos).toEqual(arrastre!.textos);
    expect(ev(volver!.textos)[0]).toBe("Evento 02");
    for (const p of s.pasos) expect(p.nodos).toBeLessThanOrEqual(460);
  }, 60000);

  test("detalle con notas largas: el cuerpo se desplaza; categoría y × quedan fijos; × y velo cierran", () => {
    const s = arnes(LUNES_9, ["Sesión larga con", "~Notas:-400", "×", "Sesión larga con", "~Notas:-400", "Toca fuera para cerrar"], http);
    const [abrir, bajar, cerrar, abrir2, bajar2, velo] = s.pasos;
    expect(abrir!.acciones.at(-1)).toEqual(["evento.abrir", 1]);
    expect(abrir!.textos).toContain("Sesión larga con notas (ficticia)");
    expect(bajar!.textos).toContain("Fin de las notas.");
    expect(bajar!.textos).not.toContain("Sesión larga con notas (ficticia)");
    for (const p of [abrir!, bajar!]) for (const x of ["Despacho", "×", "Toca fuera para cerrar"]) expect(p.textos).toContain(x);
    expect(bajar!.acciones.length).toBe(abrir!.acciones.length);
    expect(cerrar!.acciones.at(-1)).toEqual(["evento.cerrar", 0]);
    expect(abrir2!.textos).toContain("Sesión larga con notas (ficticia)");
    expect(bajar2!.textos).toContain("Fin de las notas.");
    expect(velo!.acciones.at(-1)).toEqual(["evento.cerrar", 0]);
    expect(velo!.textos).toEqual(s.textosIniciales);
  }, 60000);
});
