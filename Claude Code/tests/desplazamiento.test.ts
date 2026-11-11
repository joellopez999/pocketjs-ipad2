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
import { modeloEscritorio, detalleEvento, panelHoy, altoTarjeta, CAR, LINEA, DISENO_ESCRITORIO as D } from "../src/ui/escritorio.js";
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

describe("modelo: se exponen TODOS los eventos (Fase 4k)", () => {
  test("un día con 14 eventos: las 14 tarjetas con top/alto; contenido > viewport de 560", () => {
    const v = modeloEscritorio(LUNES_9, muchos(), 0);
    const c = v.columnas[0]!;
    expect([c.clave, c.total, c.items.length]).toEqual([HOY, 14, 14]);
    expect(c.items.map((i) => i.id)).toEqual(Array.from({ length: 14 }, (_, i) => "mx" + String(i + 1).padStart(2, "0")));
    let y = 0;
    for (const it of c.items) {
      expect(it.top).toBe(y);
      expect(it.alto).toBe(altoTarjeta(it.lineas.length));
      for (const l of it.lineas) expect(l.length).toBeLessThanOrEqual(CAR.columna);
      y += it.alto + D.columnaHueco;
    }
    expect(c.contenido).toBe(y - D.columnaHueco);
    expect(c.contenido).toBeGreaterThan(D.columnaLista);
    expect(c.items[0]!.lineas).toEqual(["Sesión larga con", "notas (ficticia)"]);
    expect(altoTarjeta(1)).toBe(16 + LINEA.sm + LINEA.base);
    // Lo que antes quedaba en «+N más» (índices ≥ 6) ahora tiene sitio en el lienzo.
    expect(c.items.slice(6).every((it) => it.top >= 6 * 62)).toBe(true);
  });
  test("panel de hoy con 14 eventos (Fase 4l): 14 filas cada 37 px; el viewport de 250 enseña 6 y el resto se alcanza", () => {
    const s = modeloEscritorio(LUNES_9, muchos(), 0).hoyPanel;
    expect([s.clave, s.total, s.items.length]).toEqual([HOY, 14, 14]);
    expect(s.items.map((i) => i.top)).toEqual(Array.from({ length: 14 }, (_, i) => 37 * i));
    expect(s.contenido).toBe(14 * 37 - 4);
    expect(masAbajo(s.items, 0, D.hoyLista)).toBe(8); // 6 enteras + 1 cortada a la vista
    expect(masAbajo(s.items, maximo(s.contenido, D.hoyLista), D.hoyLista)).toBe(0);
    expect(s.items.every((i) => i.alto === D.hoyFila)).toBe(true);
    expect(s.items[0]!.linea.length).toBeLessThanOrEqual(CAR.hoy);
  });
  test("cruce de MES y de AÑO: columnas 29–31 dic llenas; el panel de hoy no se mueve; hoy = 31 dic o 1 ene", () => {
    const l = remota([...diaLleno("2026-12-31", 9, "Fin de año"), ...diaLleno("2027-01-01", 7, "Año nuevo"), ...diaLleno("2026-11-30", 8, "Noviembre"), ...diaLleno("2026-12-01", 3, "Diciembre")]);
    const dias = (a: number, m: number, d: number) => Math.round((Date.UTC(a, m - 1, d) - Date.UTC(2026, 10, 9)) / 86400000);
    const fin = modeloEscritorio(LUNES_9, l, dias(2026, 12, 29));
    expect(fin.columnas.map((c) => [c.clave, c.total])).toEqual([["2026-12-29", 0], ["2026-12-30", 0], ["2026-12-31", 9]]);
    expect(fin.columnas[2]!.items.length).toBe(9);
    expect([fin.hoyPanel.clave, fin.hoyPanel.vacio]).toEqual([HOY, "Sin eventos hoy"]); // la vista se fue a diciembre; hoy sigue siendo hoy
    const mes = modeloEscritorio(LUNES_9, l, dias(2026, 11, 29));
    expect(mes.columnas.map((c) => [c.clave, c.total])).toEqual([["2026-11-29", 0], ["2026-11-30", 8], ["2026-12-01", 3]]);
    const nochevieja = panelHoy(l, "2026-12-31");
    expect([nochevieja.titulo, nochevieja.total]).toEqual(["Hoy, jueves 31 de diciembre", 9]);
    const anioNuevo = panelHoy(l, "2027-01-01");
    expect(anioNuevo.titulo).toBe("Hoy, viernes 1 de enero");
    expect(anioNuevo.items.map((i) => i.linea)).toEqual(Array.from({ length: 7 }, (_, i) => "Año nuevo " + (i + 1)));
    expect(anioNuevo.items.at(-1)!.top).toBe(6 * 37);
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
  test("ficticios (≤ 5 por día): todo cabe y nada cambia de lo visible", () => {
    for (let d = -6; d <= 6; d += 3) {
      const v = modeloEscritorio(LUNES_9, ficticiosParaRango(claveInicio(HOY, d), DIAS_CONSULTA), d);
      for (const c of v.columnas) expect(c.contenido).toBeLessThanOrEqual(D.columnaLista);
    }
  });
});

describe("presupuesto y reglas GLES1 (Fase 4k)", () => {
  const alto = (clase: string) => Number(/\bh-\[(\d+)\]/.exec(clase)?.[1] ?? NaN);
  test("alturas: columna 60 + 8 + 560 + 8 + 20 = 656; panel de hoy 22 + 4 + 250 + 4 + 18 = 298; detalle 48 + 44 + 12 + 520 = 624", () => {
    expect(alto(CLASES.columnaCabecera) + 8 + alto(CLASES.columnaLista) + 8 + alto(CLASES.columnaPista)).toBe(D.cuerpoAlto);
    expect(alto(CLASES.columnaLista)).toBe(D.columnaLista);
    expect(alto(CLASES.hoyTitulo) + 4 + alto(CLASES.hoyLista) + 4 + alto(CLASES.hoyPista)).toBe(alto(CLASES.hoyPanel));
    expect(alto(CLASES.hoyLista)).toBe(D.hoyLista);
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
    for (const v of [CLASES.columnaLista, CLASES.hoyLista, CLASES.detalleLista]) expect(v).toMatch(/\boverflow-hidden\b/);
    const comp = readFileSync(r("app/calendario/desplazable.tsx"), "utf8");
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
  const ZONA = "Hora de Ecuador (Guayaquil, UTC−5)";
  /** Fase 4l: textos del panel de hoy (entre su título y la zona) y de las columnas (tras la zona). */
  const panel = (t: string[]) => t.slice(t.indexOf("Hoy, lunes 9 de noviembre"), t.indexOf(ZONA));
  const cols = (t: string[]) => t.slice(t.indexOf(ZONA));

  test("inicio: solo se monta lo visible + overscan; pistas «Desliza: 6 más abajo» (columna) y «Desliza: 8 más abajo» (hoy); nodos ≤ 420", () => {
    const s = arnes(LUNES_9, [], http);
    const t = s.textosIniciales;
    expect(ev(cols(t))).toEqual(["Evento 02", "Evento 03", "Evento 04", "Evento 05", "Evento 06", "Evento 07", "Evento 08", "Evento 09", "Evento 10"]);
    expect(cols(t)).toContain("Desliza: 6 más abajo");
    expect(ev(panel(t))).toEqual(["Evento 02", "Evento 03", "Evento 04", "Evento 05", "Evento 06", "Evento 07"]); // filas 1–7 cortan los 250 px (+4)
    expect(panel(t)).toContain("Desliza: 8 más abajo");
    expect(s.nodos).toBeLessThanOrEqual(420);
  }, 60000);

  test("arrastrar la columna hacia arriba muestra «Evento 14» (antes en «+N más») y su toque abre el detalle; × lo cierra sin perder la posición", () => {
    // «~^»: la ÚLTIMA aparición de «Evento 03» es la de la columna (la primera es la del panel de hoy).
    const s = arnes(LUNES_9, ["~^Evento 03:-500", "Evento 14", "×", "~^Evento 14:300"], http);
    const [arrastre, abrir, cerrar, volver] = s.pasos;
    expect(ev(cols(arrastre!.textos))).toContain("Evento 14");
    expect(ev(cols(arrastre!.textos))).not.toContain("Evento 02");
    expect(cols(arrastre!.textos).some((x) => x.startsWith("Desliza:"))).toBe(false); // al final: sin pista
    expect(panel(arrastre!.textos)).toEqual(panel(s.textosIniciales)); // el panel de hoy no se movió
    expect(arrastre!.acciones).toEqual([]); // arrastrar no pulsa nada
    expect(abrir!.acciones.at(-1)).toEqual(["evento.abrir", 1]);
    for (const x of ["Fecha", "Hora", "15:45 – 16:15", "UTM"]) expect(abrir!.textos).toContain(x);
    expect(cerrar!.acciones.at(-1)).toEqual(["evento.cerrar", 0]);
    expect(cerrar!.textos).toEqual(arrastre!.textos);
    expect(ev(cols(volver!.textos))[0]).toBe("Evento 02"); // de vuelta arriba (tope superior)
    expect(cols(volver!.textos)).toContain("Desliza: 6 más abajo");
    for (const p of s.pasos) expect(p.nodos).toBeLessThanOrEqual(460);
  }, 60000);

  test("panel de hoy (Fase 4l): arrastrar revela «Evento 14» y su toque abre el MISMO detalle; la columna no se mueve", () => {
    const s = arnes(LUNES_9, ["~Evento 03:-300", "Evento 14", "Toca fuera para cerrar"], http);
    // Tope: 514 − 250 = 264 px; se montan las filas 8–14 (la 8, cortada arriba).
    expect(ev(panel(s.pasos[0]!.textos))).toEqual(["Evento 08", "Evento 09", "Evento 10", "Evento 11", "Evento 12", "Evento 13", "Evento 14"]);
    expect(panel(s.pasos[0]!.textos).some((x) => x.startsWith("Desliza:"))).toBe(false);
    expect(cols(s.pasos[0]!.textos)).toEqual(cols(s.textosIniciales));
    expect(s.pasos[0]!.acciones).toEqual([]);
    expect(s.pasos[1]!.acciones.at(-1)).toEqual(["evento.abrir", 1]);
    for (const x of ["lunes 9 de noviembre de 2026", "15:45 – 16:15"]) expect(s.pasos[1]!.textos).toContain(x);
    expect(s.pasos[2]!.acciones.at(-1)).toEqual(["evento.cerrar", 0]);
  }, 60000);

  test("detalle con notas largas: el cuerpo se desplaza; categoría y × quedan fijos; × y velo cierran", () => {
    const s = arnes(LUNES_9, ["Sesión larga con", "~Notas:-400", "×", "Sesión larga con", "~Notas:-400", "Toca fuera para cerrar"], http);
    const [abrir, bajar, cerrar, abrir2, bajar2, velo] = s.pasos;
    expect(abrir!.acciones.at(-1)).toEqual(["evento.abrir", 1]);
    expect(abrir!.textos).toContain("Sesión larga con notas (ficticia)");
    // Fase 5 v2 (sin participantes ni calendarId): lugar largo + notas; con el overscan el final ya está montado al abrir.
    // Que se desplaza lo demuestra el título, que sale por arriba al bajar.
    expect(bajar!.textos).toContain("Fin de las notas.");
    expect(bajar!.textos).not.toContain("Sesión larga con notas (ficticia)"); // el título se fue arriba
    for (const p of [abrir!, bajar!]) for (const x of ["Despacho", "×", "Toca fuera para cerrar"]) expect(p.textos).toContain(x);
    expect(bajar!.acciones.length).toBe(abrir!.acciones.length); // desplazar no cierra ni pulsa
    expect(cerrar!.acciones.at(-1)).toEqual(["evento.cerrar", 0]);
    expect(abrir2!.textos).toContain("Sesión larga con notas (ficticia)"); // un detalle nuevo empieza arriba
    expect(bajar2!.textos).toContain("Fin de las notas.");
    expect(velo!.acciones.at(-1)).toEqual(["evento.cerrar", 0]);
    expect(velo!.textos).toEqual(s.textosIniciales);
  }, 60000);

  test("cambiar de día devuelve la lista arriba; un toque sin arrastre sigue abriendo (sin interferencia del gesto)", () => {
    const s = arnes(LUNES_9, ["~^Evento 03:-500", "Siguiente »", "« Anterior", "Evento 05"], http);
    expect(ev(cols(s.pasos[0]!.textos))).toContain("Evento 14");
    expect(ev(cols(s.pasos[2]!.textos))[0]).toBe("Evento 02");
    expect(cols(s.pasos[2]!.textos)).toContain("Desliza: 6 más abajo");
    expect(s.pasos[3]!.acciones.at(-1)).toEqual(["evento.abrir", 1]);
  }, 60000);
});
