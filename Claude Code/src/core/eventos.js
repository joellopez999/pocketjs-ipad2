// Modelo de eventos. Dos clases, nunca mezcladas:
//  - Todo el día: fechas civiles { inicio: "YYYY-MM-DD", finExclusivo: "YYYY-MM-DD" }.
//    Se comparan como fechas, jamás como instantes: así un evento del 8 no "salta" al 7 o al 9
//    por desfases UTC.
//  - Con hora: instantes UTC { inicioMs, finMs } (intervalo semiabierto [inicio, fin)).
// Todo evento debe llevar ficticio === true, SALVO los que llegan del backend de solo lectura (Fase 5):
// esos se validan con { origen: "remoto" } y deben llevar origen === "remoto" y NO ficticio:true. Las dos
// clases nunca se mezclan en una lista.
import { numeroDeClave, claveDeNumero, inicioDiaCivil, semanaDe, diaSemanaDeNumero } from "./civil.js";

/** Categorías de evento (Fase 4h). Un evento sin `categoria` cuenta como "personal". */
export const CATEGORIAS = ["trabajo", "clases", "audiencias", "personal"];

/** Categoría efectiva de un evento validado. */
export function categoriaDe(e) {
  return e.categoria === undefined ? "personal" : e.categoria;
}

/**
 * Calendarios (Fase 5 «calendarios reales»): cada evento real llega de uno de los tres y su COLOR es el del
 * calendario. Los ficticios no traen calendario: se deduce de su categoría (clases → utm; trabajo y
 * audiencias → despacho; personal → personal), así el modo de prueba se ve como el real.
 */
export const CALENDARIOS = ["utm", "despacho", "personal"];
const CALENDARIO_DE_CATEGORIA = { clases: "utm", trabajo: "despacho", audiencias: "despacho", personal: "personal" };

/** Calendario efectivo de un evento validado. */
export function calendarioDe(e) {
  return e.calendario !== undefined ? e.calendario : CALENDARIO_DE_CATEGORIA[categoriaDe(e)];
}

/** Campos de texto opcionales (Fase 4i): calendarId, ubicacion, descripcion, colorId de Google. */
export const CAMPOS_TEXTO_OPCIONALES = ["calendarId", "ubicacion", "descripcion", "colorId"];

export function validarEvento(e, opciones = {}) {
  if (!e || typeof e !== "object") throw new TypeError("evento inválido");
  const origen = opciones.origen === undefined ? "ficticio" : opciones.origen;
  if (origen === "remoto") {
    if (e.origen !== "remoto" || e.ficticio === true) throw new Error("evento remoto sin origen:remoto (o con ficticio:true): " + e.id);
  } else if (origen === "ficticio") {
    if (e.ficticio !== true) throw new Error("evento sin marca ficticio:true rechazado: " + e.id);
  } else {
    throw new RangeError("origen desconocido: " + origen);
  }
  if (typeof e.id !== "string" || !e.id) throw new TypeError("evento sin id");
  if (typeof e.titulo !== "string" || !e.titulo.trim()) throw new TypeError("evento sin título: " + e.id);
  if (e.categoria !== undefined && CATEGORIAS.indexOf(e.categoria) < 0) throw new RangeError("categoría desconocida: " + e.id);
  if (e.calendario !== undefined && CALENDARIOS.indexOf(e.calendario) < 0) throw new RangeError("calendario desconocido: " + e.id);
  // Fase 4i: campos opcionales preparados para Google Calendar (solo lectura, Fase 5). Se aceptan
  // sin exigirlos; si están, deben tener el tipo correcto.
  for (const campo of CAMPOS_TEXTO_OPCIONALES) {
    if (e[campo] !== undefined && typeof e[campo] !== "string") throw new TypeError(campo + " debe ser texto: " + e.id);
  }
  if (e.participantes !== undefined) {
    if (!Array.isArray(e.participantes) || e.participantes.some((x) => typeof x !== "string" || !x.trim())) {
      throw new TypeError("participantes debe ser una lista de textos: " + e.id);
    }
  }
  if (e.todoElDia === true) {
    const a = numeroDeClave(e.inicio);
    const b = numeroDeClave(e.finExclusivo);
    if (b <= a) throw new RangeError("finExclusivo debe ser posterior a inicio: " + e.id);
  } else if (e.todoElDia === false) {
    if (!Number.isFinite(e.inicioMs) || !Number.isFinite(e.finMs)) throw new TypeError("instantes inválidos: " + e.id);
    if (e.finMs <= e.inicioMs) throw new RangeError("fin debe ser posterior a inicio: " + e.id);
  } else {
    throw new TypeError("todoElDia debe ser booleano: " + e.id);
  }
  return e;
}

/** @param {{origen?: "ficticio" | "remoto"}} [opciones] por defecto "ficticio" (exige ficticio:true) */
export function validarLista(lista, opciones = {}) {
  const ids = new Set();
  for (const e of lista) {
    validarEvento(e, opciones);
    if (ids.has(e.id)) throw new Error("id duplicado: " + e.id);
    ids.add(e.id);
  }
  return lista;
}

/**
 * Eventos visibles en el día civil `c` (YYYY-MM-DD), ordenados:
 * primero los de todo el día (por título), luego los de hora (por inicio, luego título).
 * Cada elemento: { evento, todoElDia, desdeMs?, hastaMs?, continuaAntes, continuaDespues }.
 */
export function eventosDelDia(lista, c) {
  const n = numeroDeClave(c);
  const ini = inicioDiaCivil(n);
  const fin = inicioDiaCivil(n + 1);
  const todo = [];
  const conHora = [];
  for (const e of lista) {
    if (e.todoElDia) {
      const a = numeroDeClave(e.inicio);
      const b = numeroDeClave(e.finExclusivo);
      if (a <= n && n < b) {
        todo.push({ evento: e, todoElDia: true, continuaAntes: a < n, continuaDespues: n + 1 < b });
      }
    } else if (e.inicioMs < fin && e.finMs > ini) {
      conHora.push({
        evento: e,
        todoElDia: false,
        desdeMs: Math.max(e.inicioMs, ini),
        hastaMs: Math.min(e.finMs, fin),
        continuaAntes: e.inicioMs < ini,
        continuaDespues: e.finMs > fin,
      });
    }
  }
  const porTitulo = (x, y) => (x.evento.titulo < y.evento.titulo ? -1 : x.evento.titulo > y.evento.titulo ? 1 : 0);
  todo.sort(porTitulo);
  conHora.sort((x, y) => x.desdeMs - y.desdeMs || porTitulo(x, y));
  return todo.concat(conHora);
}

/** Agenda de la semana (lunes-domingo) que contiene la clave c. */
export function agendaSemana(lista, c) {
  return semanaDe(c).map((k) => ({
    clave: k,
    diaSemana: diaSemanaDeNumero(numeroDeClave(k)),
    items: eventosDelDia(lista, k),
  }));
}

/** Agenda de `n` días civiles consecutivos desde la clave `inicio` (Fase 4i). */
export function agendaDias(lista, inicio, n) {
  const a = numeroDeClave(inicio);
  const out = [];
  for (let i = 0; i < n; i++) {
    const k = claveDeNumero(a + i);
    out.push({ clave: k, diaSemana: diaSemanaDeNumero(a + i), items: eventosDelDia(lista, k) });
  }
  return out;
}

/** Vista principal de escritorio (Fase 4i): el día `inicio` y los dos siguientes. */
export function agendaTresDias(lista, inicio) {
  return agendaDias(lista, inicio, 3);
}
