// Modelo de vista del ESCRITORIO (Fase 4i; rediseño Fase 4j, 2026-11-09). Puro: no depende de PocketJS.
// Sustituye en la app a la vista semanal (modelo.js, que se conserva para sus pruebas):
//   - hora HH:MM del reloj de pared (America/Guayaquil) para la CABECERA (Fase 4j: ya no hay reloj en el panel);
//   - vista principal de 3 días (el día de inicio y los dos siguientes);
//   - panel izquierdo: el mes fijo y, debajo, el DÍA ACTUAL (Fase 4l; en la 4j/4k eran los 3 días siguientes);
//   - detalle de un evento (panel flotante) con todos sus campos, sin truncar el modelo;
//   - mes L–D siempre visible (Fase 4j; antes, selector flotante) con hoy, los 3 días visibles y un punto por día.
// Fase 4k (2026-11-10): las listas ya NO se recortan («+N más» era el único acceso). Columnas, panel de hoy y
// cuerpo del detalle exponen TODO, con `top`/`alto` por ítem para el desplazamiento vertical
// (src/ui/desplazamiento.js; contrato de upstream framework/src/virtual-list.ts).
// Límites de texto con la misma estimación de 0,55 em por carácter que modelo.js. Altos de línea: los del atlas
// horneado (LINEA).
import { claveCivilDe, numeroDeClave, claveDeNumero, numeroDia, diaSemanaDeNumero, fechaDeNumero, semanaISO, MIN } from "../core/civil.js";
import { agendaDias, agendaTresDias, eventosDelDia, calendarioDe } from "../core/eventos.js";
import { DIAS, MESES, TEXTOS, INICIALES_DIAS, mayuscula, horaCorta, fechaCompleta, rangoDias, mesAnioDias, mesAnio, duracionTexto } from "../core/es.js";
import { envolver, maxCaracteres } from "./escena.js";
import { apilar } from "./desplazamiento.js";
import { claveInicio, textoRelativo } from "./navegacion.js";

export const DISENO_ESCRITORIO = {
  ancho: 1024,
  alto: 768,
  densidad: 1,
  cabeceraAlto: 80, // Fase 4j: la hora text-5xl (65 px de línea) vive en la cabecera
  pieAlto: 32,
  panelAncho: 328,
  columnaAncho: 232, // 328 + 3 * 232 = 1024
  columnas: 3,
  cuerpoAlto: 656, // 80 + 656 + 32 = 768
  // Fase 4k: viewports de desplazamiento (esquema en Resultado.md, «Scroll vertical Fase 4k»).
  columnaCabecera: 60,
  columnaLista: 560, // 656 − 60 − 8 − 8 − pista 20
  columnaPista: 20,
  columnaHueco: 8, // separación entre tarjetas
  // Fase 4l: panel del día actual, 298 px = título 22 + 4 + lista 250 + 4 + pista 18.
  hoyPanel: 298,
  hoyCabecera: 22,
  hoyLista: 250,
  hoyPista: 18,
  hoyFila: 33,
  hoyHueco: 4, // paso 37: se ven 6 filas y media
  pulgarHueco: 8, // columnas, panel de hoy y detalle: el lienzo deja este margen derecho al pulgar de 4 px
  // Fase 4l: deslizamiento horizontal del mes fijo.
  mesUmbral: 40, // |dx| > 40 y |dx| > |dy| al soltar → ±1 mes
  detalleCuerpoMax: 520, // 48 + 44 + 12 + 520 = 624 ≤ 768 − 2 × 72
  detalleCabecera: 44,
  detalleAncho: 600,
  celdaMesAncho: 42, // 7 × 42 = 294 ≤ 328 − p-4 (32)
  celdaMesAlto: 38,
};

// Fase 5 «calendarios reales»: el color y el nombre del detalle son los del CALENDARIO (utm, despacho, personal).
const NOMBRES_CATEGORIA = { utm: "UTM", despacho: "Despacho", personal: "Personal" };

