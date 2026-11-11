// Escena independiente del renderizador: lista de rectángulos y textos en píxeles lógicos
// para una pantalla horizontal de 1024x768 a densidad 1 (iPad 2).
// El adaptador PocketJS (pendiente de verificar contra upstream) solo debe dibujar esta lista.
// Ancho de texto: estimación 0,55 em por carácter. Debe sustituirse por la medición real
// de la fuente del host cuando se verifique la API de texto de PocketJS.
import { claveCivilDe, aCivil } from "../core/civil.js";
import { agendaSemana, eventosDelDia } from "../core/eventos.js";
import { DIAS, MESES, TEXTOS, mayuscula, cabeceraDia, horaCorta, tituloSemana } from "../core/es.js";

export const PANTALLA = { ancho: 1024, alto: 768, escala: 1 };

export const L = {
  cabeceraAlto: 64,
  pieAlto: 28,
  panelAncho: 324,
  columnaAncho: 100, // 7 * 100 = 700 = 1024 - 324
  filaDiasAlto: 48,
  margen: 16,
};

export const COLOR = {
  fondo: "#FFFFFF",
  cabecera: "#1F3A5F",
  textoClaro: "#FFFFFF",
  texto: "#111111",
  tenue: "#555555",
  panel: "#F2F5F9",
  hoyColumna: "#FFF4D6",
  linea: "#C8CED6",
  todoElDia: "#2E7D32",
  conHora: "#1565C0",
  aviso: "#B00020",
};

const EM = 0.55;

export function maxCaracteres(anchoPx, tam) {
  return Math.max(1, Math.floor(anchoPx / (tam * EM)));
}

/** Parte un texto en líneas de como máximo `max` caracteres; recorta con "…". */
export function envolver(texto, max, maxLineas) {
  const palabras = texto.split(/\s+/).filter(Boolean);
  const lineas = [];
  let actual = "";
  for (let i = 0; i < palabras.length; i++) {
    let p = palabras[i];
    while (p.length > max) {
      if (actual) { lineas.push(actual); actual = ""; }
      lineas.push(p.slice(0, max));
      p = p.slice(max);
    }
    const cand = actual ? actual + " " + p : p;
    if (cand.length <= max) actual = cand;
    else { lineas.push(actual); actual = p; }
  }
  if (actual) lineas.push(actual);
  if (lineas.length > maxLineas) {
    const r = lineas.slice(0, maxLineas);
    const u = r[maxLineas - 1];
    r[maxLineas - 1] = (u.length >= max ? u.slice(0, max - 1) : u) + "…";
    return r;
  }
  return lineas;
}

function rect(x, y, w, h, color) { return { t: "rect", x, y, w, h, color }; }
function texto(x, y, s, tam, color) { return { t: "texto", x, y, texto: s, tam, color }; }

/**
 * Construye la escena para el instante `ms` (reloj de pared) y la lista de eventos.
 */
