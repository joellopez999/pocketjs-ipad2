import { compareDateKeys, fromGuayaquilCivilParts, parseDateKey } from "./civil-time";

/**
 * Conjunto de datos 100 % FICTICIOS para el calendario semanal de iPad 2.
 *
 * RESTRICCIÓN DE SEGURIDAD Y PRIVACIDAD:
 * - Ningún evento proviene de Google Calendar, iCloud, CalDAV ni de personas o agendas reales.
 * - Cada registro porta la marca obligatoria `isFictitious: true` y el prefijo `[FICTICIO]`.
 * - Se incluyen tildes y eñes (`á, é, í, ó, ú, ñ, Ñ, ü, ¡, ¿`) para verificar el horneado
 *   de glifos (`text.glyphs.baked`) y el renderizado en pantalla 1024x768 densidad 1.
 */

export const FICTITIOUS_DATA_BANNER =
  "DATOS FICTICIOS DE DEMOSTRACIÓN — SIN CONEXIÓN A GOOGLE CALENDAR NI EVENTOS REALES";

/**
 * Instante civil inicial por defecto para visualización reproducible:
 * Miércoles 6 de mayo de 2026, 09:30:00 en America/Guayaquil (UTC-05:00).
 */
export const DEFAULT_REFERENCE_GUAYAQUIL_EPOCH_MS = fromGuayaquilCivilParts(2026, 5, 6, 9, 30, 0);

export type CalendarEventCategory = "academico" | "cultura" | "salud" | "comunidad" | "tecnico";

export interface FictitiousCalendarEvent {
  readonly id: string;
  readonly isFictitious: true;
  readonly badge: "[FICTICIO]";
  readonly title: string;
  readonly location: string;
  readonly notes: string;
  readonly category: CalendarEventCategory;
  /**
   * Si `allDay` es `true`, el evento ocupa el cintillo superior de "Día completo"
   * para todas las fechas civiles entre `startDateKey` y `endDateKey` (inclusive).
   */
  readonly allDay: boolean;
  readonly startDateKey: string; // YYYY-MM-DD en America/Guayaquil
  readonly endDateKey: string; // YYYY-MM-DD en America/Guayaquil (inclusive)
  /** Hora de inicio `HH:MM` en America/Guayaquil (sólo cuando `allDay === false`) */
  readonly startTime?: string;
  /** Hora de fin `HH:MM` en America/Guayaquil (sólo cuando `allDay === false`) */
  readonly endTime?: string;
}

