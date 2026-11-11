// Fase 4i (2026-11-09): escritorio. Vista de 3 días, detalle de evento flotante, campos opcionales para
// Google y presupuesto GLES1. Fase 4j (2026-11-09): hora en la cabecera de 80 px, panel izquierdo con el MES
// FIJO y los 3 DÍAS SIGUIENTES (sin panel de HOY ni selector «Mes» flotante). Sin iPad: modelo puro y el
// bundle compilado de verdad con toques simulados (tests/ayudas/arnes-toques.ts).
import { test, expect, describe } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { modeloEscritorio, detalleEvento, modeloMes, mesDe, moverMes, mesMostrado, cuadriculaMes, puntoDelDia, valorMes, panelHoy, tituloHoy, DISENO_ESCRITORIO, CAR } from "../src/ui/escritorio.js";
import { validarEvento, validarLista, agendaTresDias, CAMPOS_TEXTO_OPCIONALES } from "../src/core/eventos.js";
import { ficticiosParaRango, ficticiosParaSemana } from "../src/data/ficticios.js";
import { fechaCompleta, duracionTexto, rangoDias, mesAnioDias } from "../src/core/es.js";
import { claveInicio, ACCIONES_PANEL, LIMITE_MESES } from "../src/ui/navegacion.js";
import { DIAS_CONSULTA } from "../src/data/contrato.js";
import { CLASES, CATEGORIAS_TEMA, ORDEN_CATEGORIAS, TEXTO_TODO_DIA } from "../src/ui/tema.ts";
import { prepararArnes } from "./ayudas/arnes.ts";

const RAIZ = resolve(import.meta.dir, "..");
const LUNES_9 = Date.UTC(2026, 10, 9, 15, 0); // lunes 9 de noviembre de 2026, 10:00 en Guayaquil
const HOY = "2026-11-09";
const escritorio = (ms: number, dias = 0) => {
  const hoy = new Date(ms - 5 * 3600000).toISOString().slice(0, 10);
  // Fase 4l: como la app, el panel de hoy recibe su propia lista (la vista puede estar lejos de hoy).
  return modeloEscritorio(ms, ficticiosParaRango(claveInicio(hoy, dias), DIAS_CONSULTA), dias, ficticiosParaRango(claveInicio(hoy, -1), 2));
};
type Ev = { id: string; titulo: string; ficticio: boolean; categoria: string; ubicacion?: string; descripcion?: string; participantes?: string[]; calendarId?: string };
/** Alto de línea de Inter horneado (celda del atlas que imprime `pocket compile`): px de fuente → px de línea. */
const LINEA: Record<string, number> = { "text-xs": 15, "text-sm": 18, "text-base": 20, "text-xl": 24, "text-2xl": 29, "text-4xl": 44, "text-5xl": 66 };
const alto = (clase: string) => Number(/\bh-\[(\d+)\]/.exec(clase)?.[1] ?? NaN);
const ancho = (clase: string) => Number(/\bw-\[(\d+)\]/.exec(clase)?.[1] ?? NaN);
const linea = (clase: string) => LINEA[/\btext-(xs|sm|base|xl|2xl|4xl|5xl)\b/.exec(clase)![0]]!;

