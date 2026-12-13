// Modelo de vista del ESCRITORIO en 3 columnas para iPad 2 (1024x768, densidad 1).
// Izquierda 30% (307 px): mes actual arriba y mes siguiente debajo.
// Centro 40% (410 px): día actual con sus eventos.
// Derecha 30% (307 px): día siguiente con sus eventos.
// Barra inferior (32 px): indicador de sincronización / "Datos de ejemplo" y batería real.
import { claveCivilDe, numeroDeClave, claveDeNumero, numeroDia, diaSemanaDeNumero, fechaDeNumero, MIN } from "../core/civil.js";
import { agendaDias, eventosDelDia, calendarioDe } from "../core/eventos.js";
import { DIAS, MESES, TEXTOS, INICIALES_DIAS, mayuscula, horaCorta, fechaCompleta, diaMesAnio, mesAnio, duracionTexto, rangoDias, mesAnioDias } from "../core/es.js";
import { envolver, maxCaracteres } from "./escena.js";
import { apilar } from "./desplazamiento.js";

export const DISENO_ESCRITORIO = {
  ancho: 1024,
  alto: 768,
  densidad: 1,
  cabeceraAlto: 80,
  pieAlto: 32,
  cuerpoAlto: 656, // 768 - 80 - 32 = 656
  panelAncho: 307, // 30%
  columnaHoyAncho: 410, // 40%
  columnaMananaAncho: 307, // 30% (307 + 410 + 307 = 1024)
  columnaCabecera: 56,
  columnaLista: 544, // 656 - 20 (pt-3/pb-2) - 56 (cabecera) - 16 (gaps) - 20 (pista)
  columnaPista: 20,
  columnaHueco: 8,
  pulgarHueco: 8,
  mesUmbral: 40,
  detalleCuerpoMax: 520,
  detalleCabecera: 44,
  detalleAncho: 600,
  celdaMesAncho: 40, // 7 * 40 = 280 <= 307 - 16 (p-2)
  celdaMesAlto: 44,
};

const NOMBRES_CATEGORIA = { utm: "UTM", despacho: "Despacho", personal: "Personal" };

// Centro (410): 410 - 24 (px-3) - 8 (pulgar) - 16 (p-2) - 4 (barra) - 8 (gap) = 350 px
// Derecha (307): 307 - 24 (px-3) - 8 (pulgar) - 16 (p-2) - 4 (barra) - 8 (gap) = 247 px
export const CAR = {
  columnaHoy: maxCaracteres(350, 16),
  columnaManana: maxCaracteres(247, 16),
  detalleTitulo: maxCaracteres(544, 24),
  detalleCuerpo: maxCaracteres(428, 16),
  detalleValor: maxCaracteres(428, 18),
};

export const LINEA = { xs: 15, sm: 18, base: 20, lg: 22, "2xl": 29 };

export const altoTarjeta = (lineas) => 16 + LINEA.sm + LINEA.base * lineas;

const SIN_LIMITE = 1e6;

function etiquetaHora(it) {
  if (it.todoElDia) return TEXTOS.todoElDia;
  return (it.continuaAntes ? "… " : "") + horaCorta(it.desdeMs) + "–" + horaCorta(it.hastaMs) + (it.continuaDespues ? " …" : "");
}

const sinMarca = (t) => t.replace(/^\[F\] /, "");