export function construirEscena(ms, eventos) {
  const hoy = claveCivilDe(ms);
  const civ = aCivil(ms);
  const semana = agendaSemana(eventos, hoy);
  const el = [];
  const { ancho, alto } = PANTALLA;
  const yCuerpo = L.cabeceraAlto;
  const yPie = alto - L.pieAlto;

  el.push(rect(0, 0, ancho, alto, COLOR.fondo));
  // Cabecera
  el.push(rect(0, 0, ancho, L.cabeceraAlto, COLOR.cabecera));
  el.push(texto(L.margen, 44, tituloSemana(semana.map((d) => d.clave)), 28, COLOR.textoClaro));

  // Panel Hoy
  const px = L.margen;
  const pw = L.panelAncho - 2 * L.margen;
  el.push(rect(0, yCuerpo, L.panelAncho, yPie - yCuerpo, COLOR.panel));
  el.push(texto(px, yCuerpo + 44, TEXTOS.hoy, 32, COLOR.tenue));
  el.push(texto(px, yCuerpo + 94, mayuscula(DIAS[civ.diaSemana - 1]), 40, COLOR.texto));
  el.push(texto(px, yCuerpo + 136, civ.dia + " de " + MESES[civ.mes - 1], 32, COLOR.texto));
  el.push(texto(px, yCuerpo + 172, "" + civ.anio, 28, COLOR.tenue));
  el.push(texto(px, yCuerpo + 252, horaCorta(ms), 72, COLOR.texto));

  let y = yCuerpo + 296;
  const itemsHoy = eventosDelDia(eventos, hoy);
  if (!itemsHoy.length) {
    el.push(texto(px, y + 24, TEXTOS.sinEventos, 24, COLOR.tenue));
  }
  const maxT = maxCaracteres(pw, 24);
  for (const it of itemsHoy) {
    const lineas = envolver(it.evento.titulo, maxT, 2);
    const alturaItem = 26 + lineas.length * 28 + 10;
    if (y + alturaItem > yPie - 8) {
      el.push(texto(px, yPie - 12, "…", 24, COLOR.tenue));
      break;
    }
    const etiqueta = it.todoElDia
      ? TEXTOS.todoElDia
      : (it.continuaAntes ? "… " : "") + horaCorta(it.desdeMs) + "–" + horaCorta(it.hastaMs) + (it.continuaDespues ? " …" : "");
    el.push(rect(px - 8, y + 4, 4, alturaItem - 10, it.todoElDia ? COLOR.todoElDia : COLOR.conHora));
    el.push(texto(px, y + 24, etiqueta, 22, it.todoElDia ? COLOR.todoElDia : COLOR.conHora));
    lineas.forEach((ln, i) => el.push(texto(px, y + 52 + i * 28, ln, 24, COLOR.texto)));
    y += alturaItem;
  }

  // Vista semanal
  const x0 = L.panelAncho;
  semana.forEach((d, i) => {
    const cx = x0 + i * L.columnaAncho;
    const esHoy = d.clave === hoy;
    if (esHoy) el.push(rect(cx, yCuerpo, L.columnaAncho, yPie - yCuerpo, COLOR.hoyColumna));
    el.push(rect(cx, yCuerpo, 1, yPie - yCuerpo, COLOR.linea));
    el.push(texto(cx + 8, yCuerpo + 34, cabeceraDia(d.clave), 24, esHoy ? COLOR.aviso : COLOR.texto));
    el.push(rect(cx, yCuerpo + L.filaDiasAlto, L.columnaAncho, 1, COLOR.linea));
    let yy = yCuerpo + L.filaDiasAlto + 6;
    const maxC = maxCaracteres(L.columnaAncho - 12, 18);
    for (const it of d.items) {
      const lineas = envolver(it.evento.titulo.replace(/^\[F\] /, ""), maxC, 3);
      const h = (it.todoElDia ? 0 : 22) + lineas.length * 21 + 10;
      if (yy + h > yPie - 4) {
        el.push(texto(cx + 6, yPie - 8, "…", 20, COLOR.tenue));
        break;
      }
      const color = it.todoElDia ? COLOR.todoElDia : COLOR.conHora;
      if (it.todoElDia) {
        el.push(rect(cx + 3, yy, L.columnaAncho - 6, h - 4, color));
        lineas.forEach((ln, j) => el.push(texto(cx + 6, yy + 18 + j * 21, ln, 18, COLOR.textoClaro)));
      } else {
        el.push(rect(cx + 3, yy, 3, h - 4, color));
        el.push(texto(cx + 9, yy + 18, horaCorta(it.desdeMs), 20, color));
        lineas.forEach((ln, j) => el.push(texto(cx + 9, yy + 40 + j * 21, ln, 18, COLOR.texto)));
      }
      yy += h;
    }
  });

  // Pie: aviso permanente de datos ficticios
  el.push(rect(0, yPie, ancho, L.pieAlto, COLOR.aviso));
  el.push(texto(L.margen, yPie + 20, TEXTOS.aviso + " · " + TEXTOS.zona, 18, COLOR.textoClaro));

  return { ancho, alto, escala: PANTALLA.escala, hoy, elementos: el };
}