// Fila del panel de hoy (Fase 4l): 328 − p-4 (32) − pulgar 8 − px-2 (16) − barra 4 − gap 8 − hora 44 − gap 8 = 208 px
// a text-sm (14 px) → 27 car.; sin hora (todo el día) 208 + 52 = 260 px → 33 car. Una sola línea.
// Columna: 232 − px-2 (16) − pulgar 8 − p-2 (16) − barra 4 − gap 8 = 180 px a text-base (16 px) → 20 car.
// Detalle: 600 − p-6 (48) − pulgar 8 = 544 px: título a text-2xl (24 px) → 41 car. Valores junto a un rótulo de
// 104 px + 12: 428 px a text-base (16 px) → 48 car.; a text-lg (18 px) → 43 car.
export const CAR = {
  hoy: maxCaracteres(208, 14),
  hoyTodoDia: maxCaracteres(260, 14),
  columna: maxCaracteres(180, 16),
  detalleTitulo: maxCaracteres(544, 24),
  detalleCuerpo: maxCaracteres(428, 16),
  detalleValor: maxCaracteres(428, 18),
};

/** Alto de línea (px) de cada ranura del atlas que usa el escritorio (celdas que imprime `pocket compile`). */
export const LINEA = { xs: 15, sm: 18, base: 20, lg: 22, "2xl": 29 };

/** Tarjeta de columna: p-2 (16) + hora text-sm (18) + n líneas de título a text-base (20). */
export const altoTarjeta = (lineas) => 16 + LINEA.sm + LINEA.base * lineas;

/** Sin límite práctico de líneas (envolver exige un número). */
const SIN_LIMITE = 1e6;

function etiquetaHora(it) {
  if (it.todoElDia) return TEXTOS.todoElDia;
  return (it.continuaAntes ? "… " : "") + horaCorta(it.desdeMs) + "–" + horaCorta(it.hastaMs) + (it.continuaDespues ? " …" : "");
}

const sinMarca = (t) => t.replace(/^\[F\] /, "");

/** Título del panel de hoy (Fase 4l): «Hoy, miércoles 11 de noviembre». */
export function tituloHoy(hoy) {
  const n = numeroDeClave(hoy);
  const f = fechaDeNumero(n);
  return TEXTOS.hoy + ", " + DIAS[diaSemanaDeNumero(n) - 1] + " " + f.dia + " de " + MESES[f.mes - 1];
}

/**
 * Panel izquierdo (Fase 4l): el DÍA ACTUAL según la fecha del dispositivo, sin importar a qué días haya
 * navegado la vista. TODAS las filas (33 px, una línea), apiladas cada 37 px; el viewport de 250 px enseña
 * seis y media y el resto se alcanza desplazando (contrato Fase 4k).
 * @param {Array} eventos lista validada que cubre hoy
 * @param {string} hoy clave civil de hoy
 * @param {boolean} [cubierto] false si la lista cargada NO cubre hoy (la vista navegó más allá de la
 *   ventana de 120 días): entonces no se afirma «Sin eventos hoy».
 */
export function panelHoy(eventos, hoy, cubierto = true) {
  const D = DISENO_ESCRITORIO;
  const d = agendaDias(cubierto ? eventos : [], hoy, 1)[0];
  const pila = apilar(d.items.map(() => D.hoyFila), D.hoyHueco);
  return {
    clave: hoy,
    titulo: tituloHoy(hoy),
    vacio: !cubierto ? TEXTOS.hoyFuera : d.items.length === 0 ? TEXTOS.sinEventosHoy : "",
    total: d.items.length,
    contenido: pila.contenido,
    items: d.items.map((it, i) => ({
      id: it.evento.id,
      todoElDia: it.todoElDia,
      categoria: calendarioDe(it.evento),
      hora: it.todoElDia ? "" : it.continuaAntes ? "…" : horaCorta(it.desdeMs),
      linea: envolver(sinMarca(it.evento.titulo), it.todoElDia ? CAR.hoyTodoDia : CAR.hoy, 1)[0] || "",
      top: pila.tops[i],
      alto: D.hoyFila,
    })),
  };
}