function construirColumnaDia(d, hoy, maxCar, etiqueta) {
  const n = numeroDeClave(d.clave);
  const lineas = d.items.map((it) => envolver(sinMarca(it.evento.titulo), maxCar, 2));
  const pila = apilar(lineas.map((l) => altoTarjeta(l.length)), DISENO_ESCRITORIO.columnaHueco);
  return {
    clave: d.clave,
    diaNombre: mayuscula(DIAS[diaSemanaDeNumero(n) - 1]),
    fechaTexto: diaMesAnio(d.clave),
    numero: "" + fechaDeNumero(n).dia,
    etiqueta,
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
}

function etiquetaColumna(clave, hoy) {
  const diff = numeroDeClave(clave) - numeroDeClave(hoy);
  if (diff === 0) return TEXTOS.hoy;
  if (diff === 1) return TEXTOS.manana;
  if (diff === -1) return "Ayer";
  return MESES[fechaDeNumero(numeroDeClave(clave)).mes - 1];
}

function textoDias(dias) {
  if (dias === 0) return "Hoy y mañana";
  if (dias === 1) return "Desde mañana";
  if (dias === -1) return "Desde ayer";
  return dias > 0 ? "Dentro de " + dias + " días" : "Hace " + -dias + " días";
}

/**
 * Modelo principal de 3 columnas con navegación por día:
 * - centro: día inicial (`hoy + dias`)
 * - derecha: día siguiente (`hoy + dias + 1`)
 */
export function modeloEscritorio(ms, eventos, dias = 0) {
  const hoy = claveCivilDe(ms);
  const nHoy = numeroDeClave(hoy);
  const fHoy = fechaDeNumero(nHoy);
  const diaHoy = mayuscula(DIAS[diaSemanaDeNumero(nHoy) - 1]);
  const inicio = claveDeNumero(nHoy + dias);
  const agenda = agendaDias(eventos, inicio, 2);
  return {
    hoy,
    dias,
    hoyNumero: "" + fHoy.dia,
    hoyDetalle: `${diaHoy}, ${MESES[fHoy.mes - 1]} ${fHoy.anio}`,
    diasTexto: textoDias(dias),
    hora: horaCorta(ms),
    columnaHoy: construirColumnaDia(agenda[0], hoy, CAR.columnaHoy, etiquetaColumna(agenda[0].clave, hoy)),
    columnaManana: construirColumnaDia(agenda[1], hoy, CAR.columnaManana, etiquetaColumna(agenda[1].clave, hoy)),
    zona: TEXTOS.zona,
  };
}

const ultimoDia = (e) => claveDeNumero(numeroDeClave(e.finExclusivo) - 1);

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
    tituloLineas: envolver(e.titulo, CAR.detalleTitulo, SIN_LIMITE),
    categoria,
    nombreCategoria: NOMBRES_CATEGORIA[categoria],
    fecha,
    horario,
    duracion: duracionTexto(minutos),
    ubicacion: e.ubicacion || "",
    ubicacionLineas: e.ubicacion ? envolver(e.ubicacion, CAR.detalleValor, SIN_LIMITE) : [],
    descripcion: e.descripcion || "",
    descripcionLineas: e.descripcion ? envolver(e.descripcion, CAR.detalleCuerpo, SIN_LIMITE) : [],
    participantes,
    participantesLineas: participantes.length ? envolver(participantes.join(", "), CAR.detalleCuerpo, SIN_LIMITE) : [],
    calendario: e.calendarId ? "Calendario: " + e.calendarId : "",
  };
  const cuerpo = renglonesDetalle(d);
  return Object.assign(d, cuerpo, { altoCuerpo: Math.min(cuerpo.contenido, DISENO_ESCRITORIO.detalleCuerpoMax) });
}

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

export function mesDe(clave) {
  const f = fechaDeNumero(numeroDeClave(clave));
  return { anio: f.anio, mes: f.mes };
}

export function moverMes(m, delta) {
  const t = m.anio * 12 + (m.mes - 1) + delta;
  return { anio: Math.floor(t / 12), mes: (t % 12) + 1 };
}

export function deslizarMes(dx, dy, umbral = DISENO_ESCRITORIO.mesUmbral) {
  if (!(Math.abs(dx) > umbral) || !(Math.abs(dx) > Math.abs(dy))) return 0;
  return dx < 0 ? 1 : -1;
}

export function cuadriculaMes(anio, mes) {
  const uno = numeroDia(anio, mes, 1);
  const primero = uno - (diaSemanaDeNumero(uno) - 1);
  return { inicio: claveDeNumero(primero), dias: 42 };
}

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

export function modeloMes(hoy, m, eventos, inicioVista = hoy) {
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
        enVista: delMes && n >= v && n < v + 2,
        punto: delMes ? puntoDelDia(eventos, k) : "",
      });
    }
    semanas.push({ id: "s" + s, dias: fila });
  }
  return { titulo: mesAnio(m.anio, m.mes), anio: m.anio, mes: m.mes, iniciales: INICIALES_DIAS, semanas };
}

export const valorMes = (m) => m.anio * 100 + m.mes;