describe("cabecera con la hora (Fase 4j)", () => {
  test("HH:MM en 24 h del reloj de pared (America/Guayaquil), en el modelo del escritorio", () => {
    const casos: [number, string][] = [
      [LUNES_9, "10:00"],
      [Date.UTC(2026, 10, 9, 5, 5), "00:05"],
      [Date.UTC(2026, 10, 10, 4, 59), "23:59"],
      [Date.UTC(2027, 0, 1, 5, 0), "00:00"],
      [Date.UTC(2026, 8, 30, 17, 30), "12:30"],
    ];
    for (const [ms, hora] of casos) expect(escritorio(ms).hora).toBe(hora);
    expect(fechaCompleta("2026-11-09")).toBe("lunes 9 de noviembre de 2026");
  });
  test("presupuesto: cabecera 80 + cuerpo 656 + pie 32 = 768; la hora text-5xl (66 px de línea) y mes/año + rango caben", () => {
    const D = DISENO_ESCRITORIO;
    expect(D.cabeceraAlto + D.cuerpoAlto + D.pieAlto).toBe(768);
    expect(alto(CLASES.cabecera)).toBe(D.cabeceraAlto);
    expect(alto(CLASES.cuerpo)).toBe(D.cuerpoAlto);
    expect(alto(CLASES.pie)).toBe(D.pieAlto);
    expect(CLASES.cabeceraHora).toMatch(/\btext-5xl\b.*\bfont-bold\b/);
    expect(linea(CLASES.cabeceraHora)).toBeLessThanOrEqual(D.cabeceraAlto);
    expect(linea(CLASES.mesAnio) + Math.max(linea(CLASES.rango), linea(CLASES.semanaTexto))).toBeLessThanOrEqual(D.cabeceraAlto);
    // Píldoras de navegación ≥ 44 px de alto; ya no hay píldora «Mes».
    for (const p of [CLASES.pildora, CLASES.pildoraHoyFuera]) expect(alto(p)).toBeGreaterThanOrEqual(44);
    expect(Object.keys(CLASES)).not.toContain("pildoraMes");
    // Anchos: 992 útiles = bloque (flex-1) + grupo de 3 píldoras + hora + 2 gap-4. Peor caso de la línea 2 ≈ 0,55 em/car.
    const bloque = 1024 - 32 - (3 * ancho(CLASES.pildora) + 2 * 8) - ancho(CLASES.cabeceraHora) - 2 * 16;
    expect(bloque).toBe(496);
    const peor = "31 dic 2026 – 2 ene 2027".length * 0.55 * 16 + 8 + "Semana 53 · Desde hace 3650 días".length * 0.55 * 14;
    expect(peor).toBeLessThanOrEqual(bloque);
    expect("Septiembre 2026".length * 0.55 * 36).toBeLessThanOrEqual(bloque);
  });
  test("la app pone la hora en la cabecera (tras las píldoras) y no queda reloj en el panel", () => {
    const app = readFileSync(resolve(RAIZ, "app/calendario/app.tsx"), "utf8");
    expect(app).toContain("<Text class={C.cabeceraHora}>{v().hora}</Text>");
    expect(app.indexOf("C.cabeceraHora")).toBeGreaterThan(app.indexOf('debugName="DiasSiguiente"'));
    expect(app.indexOf("C.cabeceraHora")).toBeLessThan(app.indexOf("C.panel}"));
    for (const viejo of ["relojCaja", "relojHora", "relojDia", "relojFecha", "panelEtiqueta", "ahoraFila", "chipHora"]) {
      expect(app).not.toContain(viejo);
      expect(Object.keys(CLASES)).not.toContain(viejo);
    }
    // Uso continuo: ningún fondo blanco puro en todo el tema (el blanco solo es TEXTO o la barra sobre color fuerte).
    const todo = [...Object.values(CLASES), ...ORDEN_CATEGORIAS.flatMap((k) => Object.values(CATEGORIAS_TEMA[k]).filter((v) => typeof v === "string"))].join(" ");
    expect(todo).not.toMatch(/bg-\[#FFF(FFF)?\]|bg-white/i);
  });
});

describe("vista principal de 3 días", () => {
  test("exactamente 3 columnas anchas: hoy y los dos días siguientes; el diseño suma 1024 px", () => {
    const v = escritorio(LUNES_9);
    expect(v.columnas.length).toBe(3);
    expect(v.columnas.map((c) => [c.clave, c.diaNombre, c.numero, c.etiqueta, c.esHoy])).toEqual([
      ["2026-11-09", "Lunes", "9", "Hoy", true],
      ["2026-11-10", "Martes", "10", "Mañana", false],
      ["2026-11-11", "Miércoles", "11", "noviembre", false],
    ]);
    expect(DISENO_ESCRITORIO.panelAncho + DISENO_ESCRITORIO.columnas * DISENO_ESCRITORIO.columnaAncho).toBe(1024);
    expect(CLASES.dias).toContain(`w-[${3 * DISENO_ESCRITORIO.columnaAncho}]`);
    expect(CLASES.columna).toContain(`w-[${DISENO_ESCRITORIO.columnaAncho}]`);
    expect(CLASES.panel).toContain(`w-[${DISENO_ESCRITORIO.panelAncho}]`);
    expect(agendaTresDias(ficticiosParaSemana(HOY), "2026-11-14").map((d) => d.clave)).toEqual(["2026-11-14", "2026-11-15", "2026-11-16"]);
  });
  test("texto de eventos más grande en columna (text-base) y líneas dentro del ancho estimado", () => {
    for (const k of ORDEN_CATEGORIAS) expect(CATEGORIAS_TEMA[k].textoColumna).toContain("text-base");
    expect(TEXTO_TODO_DIA.textoColumna).toContain("text-base");
    for (let d = -6; d <= 9; d += 3) {
      for (const c of escritorio(LUNES_9, d).columnas) {
        expect(c.items.length).toBe(c.total); // Fase 4k: todas las tarjetas, sin tope
        for (const it of c.items) for (const l of it.lineas) expect(l.length).toBeLessThanOrEqual(CAR.columna);
      }
    }
    expect(CAR.columna).toBeGreaterThanOrEqual(20);
  });
  test("cabecera: rango compacto de 3 días y mes/año del primer día", () => {
    expect(rangoDias(["2026-11-09", "2026-11-10", "2026-11-11"])).toBe("9–11 de noviembre");
    expect(rangoDias(["2026-11-30", "2026-12-01", "2026-12-02"])).toBe("30 nov – 2 dic");
    expect(rangoDias(["2026-12-31", "2027-01-01", "2027-01-02"])).toBe("31 dic 2026 – 2 ene 2027");
    expect(mesAnioDias(["2026-12-31", "2027-01-01", "2027-01-02"])).toBe("Diciembre 2026");
    const v = escritorio(LUNES_9, 3);
    expect([v.mesAnio, v.rango, v.diasTexto]).toEqual(["Noviembre 2026", "12–14 de noviembre", "Semana 46 · Próximos 3 días"]);
  });
});

describe("modelo ampliado para Google (campos opcionales, todo ficticio)", () => {
  test("validarEvento acepta los campos opcionales sin exigirlos y rechaza tipos incorrectos", () => {
    const base = { id: "x", titulo: "[F] x", ficticio: true, todoElDia: true, inicio: "2026-11-09", finExclusivo: "2026-11-10" };
    expect(validarEvento({ ...base })).toBeTruthy();
    expect(validarEvento({ ...base, calendarId: "c", ubicacion: "u", descripcion: "d", colorId: "5", participantes: ["A"] })).toBeTruthy();
    expect([...CAMPOS_TEXTO_OPCIONALES]).toEqual(["calendarId", "ubicacion", "descripcion", "colorId"]);
    for (const campo of CAMPOS_TEXTO_OPCIONALES) expect(() => validarEvento({ ...base, [campo]: 7 })).toThrow(/texto/);
    expect(() => validarEvento({ ...base, participantes: "Ana" })).toThrow(/participantes/);
    expect(() => validarEvento({ ...base, participantes: ["Ana", ""] })).toThrow(/participantes/);
  });
  test("varios ficticios llevan ubicación, descripción, participantes y calendarId inventados; todos siguen con [F]", () => {
    const l = ficticiosParaSemana(HOY) as Ev[];
    const con = (f: keyof Ev) => l.filter((e) => e[f] !== undefined).length;
    expect(con("ubicacion")).toBeGreaterThanOrEqual(3);
    expect(con("descripcion")).toBeGreaterThanOrEqual(3);
    expect(con("participantes")).toBeGreaterThanOrEqual(2);
    expect(con("calendarId")).toBeGreaterThanOrEqual(3);
    for (const e of l) {
      expect(e.ficticio).toBe(true);
      expect(e.titulo.startsWith("[F] ")).toBe(true);
      if (e.calendarId) expect(e.calendarId).not.toContain("@"); // no son correos
    }
  });
  test("ficticiosParaRango junta las semanas del rango con ids únicos (id~lunes) y valida la lista", () => {
    const l = ficticiosParaRango("2026-11-14", 3) as Ev[]; // sáb 14 – lun 16: dos semanas
    expect(l.length).toBe(2 * ficticiosParaSemana(HOY).length);
    expect(new Set(l.map((e) => e.id)).size).toBe(l.length);
    expect(l.map((e) => e.id)).toContain("g-yoga~2026-11-09");
    expect(l.map((e) => e.id)).toContain("g-yoga~2026-11-16");
    expect(() => validarLista(l)).not.toThrow();
    expect(ficticiosParaRango(HOY, 1).length).toBe(ficticiosParaSemana(HOY).length);
  });
});

describe("detalle de evento (modelo)", () => {
  const l = ficticiosParaRango(HOY, 7);
  test("expone el evento completo: título, fecha ES, horas, duración, lugar, categoría, notas, participantes", () => {
    const d = detalleEvento(l, "g-equipo~2026-11-09")!;
    expect(d).toMatchObject({
      titulo: "[F] Reunión de equipo",
      categoria: "despacho", // Fase 5 «calendarios reales»: color y nombre del calendario
      nombreCategoria: "Despacho",
      fecha: ["lunes 9 de noviembre de 2026"],
      horario: "11:00 – 12:00",
      duracion: "1 h",
      ubicacion: "Sala 2, edificio imaginario",
      participantes: ["Ana Ficticia", "Luis Inventado", "Marta Personaje"],
      calendario: "Calendario: ficticio-trabajo",
    });
    expect(d.descripcionLineas.join(" ")).toBe("Revisar avances de la semana y repartir tareas. Traer el informe impreso (ficticio).");
    for (const ln of [...d.descripcionLineas, ...d.participantesLineas]) expect(ln.length).toBeLessThanOrEqual(CAR.detalleCuerpo);
  });
  test("todo el día de varios días, de madrugada al día siguiente, sin campos opcionales e id desconocido", () => {
    expect(detalleEvento(l, "g-excursion~2026-11-09")).toMatchObject({
      fecha: ["Desde el viernes 13 de noviembre de 2026", "hasta el sábado 14 de noviembre de 2026"], horario: "Todo el día", duracion: "2 días",
    });
    expect(detalleEvento(l, "g-trasnoche~2026-11-09")).toMatchObject({
      fecha: ["domingo 15 de noviembre de 2026"], horario: "23:00 – 01:30 (día siguiente)", duracion: "2 h 30 min", ubicacion: "", descripcionLineas: [], participantesLineas: [], calendario: "",
    });
    expect(detalleEvento(l, "g-pan~2026-11-09")).toMatchObject({ duracion: "30 min" });
    expect(detalleEvento(l, "no-existe")).toBeNull();
    expect([45, 60, 90, 1440, 4320].map(duracionTexto)).toEqual(["45 min", "1 h", "1 h 30 min", "1 día", "3 días"]);
  });
  test("las filas del panel de hoy y las tarjetas de las columnas llevan el id que el detalle sabe abrir", () => {
    const v = escritorio(LUNES_9);
    const ids = [...v.hoyPanel.items.map((i) => i.id), ...v.columnas.flatMap((c) => c.items.map((i) => i.id))];
    expect(ids.length).toBeGreaterThan(5);
    // Fase 4l: como la app (detalle de la lista de la vista o, si no está, de la de hoy).
    const todas = [...ficticiosParaRango(HOY, DIAS_CONSULTA), ...ficticiosParaRango(claveInicio(HOY, -1), 2)];
    for (const id of ids) expect(detalleEvento(todas, id)?.id).toBe(id);
  });
});

describe("panel del DÍA ACTUAL (Fase 4l; sustituye a los 3 días siguientes)", () => {
  test("sigue a la fecha del dispositivo, no a la vista: igual con la vista en cualquier día", () => {
    const base = escritorio(LUNES_9).hoyPanel;
    expect([base.clave, base.titulo, base.vacio, base.total]).toEqual([HOY, "Hoy, lunes 9 de noviembre", "", 4]);
    expect(base.items.map((i) => [i.hora, i.linea])).toEqual([["…", "Película de trasnoche"], ["07:00", "Yoga en el parque"], ["09:30", "Comprar pan de yuca"], ["11:00", "Reunión de equipo"]]);
    for (let d = -9; d <= 9; d++) expect(escritorio(LUNES_9, d).hoyPanel).toEqual(base);
    // Filas de 33 px cada 37 (mismo apilado que la 4k); 4 filas caben en el viewport de 250.
    expect(base.items.map((i) => [i.top, i.alto])).toEqual([[0, 33], [37, 33], [74, 33], [111, 33]]);
    expect(base.contenido).toBe(4 * 37 - 4);
  });
  test("títulos con cruces de mes y de año (sin año: siempre es hoy) y el más largo cabe en 296 px", () => {
    expect(tituloHoy("2026-12-31")).toBe("Hoy, jueves 31 de diciembre");
    expect(tituloHoy("2027-01-01")).toBe("Hoy, viernes 1 de enero");
    expect(tituloHoy("2028-02-29")).toBe("Hoy, martes 29 de febrero"); // bisiesto
    expect(tituloHoy("2026-09-30")).toBe("Hoy, miércoles 30 de septiembre"); // el peor caso: 31 car.
    expect("Hoy, miércoles 30 de septiembre".length * 0.55 * 16).toBeLessThanOrEqual(DISENO_ESCRITORIO.panelAncho - 32);
  });
  test("0 eventos → «Sin eventos hoy»; lista que no cubre hoy → «Toca Hoy…» (nunca un falso «Sin eventos hoy»)", () => {
    expect(panelHoy([], HOY)).toMatchObject({ vacio: "Sin eventos hoy", total: 0, items: [], contenido: 0 });
    const fuera = panelHoy(ficticiosParaRango(HOY, 1), HOY, false);
    expect(fuera).toMatchObject({ vacio: "Toca Hoy para ver los eventos de hoy", total: 0, items: [] });
  });
  test("filas de UNA línea dentro del ancho (208 px; 260 sin hora) para cualquier día", () => {
    expect([CAR.hoy, CAR.hoyTodoDia]).toEqual([27, 33]);
    for (let d = -30; d <= 30; d++) {
      const hoy = claveInicio(HOY, d);
      const ph = panelHoy(ficticiosParaRango(hoy, 1), hoy);
      expect(ph.items.length).toBe(ph.total);
      for (const it of ph.items) expect(it.linea.length).toBeLessThanOrEqual(it.todoElDia ? CAR.hoyTodoDia : CAR.hoy);
    }
  });
});

describe("mes fijo del panel (modelo, Fase 4j)", () => {
  const nov = { anio: 2026, mes: 11 };
  const mesNov = () => modeloMes(HOY, nov, ficticiosParaRango(cuadriculaMes(2026, 11).inicio, 42), HOY);
  test("cuadrícula L–D de 6 semanas que empieza en lunes; solo los días del mes llevan número", () => {
    const m = mesNov();
    expect(m.titulo).toBe("Noviembre 2026");
    expect(m.iniciales).toEqual(["L", "M", "X", "J", "V", "S", "D"]);
    expect(m.semanas.length).toBe(6);
    for (const s of m.semanas) expect(s.dias.length).toBe(7);
    expect(cuadriculaMes(2026, 11).inicio).toBe("2026-10-26"); // el 1 de noviembre de 2026 es domingo
    const numeros = m.semanas.flatMap((s) => s.dias).filter((c) => c.delMes).map((c) => c.numero);
    expect(numeros).toEqual(Array.from({ length: 30 }, (_, i) => String(i + 1)));
    expect(m.semanas[0]!.dias.slice(0, 6).every((c) => !c.delMes && c.numero === "" && c.punto === "")).toBe(true);
  });
  test("hoy resaltado (una sola celda), los 3 días visibles marcados y punto en días con eventos", () => {
    const celdas = mesNov().semanas.flatMap((s) => s.dias);
    expect(celdas.filter((c) => c.esHoy).map((c) => c.clave)).toEqual([HOY]);
    expect(celdas.filter((c) => c.enVista).map((c) => c.clave)).toEqual(["2026-11-09", "2026-11-10", "2026-11-11"]);
    for (const c of celdas.filter((x) => x.delMes)) expect(c.punto).not.toBe(""); // los ficticios llenan todos los días
    const vacio = modeloMes(HOY, nov, [], HOY).semanas.flatMap((s) => s.dias);
    expect(vacio.every((c) => c.punto === "")).toBe(true);
    // Vista que cruza de mes: en noviembre solo se marca el 30; en diciembre, el 1 y el 2. Hoy no está en diciembre.
    const en = (m: { anio: number; mes: number }) => modeloMes(HOY, m, [], "2026-11-30").semanas.flatMap((s) => s.dias).filter((c) => c.enVista).map((c) => c.clave);
    expect(en(nov)).toEqual(["2026-11-30"]);
    expect(en({ anio: 2026, mes: 12 })).toEqual(["2026-12-01", "2026-12-02"]);
    expect(modeloMes(HOY, { anio: 2026, mes: 12 }, [], "2026-11-30").semanas.flatMap((s) => s.dias).some((c) => c.esHoy)).toBe(false);
    expect(CLASES.celdaCirculoHoy).toMatch(/w-\[28\] h-\[28\] rounded-full .*bg-\[#C2410C\]/);
  });
  test("punto: categoría dominante, o neutro («varios») si empatan", () => {
    const l = ficticiosParaSemana(HOY);
    expect(puntoDelDia(l, "2026-11-09")).toBe("personal"); // yoga + pan (personal) vs equipo (trabajo)
    expect(puntoDelDia(l, "2026-11-10")).toBe("varios"); // audiencia vs reunión de vecinos
    expect(puntoDelDia(l, "2026-11-12")).toBe("varios"); // taller (clases) vs informe (trabajo)
    expect(puntoDelDia([], "2026-11-12")).toBe("");
    for (const k of ORDEN_CATEGORIAS) expect(CATEGORIAS_TEMA[k].punto).toContain(`bg-[${CATEGORIAS_TEMA[k].colores.barra}]`);
  });
  test("mes mostrado = mes del primer día visible + desfase de « »; meses vecinos a través del año", () => {
    expect(moverMes({ anio: 2026, mes: 12 }, 1)).toEqual({ anio: 2027, mes: 1 });
    expect(moverMes({ anio: 2027, mes: 1 }, -1)).toEqual({ anio: 2026, mes: 12 });
    expect(moverMes(nov, 14)).toEqual({ anio: 2028, mes: 1 });
    expect(mesDe("2026-11-30")).toEqual(nov);
    expect(valorMes(nov)).toBe(202611);
    expect(mesMostrado(HOY, 0, 0)).toEqual(nov);
    expect(mesMostrado(HOY, 21, 0)).toEqual(nov); // 30 nov – 2 dic: manda el PRIMER día visible
    expect(mesMostrado(HOY, 24, 0)).toEqual({ anio: 2026, mes: 12 });
    expect(mesMostrado(HOY, 0, -11)).toEqual({ anio: 2025, mes: 12 });
    expect(mesMostrado("2026-12-30", 3, 0)).toEqual({ anio: 2027, mes: 1 });
    expect(LIMITE_MESES).toBe(120);
  });
  test("presupuesto del panel izquierdo: 296 × 624 útiles; mes 292 + 8 + día actual 298 + 8 + zona ≤ 624", () => {
    const D = DISENO_ESCRITORIO;
    const util = { w: D.panelAncho - 32, h: D.cuerpoAlto - 32 };
    expect(CLASES.panel).toContain("p-4");
    expect(7 * ancho(CLASES.celda)).toBeLessThanOrEqual(util.w);
    expect([ancho(CLASES.celda), alto(CLASES.celda)]).toEqual([D.celdaMesAncho, D.celdaMesAlto]);
    for (const c of [CLASES.celdaVista, CLASES.celdaVacia]) expect([ancho(c), alto(c)]).toEqual([D.celdaMesAncho, D.celdaMesAlto]);
    expect(ancho(CLASES.mesInicialCaja)).toBe(D.celdaMesAncho);
    const mes = alto(CLASES.mesCabecera) + alto(CLASES.mesInicialCaja) + 6 * alto(CLASES.celda);
    expect(mes).toBe(alto(CLASES.mesPanel));
    expect(mes).toBe(292);
    const fila = alto(CATEGORIAS_TEMA.trabajo.fila);
    // Fase 4l: título 22 + 4 (gap-1) + lista 250 + 4 + pista 18 = 298 (el hueco de los antiguos días siguientes).
    const D2 = DISENO_ESCRITORIO;
    const hoy = alto(CLASES.hoyTitulo) + 4 + alto(CLASES.hoyLista) + 4 + alto(CLASES.hoyPista);
    expect(CLASES.hoyPanel).toContain("gap-1");
    expect([alto(CLASES.hoyTitulo), alto(CLASES.hoyLista), alto(CLASES.hoyPista)]).toEqual([D2.hoyCabecera, D2.hoyLista, D2.hoyPista]);
    expect(hoy).toBe(alto(CLASES.hoyPanel));
    expect(hoy).toBe(D2.hoyPanel);
    expect(hoy).toBe(298);
    expect(D2.hoyFila).toBe(fila);
    const total = mes + 8 + alto(CLASES.hoyPanel) + 8 + linea(CLASES.panelZona);
    expect(total).toBeLessThanOrEqual(util.h);
    expect(total).toBe(621);
    // Nada se recorta: cada texto cabe en el alto de su caja.
    expect(linea(CLASES.celdaNumero)).toBeLessThanOrEqual(alto(CLASES.celdaCirculo));
    expect(alto(CLASES.celdaCirculo) + 4 + 6).toBeLessThanOrEqual(alto(CLASES.celda));
    expect(linea(CLASES.mesInicial)).toBeLessThanOrEqual(alto(CLASES.mesInicialCaja));
    expect(linea(CLASES.hoyTitulo)).toBeLessThanOrEqual(alto(CLASES.hoyTitulo));
    expect(linea(CLASES.hoyPista)).toBeLessThanOrEqual(alto(CLASES.hoyPista));
    expect(linea(CLASES.hoyVacioTexto) + 8).toBeLessThanOrEqual(alto(CLASES.hoyVacio));
    expect(linea(CLASES.mesTitulo)).toBeLessThanOrEqual(alto(CLASES.mesCabecera));
    for (const k of ORDEN_CATEGORIAS) {
      const t = CATEGORIAS_TEMA[k];
      expect([alto(t.fila), alto(t.filaTodoDia)]).toEqual([fila, fila]);
      expect(linea(t.filaTexto)).toBeLessThanOrEqual(fila);
      expect(alto(t.filaBarra)).toBeLessThanOrEqual(fila);
    }
    // Controles de navegación del mes ≥ 44; el título «Septiembre 2026» cabe entre « y ».
    expect([ancho(CLASES.mesBoton), alto(CLASES.mesBoton)]).toEqual([44, 44]);
    expect("Septiembre 2026".length * 0.55 * 20 * 1.05).toBeLessThanOrEqual(util.w - 2 * 44 - 2 * 8);
  });
});

describe("tema del detalle flotante y del panel (subset GLES1)", () => {
  test("capa absolute inset-0 z-alto; velo de color sólido OPACO (sin alfa ni opacity-*); detalle con borde terracota", () => {
    expect(CLASES.capa).toMatch(/\babsolute\b.*\binset-0\b.*\bz-50\b/);
    expect(CLASES.velo).toMatch(/\babsolute\b.*\binset-0\b/);
    expect(CLASES.velo).toMatch(/bg-\[#[0-9A-F]{6}\]/); // 6 dígitos: opaco
    expect(CLASES.velo).not.toMatch(/bg-\[#[0-9A-F]{8}\]|opacity-/);
    expect(CLASES.detalle).toMatch(/rounded-xl border-2 border-\[#C2410C\]/);
    for (const b of [CLASES.cerrar, CLASES.mesBoton, CLASES.celda, CLASES.celdaVista]) expect(b).toMatch(/active:bg-\[#[0-9A-F]{6}\]/);
    // El selector mensual flotante ya no existe (Fase 4j).
    for (const viejo of ["mes", "mesAyuda", "iconoMes", "iconoMesBarra"]) expect(Object.keys(CLASES)).not.toContain(viejo);
  });
  test("toda tarjeta de evento tiene estado pulsado visible (active:) y la app las hace focusable + onPress", () => {
    for (const k of ORDEN_CATEGORIAS) {
      const t = CATEGORIAS_TEMA[k];
      for (const c of [t.fila, t.filaTodoDia, t.tarjetaColumna, t.tarjetaColumnaTodoDia]) expect(c).toMatch(/active:bg-\[#[0-9A-F]{6}\]/);
    }
    const app = readFileSync(resolve(RAIZ, "app/calendario/app.tsx"), "utf8");
    expect(app.match(/focusable\s+onPress=\{\(\) => p\.abrir\(it\.id\)\}/g)?.length).toBe(2); // Fase 4k: Columna y DiaSiguienteLista; Fase 4l: Columna y PanelDelDia
    expect(app.match(/class=\{C\.velo\} focusable onPress=\{cerrarEvento\}/g)?.length).toBe(1);
    // Un solo panel flotante: una única señal, y ya sin tipo "mes".
    expect(app.match(/createSignal<Flotante>/g)?.length).toBe(1);
    for (const muerto of ["abrirMes", "cerrarMes", "moverSelector", "CapaMes", "VeloMes", "SelectorMes", "AbrirMes", "pildoraMes", 'tipo: "mes"', "mesAbrir", "mesCerrar"]) expect(app).not.toContain(muerto);
    expect(Object.keys(ACCIONES_PANEL)).toEqual(["eventoAbrir", "eventoCerrar", "mesElegir", "mesAnterior", "mesSiguiente"]);
  });
});

describe("toques sobre el bundle compilado: detalle, panel de hoy y mes fijo (arnés; sin iPad)", () => {
  const arnes = prepararArnes();
  const ultima = (p: { acciones: [string, number][] }) => p.acciones.at(-1);
  /** Título del mes fijo: el texto que sigue al botón «. */
  const tituloMes = (textos: string[]) => textos[textos.indexOf("«") + 1];

  test("vista inicial: hora en la cabecera, mes fijo, panel de hoy; ni «Mes» ni reloj en el panel", () => {
    const s = arnes(LUNES_9, []);
    const t = s.textosIniciales;
    expect(t.slice(0, 7)).toEqual(["Noviembre 2026", "9–11 de noviembre", "Semana 46 · Estos 3 días", "« Anterior", "Hoy", "Siguiente »", "10:00"]);
    expect(tituloMes(t)).toBe("Noviembre 2026");
    for (const l of ["L", "M", "X", "J", "V", "S", "D", "Hoy, lunes 9 de noviembre", "Comprar pan de yuca", "Hora de Ecuador (Guayaquil, UTC−5)"]) expect(t).toContain(l);
    for (const no of ["Mes", "Toca un día: la vista empezará en él", "lunes 9 de noviembre de 2026", "9 de noviembre de 2026"]) expect(t).not.toContain(no);
    // El mes va ANTES del panel de hoy y ambos antes de las columnas; ya no hay días siguientes (Fase 4l).
    expect(t.indexOf("«")).toBeLessThan(t.indexOf("Hoy, lunes 9 de noviembre"));
    expect(t.indexOf("Hoy, lunes 9 de noviembre")).toBeLessThan(t.indexOf("Lunes"));
    for (const no of ["Jueves 12 nov", "Sin eventos hoy"]) expect(t).not.toContain(no);
    // Presupuesto GLES1: el mes fijo, siempre montado, suma ~180 nodos a la vista base de la 4i.
    expect(s.nodos).toBeLessThanOrEqual(420); // mismo tope que el selector abierto de la 4i (377 hoy)
  }, 60000);

  test("fila del panel de HOY → abre el MISMO detalle; × lo cierra y vuelve a la vista base", () => {
    const s = arnes(LUNES_9, ["Comprar pan de yuca", "×"]);
    const [abrir, cerrar] = s.pasos;
    expect(ultima(abrir!)).toEqual(["evento.abrir", 1]);
    for (const t of ["[F] Comprar pan de yuca", "Fecha", "lunes 9 de noviembre de 2026", "Hora", "Duración", "Toca fuera para cerrar", "×"]) expect(abrir!.textos).toContain(t);
    expect(ultima(cerrar!)).toEqual(["evento.cerrar", 0]);
    expect(cerrar!.textos).toEqual(s.textosIniciales);
  }, 60000);

  test("tarjeta de una COLUMNA → detalle con todos los datos; tocar dentro no lo cierra; tocar fuera (velo) sí", () => {
    const s = arnes(LUNES_9, ["Reunión de equipo", "^[F] Reunión de equipo", "Duración", "Toca fuera para cerrar"]);
    const [abrir, titulo, rotulo, fuera] = s.pasos;
    expect(ultima(abrir!)).toEqual(["evento.abrir", 1]);
    expect(abrir!.nodos).toBeLessThanOrEqual(460); // Fase 4j: base (~380, con el mes fijo) + detalle (~60); en la 4i, 231
    for (const t of ["Despacho", "[F] Reunión de equipo", "Fecha", "lunes 9 de noviembre de 2026", "Hora", "11:00 – 12:00", "Duración", "1 h", "Lugar", "Sala 2, edificio imaginario", "Notas", "Participantes", "Ana Ficticia, Luis Inventado, Marta Personaje", "Calendario: ficticio-trabajo"]) {
      expect(abrir!.textos).toContain(t);
    }
    for (const p of [titulo!, rotulo!]) {
      expect(p.acciones.length).toBe(1); // ninguna acción nueva
      expect(p.textos).toContain("Duración"); // sigue abierto
    }
    expect(ultima(fuera!)).toEqual(["evento.cerrar", 0]);
    expect(fuera!.textos).toEqual(s.textosIniciales);
  }, 60000);

  test("« » hojean el mes sin mover la vista de 3 días; el año cambia en enero", () => {
    const s = arnes(LUNES_9, ["»", "»", "«"]);
    expect(s.pasos.map((p) => tituloMes(p.textos))).toEqual(["Diciembre 2026", "Enero 2027", "Diciembre 2026"]);
    expect(s.pasos.map(ultima)).toEqual([["calendario.mes_siguiente", 202612], ["calendario.mes_siguiente", 202701], ["calendario.mes_anterior", 202612]]);
    for (const p of s.pasos) expect([p.titulo, p.relativa]).toEqual(["Noviembre 2026 | 9–11 de noviembre", "Semana 46 · Estos 3 días"]);
    for (const p of s.pasos) expect(p.textos).toContain("Hoy, lunes 9 de noviembre"); // el panel de hoy tampoco se mueve
  }, 60000);

  test("tocar un día hace EMPEZAR la vista en él (el mes no salta); en otro mes también; Hoy vuelve", () => {
    const s = arnes(LUNES_9, ["^20", "»", "^4", "Hoy"]);
    expect(ultima(s.pasos[0]!)).toEqual(["calendario.elegir", 11]);
    expect([s.pasos[0]!.titulo, s.pasos[0]!.relativa]).toEqual(["Noviembre 2026 | 20–22 de noviembre", "Semana 47 · Dentro de 11 días"]);
    expect(tituloMes(s.pasos[0]!.textos)).toBe("Noviembre 2026");
    expect(s.pasos[0]!.textos).toContain("Hoy, lunes 9 de noviembre"); // Fase 4l: el panel sigue en hoy
    expect(tituloMes(s.pasos[1]!.textos)).toBe("Diciembre 2026");
    expect(ultima(s.pasos[2]!)).toEqual(["calendario.elegir", 25]);
    expect(s.pasos[2]!.titulo).toBe("Diciembre 2026 | 4–6 de diciembre");
    expect(tituloMes(s.pasos[2]!.textos)).toBe("Diciembre 2026");
    expect(ultima(s.pasos[3]!)).toEqual(["dias.hoy", 0]);
    expect(s.pasos[3]!.titulo).toBe("Noviembre 2026 | 9–11 de noviembre");
    expect(tituloMes(s.pasos[3]!.textos)).toBe("Noviembre 2026");
    expect(s.pasos[3]!.textos).toEqual(s.textosIniciales.map((x) => x)); // vuelve exactamente a la vista base
  }, 60000);

  test("sincronía con Anterior / Hoy / Siguiente: el mes sigue al PRIMER día visible y anula el hojeo", () => {
    const s = arnes(LUNES_9, [...Array(8).fill("Siguiente »"), "«", "« Anterior", "»", "»", "Hoy"]);
    const p = s.pasos;
    expect(p[7]!.titulo).toBe("Diciembre 2026 | 3–5 de diciembre");
    expect(tituloMes(p[6]!.textos)).toBe("Noviembre 2026"); // 30 nov – 2 dic: manda el 30
    expect(tituloMes(p[7]!.textos)).toBe("Diciembre 2026");
    expect(p[7]!.textos).toContain("Hoy, lunes 9 de noviembre"); // Fase 4l: con la vista en diciembre
    expect(tituloMes(p[8]!.textos)).toBe("Noviembre 2026"); // « hojea…
    expect(p[8]!.titulo).toBe("Diciembre 2026 | 3–5 de diciembre"); // …sin mover la vista
    expect(p[9]!.titulo).toBe("Noviembre 2026 | 30 nov – 2 dic");
    expect(tituloMes(p[9]!.textos)).toBe("Noviembre 2026"); // Anterior: desfase a 0 → mes del 30 nov
    expect(tituloMes(p[11]!.textos)).toBe("Enero 2027");
    expect(ultima(p[12]!)).toEqual(["dias.hoy", 0]);
    expect(tituloMes(p[12]!.textos)).toBe("Noviembre 2026");
    expect(p[12]!.textos).toEqual(s.textosIniciales);
  }, 60000);
});