function etiquetaColumna(clave, hoy) {
  const d = numeroDeClave(clave) - numeroDeClave(hoy);
  if (d === 0) return TEXTOS.hoy;
  if (d === 1) return TEXTOS.manana;
  if (d === -1) return "Ayer";
  return MESES[fechaDeNumero(numeroDeClave(clave)).mes - 1];
}

/**
 * @param {number} ms instante del reloj de pared (UTC ms)
 * @param {Array} eventos UNA lista validada (remota o ficticia, nunca mezcladas) que cubre los 3 días
 *   visibles: [inicio, inicio + 3)
 * @param {number} [dias] desplazamiento del primer día visible respecto de hoy
 * @param {Array} [eventosHoy] lista (de la MISMA fuente) que cubre hoy, para el panel del día actual (Fase 4l)
 * @param {boolean} [hoyCubierto] false si esa lista no cubre hoy (ver panelHoy)
 */
export function modeloEscritorio(ms, eventos, dias = 0, eventosHoy = eventos, hoyCubierto = true) {
  const hoy = claveCivilDe(ms);
  const inicio = claveInicio(hoy, dias);
  const agenda = agendaTresDias(eventos, inicio);
  const claves = agenda.map((d) => d.clave);
  return {
    hoy,
    dias,
    relativa: textoRelativo(dias),
    mesAnio: mesAnioDias(claves),
    rango: rangoDias(claves),
    diasTexto: TEXTOS.semana + " " + semanaISO(claves[0]).semana + " · " + textoRelativo(dias),
    hora: horaCorta(ms),
    hoyPanel: panelHoy(eventosHoy, hoy, hoyCubierto),
    columnas: agenda.map((d) => {
      const n = numeroDeClave(d.clave);
      // Fase 4k: TODAS las tarjetas (antes, 6 + «+N más»). El título se queda en 2 líneas por tarjeta
      // (completo en el detalle); ninguna tarjeta se esconde.
      const lineas = d.items.map((it) => envolver(sinMarca(it.evento.titulo), CAR.columna, 2));
      const pila = apilar(lineas.map((l) => altoTarjeta(l.length)), DISENO_ESCRITORIO.columnaHueco);
      return {
        clave: d.clave,
        diaNombre: mayuscula(DIAS[diaSemanaDeNumero(n) - 1]),
        numero: "" + fechaDeNumero(n).dia,
        etiqueta: etiquetaColumna(d.clave, hoy),
        esHoy: d.clave === hoy,
        total: d.items.length,
        contenido: pila.contenido,
        items: d.items.map((it, i) => ({
          id: it.evento.id,
          todoElDia: it.todoElDia,
          categoria: calendarioDe(it.evento),
          etiqueta: etiquetaHora(it),
          lineas: lineas[i],
          top: pila.tops[i],
          alto: altoTarjeta(lineas[i].length),
        })),
      };
    }),
    aviso: TEXTOS.aviso,
    zona: TEXTOS.zona,
  };
}

/** Clave civil del último día que ocupa un evento de todo el día ([inicio, finExclusivo)). */
const ultimoDia = (e) => claveDeNumero(numeroDeClave(e.finExclusivo) - 1);

/**
 * Detalle de un evento para el panel flotante. Expone el evento COMPLETO (título entero, todos los
 * campos opcionales), no las líneas truncadas de las tarjetas. `null` si el id no está en la lista.
 */
