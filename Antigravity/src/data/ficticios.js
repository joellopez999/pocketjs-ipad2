// ===================================================================
//  DATOS FICTICIOS. Inventados para demostración y pruebas.
//  No proceden de Google, iCloud ni de ningún calendario o persona real.
//  Cada evento lleva ficticio: true y el prefijo "[F]" en el título.
//  Fase 4h: cada evento lleva también `categoria` (trabajo / clases / audiencias / personal),
//  que decide su color (src/ui/tema.ts). Las audiencias son inventadas: no hay causas reales.
//  Fase 4i: varios eventos llevan además los campos opcionales que traerá Google Calendar en la
//  Fase 5 (calendarId, ubicacion, descripcion, participantes, colorId). Todos INVENTADOS: los
//  calendarId no son correos, los lugares y las personas son ficticios.
// ===================================================================
import { civilAInstante, numeroDeClave, lunesDeSemana, claveDeNumero, fechaDeNumero } from "../core/civil.js";
import { validarLista } from "../core/eventos.js";

function conHora(categoria, id, titulo, f, h1, m1, h2, m2, f2) {
  const fin = f2 || f;
  return {
    id, titulo: "[F] " + titulo, ficticio: true, categoria, todoElDia: false,
    inicioMs: civilAInstante(f.anio, f.mes, f.dia, h1, m1),
    finMs: civilAInstante(fin.anio, fin.mes, fin.dia, h2, m2),
  };
}

/** Añade campos opcionales (Fase 4i) a un evento ficticio. */
function con(extra, e) {
  return Object.assign(e, extra);
}

function todoDia(categoria, id, titulo, inicio, finExclusivo) {
  return { id, titulo: "[F] " + titulo, ficticio: true, categoria, todoElDia: true, inicio, finExclusivo };
}

/** Juego fijo usado por las pruebas: semana ISO 45 de 2026 (2–8 de noviembre). */
export function juegoFijo() {
  const d = (dia) => ({ anio: 2026, mes: 11, dia });
  return validarLista([
    todoDia("personal", "f-feriado", "Día de descanso imaginario", "2026-11-02", "2026-11-03"),
    todoDia("personal", "f-viaje", "Viaje ficticio a Cuenca", "2026-11-05", "2026-11-08"),
    todoDia("personal", "f-cumple", "Cumpleaños de Ñusta (personaje inventado)", "2026-11-08", "2026-11-09"),
    conHora("trabajo", "f-cafe", "Café con señor Muñoz", d(2), 8, 30, 9, 15),
    conHora("clases", "f-clase", "Clase de guitarra", d(4), 17, 0, 18, 30),
    conHora("personal", "f-cena", "Cena familiar en la montaña", d(7), 19, 0, 21, 0),
    conHora("clases", "f-noche", "Observación astronómica", d(8), 22, 0, 1, 0, d(9)),
    conHora("personal", "f-medico", "Revisión médica ficticia", d(8), 10, 0, 10, 45),
  ]);
}

/**
 * Genera eventos ficticios para la semana que contiene `clave`, para que la app
 * siempre muestre contenido sea cual sea la fecha real del iPad.
 */
export function ficticiosParaSemana(clave) {
  const lunes = lunesDeSemana(numeroDeClave(clave));
  const f = (i) => fechaDeNumero(lunes + i);
  const k = (i) => claveDeNumero(lunes + i);
  return validarLista([
    con({ calendarId: "ficticio-personal", ubicacion: "Parque de ejemplo, junto a la pileta" },
      conHora("personal", "g-yoga", "Yoga en el parque", f(0), 7, 0, 8, 0)),
    con({ calendarId: "ficticio-trabajo", colorId: "9", ubicacion: "Sala 2, edificio imaginario",
      descripcion: "Revisar avances de la semana y repartir tareas. Traer el informe impreso (ficticio).",
      participantes: ["Ana Ficticia", "Luis Inventado", "Marta Personaje"] },
      conHora("trabajo", "g-equipo", "Reunión de equipo", f(0), 11, 0, 12, 0)),
    conHora("personal", "g-pan", "Comprar pan de yuca", f(0), 9, 30, 10, 0),
    con({ calendarId: "ficticio-audiencias", colorId: "3", ubicacion: "Unidad judicial de ficción, sala 1",
      descripcion: "Simulacro de conciliación. No corresponde a ninguna causa real.",
      participantes: ["Parte A (ficticia)", "Parte B (ficticia)", "Mediador inventado"] },
      conHora("audiencias", "g-audiencia", "Audiencia de conciliación imaginaria", f(1), 9, 0, 10, 0)),
    conHora("personal", "g-reunion", "Reunión de vecinos", f(1), 18, 0, 19, 30),
    todoDia("personal", "g-limpieza", "Día de limpieza general", k(2), k(3)),
    conHora("personal", "g-ninos", "Llevar a los niños al museo", f(2), 15, 0, 17, 0),
    con({ calendarId: "ficticio-clases", ubicacion: "Aula 3B imaginaria",
      descripcion: "Taller práctico sobre la letra ñ: pronunciación, historia y palabras curiosas." },
      conHora("clases", "g-espanol", "Taller de español: la eñe", f(3), 10, 0, 11, 30)),
    conHora("trabajo", "g-informe", "Entregar informe del proyecto", f(3), 14, 0, 15, 30),
    conHora("audiencias", "g-alegato", "Audiencia de prueba (simulacro)", f(4), 11, 0, 12, 30),
    con({ calendarId: "ficticio-personal", descripcion: "Dos días de excursión inventada. Llevar abrigo y cámara.",
      participantes: ["Familia (ficticia)"] },
      todoDia("personal", "g-excursion", "Excursión a Baños", k(4), k(6))),
    conHora("personal", "g-musica", "Concierto de pasillo", f(5), 20, 0, 22, 0),
    conHora("personal", "g-trasnoche", "Película de trasnoche", f(6), 23, 0, 1, 30, f(7)),
    conHora("personal", "g-almuerzo", "Almuerzo dominical", f(6), 13, 0, 14, 30),
  ]);
}

/**
 * Eventos ficticios para un rango de días (Fase 4i: vista de 3 días, panel de HOY y selector
 * mensual). Junta las semanas que tocan el rango [inicio, inicio + n); para que los ids sigan
 * siendo únicos, cada evento lleva el lunes de su semana: "g-yoga~2026-11-09".
 */
export function ficticiosParaRango(inicio, n) {
  const a = lunesDeSemana(numeroDeClave(inicio));
  const b = lunesDeSemana(numeroDeClave(inicio) + Math.max(1, n) - 1);
  const out = [];
  for (let l = a; l <= b; l += 7) {
    const lunes = claveDeNumero(l);
    for (const e of ficticiosParaSemana(lunes)) out.push(Object.assign({}, e, { id: e.id + "~" + lunes }));
  }
  return validarLista(out);
}