export const FICTITIOUS_CALENDAR_EVENTS: readonly FictitiousCalendarEvent[] = [
  // --- Eventos de día completo (semana del 4 al 10 de mayo de 2026) ---
  {
    id: "fic-allday-feria-libro",
    isFictitious: true,
    badge: "[FICTICIO]",
    title: "Jornada de Diseño Tipográfico Español (Ñ y Tildes)",
    location: "Pabellón Ficticio Malecón 2000",
    notes: "Evento simulado de día completo de martes a jueves para pruebas de cintillo multi-día.",
    category: "cultura",
    allDay: true,
    startDateKey: "2026-05-05",
    endDateKey: "2026-05-07"
  },
  {
    id: "fic-allday-mantenimiento-red",
    isFictitious: true,
    badge: "[FICTICIO]",
    title: "Día de Revisión de Batería y Pantalla iPad 2",
    location: "Laboratorio Simulado Guayaquil",
    notes: "Evento ficticio de día completo para el miércoles (Hoy por defecto).",
    category: "tecnico",
    allDay: true,
    startDateKey: "2026-05-06",
    endDateKey: "2026-05-06"
  },
  {
    id: "fic-allday-festival-cacao",
    isFictitious: true,
    badge: "[FICTICIO]",
    title: "Encuentro Otoñal de Música y Peñas Acústicas",
    location: "Plaza Ficticia Las Peñas",
    notes: "Actividad ficticia de fin de semana completo (sábado y domingo).",
    category: "comunidad",
    allDay: true,
    startDateKey: "2026-05-09",
    endDateKey: "2026-05-10"
  },

  // --- Eventos con horario en la semana del 4 al 10 de mayo de 2026 ---
  {
    id: "fic-mon-01",
    isFictitious: true,
    badge: "[FICTICIO]",
    title: "Planificación Semanal de Cátedra y Sílabo",
    location: "Aula Simulada 104",
    notes: "Revisión de rúbricas pedagógicas ficticias con tipografía grande.",
    category: "academico",
    allDay: false,
    startDateKey: "2026-05-04",
    endDateKey: "2026-05-04",
    startTime: "08:30",
    endTime: "10:00"
  },
  {
    id: "fic-mon-02",
    isFictitious: true,
    badge: "[FICTICIO]",
    title: "Taller de Caligrafía Ibérica y Viñetas",
    location: "Sala Ficticia Olmedo",
    notes: "Práctica de trazos y diacríticos en español.",
    category: "cultura",
    allDay: false,
    startDateKey: "2026-05-04",
    endDateKey: "2026-05-04",
    startTime: "15:00",
    endTime: "16:30"
  },
  {
    id: "fic-tue-01",
    isFictitious: true,
    badge: "[FICTICIO]",
    title: "Fisioterapia y Estiramiento de Mañana",
    location: "Centro Ficticio Kennedy",
    notes: "Sesión simulada de movilidad articular.",
    category: "salud",
    allDay: false,
    startDateKey: "2026-05-05",
    endDateKey: "2026-05-05",
    startTime: "09:00",
    endTime: "10:00"
  },
  {
    id: "fic-tue-02",
    isFictitious: true,
    badge: "[FICTICIO]",
    title: "Revisión de Geometría OpenGL ES 1.1 (1024×768)",
    location: "Taller Ficticio ARMv7",
    notes: "Prueba de densidad 1 sin escalado Retina en panel IPS.",
    category: "tecnico",
    allDay: false,
    startDateKey: "2026-05-05",
    endDateKey: "2026-05-05",
    startTime: "14:00",
    endTime: "15:30"
  },
  {
    id: "fic-wed-01",
    isFictitious: true,
    badge: "[FICTICIO]",
    title: "Sesión de Lectura: Crónicas de Guayaquil Antiguo",
    location: "Biblioteca Ficticia Municipal",
    notes: "Texto con eñes y tildes para validar contraste de lectura a distancia.",
    category: "cultura",
    allDay: false,
    startDateKey: "2026-05-06",
    endDateKey: "2026-05-06",
    startTime: "08:00",
    endTime: "09:15"
  },
  {
    id: "fic-wed-02",
    isFictitious: true,
    badge: "[FICTICIO]",
    title: "Auditoría de Reloj Civil vs. Reloj de Fotogramas",
    location: "Sala Ficticia Rocafuerte",
    notes: "Verificación de huso America/Guayaquil (UTC-05:00) separado de CADisplayLink 60 Hz.",
    category: "tecnico",
    allDay: false,
    startDateKey: "2026-05-06",
    endDateKey: "2026-05-06",
    startTime: "10:00",
    endTime: "11:30"
  },
  {
    id: "fic-wed-03",
    isFictitious: true,
    badge: "[FICTICIO]",
    title: "Almuerzo Comunitario: Menú de Plátano y Maní",
    location: "Comedor Ficticio del Astillero",
    notes: "Datos 100 % inventados para poblar el panel Hoy del miércoles.",
    category: "comunidad",
    allDay: false,
    startDateKey: "2026-05-06",
    endDateKey: "2026-05-06",
    startTime: "12:30",
    endTime: "13:45"
  },
  {
    id: "fic-wed-04",
    isFictitious: true,
    badge: "[FICTICIO]",
    title: "Ensayo de Orquesta de Cámara de Niños y Jóvenes",
    location: "Teatro Ficticio Centro Cívico",
    notes: "Repertorio académico simulado de tarde.",
    category: "cultura",
    allDay: false,
    startDateKey: "2026-05-06",
    endDateKey: "2026-05-06",
    startTime: "16:30",
    endTime: "18:00"
  },
  {
    id: "fic-thu-01",
    isFictitious: true,
    badge: "[FICTICIO]",
    title: "Seminario de Botánica: Árboles del Bosque Seco",
    location: "Jardín Botánico Ficticio",
    notes: "Recorrido guiado ficticio de mañana.",
    category: "academico",
    allDay: false,
    startDateKey: "2026-05-07",
    endDateKey: "2026-05-07",
    startTime: "09:30",
    endTime: "11:00"
  },
  {
    id: "fic-thu-02",
    isFictitious: true,
    badge: "[FICTICIO]",
    title: "Observación Nocturna de Constelaciones Australes",
    location: "Mirador Ficticio Cerro Santa Ana",
    notes: "Evento cercano a medianoche para pruebas de cambio de día civil.",
    category: "comunidad",
    allDay: false,
    startDateKey: "2026-05-07",
    endDateKey: "2026-05-07",
    startTime: "22:30",
    endTime: "23:45"
  },
  {
    id: "fic-fri-01",
    isFictitious: true,
    badge: "[FICTICIO]",
    title: "Control Odontológico y Limpieza Preventiva",
    location: "Consultorio Ficticio Urdesa",
    notes: "Cita médica ficticia de demostración.",
    category: "salud",
    allDay: false,
    startDateKey: "2026-05-08",
    endDateKey: "2026-05-08",
    startTime: "10:30",
    endTime: "11:30"
  },
  {
    id: "fic-fri-02",
    isFictitious: true,
    badge: "[FICTICIO]",
    title: "Cierre Semanal de Bitácora Técnica",
    location: "Estudio Ficticio Centenario",
    notes: "Respaldo local simulado sin servidores externos.",
    category: "tecnico",
    allDay: false,
    startDateKey: "2026-05-08",
    endDateKey: "2026-05-08",
    startTime: "17:00",
    endTime: "18:00"
  },
  {
    id: "fic-sat-01",
    isFictitious: true,
    badge: "[FICTICIO]",
    title: "Caminata Matutina por Sendero de Manglares",
    location: "Reserva Ficticia Santay",
    notes: "Actividad recreativa ficticia de sábado.",
    category: "salud",
    allDay: false,
    startDateKey: "2026-05-09",
    endDateKey: "2026-05-09",
    startTime: "08:00",
    endTime: "09:30"
  },
  {
    id: "fic-sun-01",
    isFictitious: true,
    badge: "[FICTICIO]",
    title: "Sobremesa Familiar y Juegos de Mesa en Español",
    location: "Casa Ficticia Los Ceibos",
    notes: "Reunión dominical ficticia de descanso.",
    category: "comunidad",
    allDay: false,
    startDateKey: "2026-05-10",
    endDateKey: "2026-05-10",
    startTime: "13:00",
    endTime: "15:00"
  },

  // --- Eventos ficticios en semanas adyacentes (navegación semana anterior / siguiente) ---
  {
    id: "fic-prev-week-allday",
    isFictitious: true,
    badge: "[FICTICIO]",
    title: "Semana Anterior: Exposición de Grabado Quiteño y Guayaquileño",
    location: "Museo Ficticio Nahím Isaías",
    notes: "Evento ficticio de día completo en la semana previa.",
    category: "cultura",
    allDay: true,
    startDateKey: "2026-04-29",
    endDateKey: "2026-04-30"
  },
  {
    id: "fic-prev-week-timed",
    isFictitious: true,
    badge: "[FICTICIO]",
    title: "Simulacro de Cambio de Mes Civil (Abril → Mayo)",
    location: "Aula Ficticia 202",
    notes: "Verificación de transición de mes en vista semanal.",
    category: "tecnico",
    allDay: false,
    startDateKey: "2026-04-30",
    endDateKey: "2026-04-30",
    startTime: "11:00",
    endTime: "12:30"
  },
  {
    id: "fic-next-week-allday",
    isFictitious: true,
    badge: "[FICTICIO]",
    title: "Semana Siguiente: Feria de Robótica Educativa y Español",
    location: "Campus Ficticio Prosperina",
    notes: "Evento ficticio de día completo en la semana siguiente.",
    category: "academico",
    allDay: true,
    startDateKey: "2026-05-12",
    endDateKey: "2026-05-13"
  },
  {
    id: "fic-next-week-timed",
    isFictitious: true,
    badge: "[FICTICIO]",
    title: "Concierto Didáctico de Guitarra Clásica",
    location: "Auditorio Ficticio del Río",
    notes: "Evento con hora en la semana siguiente.",
    category: "cultura",
    allDay: false,
    startDateKey: "2026-05-14",
    endDateKey: "2026-05-14",
    startTime: "18:00",
    endTime: "19:30"
  }
];