export function detalleEvento(eventos, id) {
  const e = eventos.find((x) => x.id === id);
  if (!e) return null;
  const categoria = calendarioDe(e);
  let fecha, horario, minutos;
  if (e.todoElDia) {
    const dias = numeroDeClave(e.finExclusivo) - numeroDeClave(e.inicio);
    fecha = dias === 1 ? [fechaCompleta(e.inicio)] : ["Desde el " + fechaCompleta(e.inicio), "hasta el " + fechaCompleta(ultimoDia(e))];
    horario = TEXTOS.todoElDia;
    minutos = dias * 1440;
  } else {
    const a = claveCivilDe(e.inicioMs);
    const ultimo = claveCivilDe(e.finMs - 1);
    const saltos = numeroDeClave(ultimo) - numeroDeClave(a);
    fecha = [fechaCompleta(a)];
    horario = horaCorta(e.inicioMs) + " – " + horaCorta(e.finMs) + (saltos === 1 ? " (día siguiente)" : saltos > 1 ? " (+" + saltos + " días)" : "");
    minutos = Math.round((e.finMs - e.inicioMs) / MIN);
  }
  const participantes = e.participantes || [];
  const d = {
    id: e.id,
    titulo: e.titulo,
    // Fase 4k: nada se recorta para caber; el cuerpo del detalle se desplaza.
    tituloLineas: envolver(e.titulo, CAR.detalleTitulo, SIN_LIMITE),
    categoria,
    nombreCategoria: NOMBRES_CATEGORIA[categoria],
    fecha,
    horario,
    duracion: duracionTexto(minutos),
    ubicacion: e.ubicacion || "",
    ubicacionLineas: e.ubicacion ? envolver(e.ubicacion, CAR.detalleValor, SIN_LIMITE) : [],
    descripcionLineas: e.descripcion ? envolver(e.descripcion, CAR.detalleCuerpo, SIN_LIMITE) : [],
    participantes,
    participantesLineas: participantes.length ? envolver(participantes.join(", "), CAR.detalleCuerpo, SIN_LIMITE) : [],
    calendario: e.calendarId ? "Calendario: " + e.calendarId : "",
  };
  const cuerpo = renglonesDetalle(d);
  return Object.assign(d, cuerpo, { altoCuerpo: Math.min(cuerpo.contenido, DISENO_ESCRITORIO.detalleCuerpoMax) });
}

/**
 * Cuerpo del detalle como renglones posicionados (Fase 4k): cada línea de texto es un ítem con `top`, `alto`,
 * `x` y `tipo` (titulo | rotulo | valor | cuerpo | calendario → clase del tema). Bloques separados 12 px
 * (el gap-3 de antes); rótulo de 104 px a la izquierda y valores en x = 116.
 */
export function renglonesDetalle(d) {
  const r = [];
  let y = 0;
  const bloque = (alto) => {
    if (r.length > 0) y += 12;
    const top = y;
    y += alto;
    return top;
  };
  const t0 = bloque(d.tituloLineas.length * LINEA["2xl"]);
  d.tituloLineas.forEach((texto, i) => r.push({ key: "t" + i, tipo: "titulo", texto, top: t0 + i * LINEA["2xl"], alto: LINEA["2xl"], x: 0, ancho: 544 }));
  const fila = (k, rotulo, lineas, tipo) => {
    if (lineas.length === 0) return;
    const lh = tipo === "valor" ? LINEA.lg : LINEA.base;
    const top = bloque(Math.max(LINEA.sm, lineas.length * lh));
    r.push({ key: k + "-r", tipo: "rotulo", texto: rotulo, top, alto: LINEA.sm, x: 0, ancho: 104 });
    lineas.forEach((texto, i) => r.push({ key: k + i, tipo, texto, top: top + i * lh, alto: lh, x: 116, ancho: 428 }));
  };
  fila("f", "Fecha", d.fecha, "valor");
  fila("h", "Hora", [d.horario], "valor");
  fila("d", "Duración", [d.duracion], "valor");
  fila("l", "Lugar", d.ubicacionLineas, "valor");
  fila("n", "Notas", d.descripcionLineas, "cuerpo");
  fila("p", "Participantes", d.participantesLineas, "cuerpo");
  if (d.calendario) {
    const top = bloque(LINEA.xs);
    r.push({ key: "c", tipo: "calendario", texto: d.calendario, top, alto: LINEA.xs, x: 0, ancho: 544 });
  }
  return { renglones: r, contenido: y };
}

// ---- Mes fijo del panel izquierdo (Fase 4j; en la 4i era un selector flotante) ----

/** { anio, mes } del mes que contiene la clave. */
export function mesDe(clave) {
  const f = fechaDeNumero(numeroDeClave(clave));
  return { anio: f.anio, mes: f.mes };
}