/**
 * Determina si un evento (de día completo o con horario) ocurre en la fecha civil `dateKey`.
 */
export function eventOccursOnDate(event: FictitiousCalendarEvent, dateKey: string): boolean {
  parseDateKey(dateKey);
  return (
    compareDateKeys(dateKey, event.startDateKey) >= 0 &&
    compareDateKeys(dateKey, event.endDateKey) <= 0
  );
}

/**
 * Filtra y devuelve los eventos de día completo (`allDay: true`) que cubren `dateKey`.
 */
export function getAllDayEventsForDate(
  events: readonly FictitiousCalendarEvent[],
  dateKey: string
): FictitiousCalendarEvent[] {
  return events.filter((ev) => ev.allDay && eventOccursOnDate(ev, dateKey));
}

/**
 * Filtra y devuelve los eventos con horario (`allDay: false`) para `dateKey`,
 * ordenados cronológicamente por `startTime`.
 */
export function getTimedEventsForDate(
  events: readonly FictitiousCalendarEvent[],
  dateKey: string
): FictitiousCalendarEvent[] {
  return events
    .filter((ev) => !ev.allDay && eventOccursOnDate(ev, dateKey))
    .slice()
    .sort((a, b) => (a.startTime ?? "00:00").localeCompare(b.startTime ?? "00:00"));
}