/** Mes desplazado `delta` meses. */
export function moverMes(m, delta) {
  const t = m.anio * 12 + (m.mes - 1) + delta;
  return { anio: Math.floor(t / 12), mes: (t % 12) + 1 };
}

/**
 * Arrastre horizontal sobre el mes fijo (Fase 4l), decidido al soltar: |dx| > umbral (40 px) y |dx| > |dy|.
 * Izquierda (dx < 0) → +1 (mes siguiente); derecha → −1 (anterior); si no, 0. Como mucho un mes por arrastre.
 */
export function deslizarMes(dx, dy, umbral = DISENO_ESCRITORIO.mesUmbral) {
  if (!(Math.abs(dx) > umbral) || !(Math.abs(dx) > Math.abs(dy))) return 0;
  return dx < 0 ? 1 : -1;
}

/** Clave del primer día de la cuadrícula (lunes de la semana del día 1) y número de días (42). */
export function cuadriculaMes(anio, mes) {
  const uno = numeroDia(anio, mes, 1);
  const primero = uno - (diaSemanaDeNumero(uno) - 1);
  return { inicio: claveDeNumero(primero), dias: 42 };
}

/** Categoría dominante de un día: la que tiene estrictamente más eventos; "varios" si empatan. */
export function puntoDelDia(eventos, clave) {
  const cuenta = {};
  for (const it of eventosDelDia(eventos, clave)) {
    const k = calendarioDe(it.evento);
    cuenta[k] = (cuenta[k] || 0) + 1;
  }
  const orden = Object.keys(cuenta).sort((a, b) => cuenta[b] - cuenta[a]);
  if (orden.length === 0) return "";
  if (orden.length > 1 && cuenta[orden[0]] === cuenta[orden[1]]) return "varios";
  return orden[0];
}

/**
 * Mes fijo: 6 semanas × 7 días (L–D) para que el panel no cambie de alto.
 * @param {string} hoy clave civil de hoy
 * @param {{anio:number, mes:number}} m mes mostrado
 * @param {Array} eventos lista que cubre la cuadrícula (ficticiosParaRango(cuadriculaMes(..).inicio, 42))
 * @param {string} [inicioVista] primer día de la vista de 3 días (se marcan los 3 días visibles)
 */
export function modeloMes(hoy, m, eventos, inicioVista = "") {
  const { inicio } = cuadriculaMes(m.anio, m.mes);
  const a = numeroDeClave(inicio);
  const v = inicioVista ? numeroDeClave(inicioVista) : NaN;
  const semanas = [];
  for (let s = 0; s < 6; s++) {
    const fila = [];
    for (let d = 0; d < 7; d++) {
      const n = a + s * 7 + d;
      const k = claveDeNumero(n);
      const f = fechaDeNumero(n);
      const delMes = f.mes === m.mes && f.anio === m.anio;
      fila.push({
        clave: k,
        numero: delMes ? "" + f.dia : "",
        delMes,
        esHoy: delMes && k === hoy,
        enVista: delMes && n >= v && n < v + 3,
        punto: delMes ? puntoDelDia(eventos, k) : "",
      });
    }
    semanas.push({ id: "s" + s, dias: fila });
  }
  return { titulo: mesAnio(m.anio, m.mes), anio: m.anio, mes: m.mes, iniciales: INICIALES_DIAS, semanas };
}

/**
 * Mes que muestra el panel (Fase 4j): el del PRIMER día visible, desplazado `desfase` meses por « ».
 * Anterior / Hoy / Siguiente y elegir un día ponen el desfase a 0, así que el mes sigue a la vista;
 * hojear meses (desfase ≠ 0) no mueve la vista de 3 días.
 */
export function mesMostrado(hoy, dias, desfase) {
  return moverMes(mesDe(claveInicio(hoy, dias)), desfase);
}

/** Valor entero para reportAppAction de un mes: 202611. */
export const valorMes = (m) => m.anio * 100 + m.mes;
