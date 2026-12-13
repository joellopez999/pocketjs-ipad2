/**
 * Lógica de fecha y hora civil para America/Guayaquil (UTC-05:00) y separación
 * estricta respecto al reloj por fotogramas (frame clock) de PocketJS.
 *
 * Nota técnica sobre relojes en PocketJS:
 * - El motor PocketJS (`@pocketjs/framework/clock`) expone `virtualNow()`, `after()`
 *   y `every()` gobernados por los ticks deterministas del host (`CADisplayLink` a 60 Hz,
 *   ~16.6667 ms por fotograma, donde `frame_index` se incrementa en cada cuadro).
 * - Un reloj por fotogramas NUNCA debe usarse para derivar la fecha civil ni los cambios
 *   de día civil, porque sufre deriva al pausar la app, bloquear el iPad o caer un frame.
 * - Este módulo calcula la fecha civil exclusivamente a partir de un instante epoch UTC
 *   (`epochMs`) proyectado al huso horario fijo `America/Guayaquil` (`UTC-05:00`, Ecuador
 *   continental no utiliza horario de verano / DST desde 1993).
 */

export const GUAYAQUIL_TIMEZONE = "America/Guayaquil" as const;
export const GUAYAQUIL_UTC_OFFSET_MINUTES = -300 as const; // -05:00 horas
export const GUAYAQUIL_UTC_OFFSET_MS = -5 * 60 * 60 * 1000; // -18_000_000 ms
export const MS_PER_SECOND = 1000;
export const MS_PER_MINUTE = 60 * 1000;
export const MS_PER_HOUR = 60 * 60 * 1000;
export const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Constante explícita de glifos en español para el compilador de fuentes de PocketJS
 * (`upstream-pocketjs/framework/compiler/bake-font.ts`), que recolecta codepoints de
 * todos los literales de cadena del AST de la aplicación antes de hornear los atlas `.pak`.
 */
export const SPANISH_GLYPH_MANIFEST =
  "áéíóúÁÉÍÓÚñÑüÜ¡¿°ªº—–«»•·CalendarioSemanalGuayaquilMiércolesSábadoDíaCompletoFicticio";

export interface CivilDateParts {
  readonly year: number;
  readonly month: number; // 1..12
  readonly day: number; // 1..31
  readonly hour: number; // 0..23
  readonly minute: number; // 0..59
  readonly second: number; // 0..59
  /** Día de la semana según convención ISO-8601: 1 = Lunes .. 7 = Domingo */
  readonly isoWeekday: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  /** Clave canónica de fecha civil en formato YYYY-MM-DD */
  readonly dateKey: string;
  /** Identificador explícito de huso horario civil */
  readonly timeZone: typeof GUAYAQUIL_TIMEZONE;
}

export interface WeekDayCell {
  readonly dateKey: string;
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly isoWeekday: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  readonly weekdayNameLong: string;
  readonly weekdayNameShort: string;
  readonly monthNameShort: string;
  readonly isToday: boolean;
}

export interface MonthDayCell {
  readonly dateKey: string;
  readonly day: number;
  readonly inCurrentMonth: boolean;
  readonly isToday: boolean;
  readonly isoWeekday: 1 | 2 | 3 | 4 | 5 | 6 | 7;
}

export interface CivilMonthGrid {
  readonly year: number;
  readonly month: number;
  readonly title: string; // Ej: "Mayo de 2026"
  readonly weeks: readonly (readonly MonthDayCell[])[]; // 6 filas x 7 columnas (Lunes..Domingo)
}

export interface CivilWeekRange {
  readonly weekStartKey: string; // Lunes YYYY-MM-DD
  readonly weekEndKey: string; // Domingo YYYY-MM-DD
  readonly headerTitle: string; // Ej: "4 – 10 de mayo de 2026"
  readonly days: readonly [
    WeekDayCell,
    WeekDayCell,
    WeekDayCell,
    WeekDayCell,
    WeekDayCell,
    WeekDayCell,
    WeekDayCell
  ];
}

/**
 * Estado explícitamente separado entre el reloj de fotogramas de PocketJS (animación/UI)
 * y el reloj civil de America/Guayaquil (calendario).
 */
export interface DualClockState {
  readonly frameClock: {
    readonly kind: "pocketjs-frame-clock";
    readonly frameCount: number;
    readonly virtualElapsedMs: number;
    readonly simulationHz: number;
  };
  readonly civilClock: {
    readonly kind: "civil-wall-clock";
    readonly timeZone: typeof GUAYAQUIL_TIMEZONE;
    readonly utcOffsetLabel: "UTC-05:00";
    readonly epochMs: number;
    readonly civil: CivilDateParts;
  };
}

export const SPANISH_WEEKDAYS_LONG: Readonly<Record<1 | 2 | 3 | 4 | 5 | 6 | 7, string>> = {
  1: "Lunes",
  2: "Martes",
  3: "Miércoles",
  4: "Jueves",
  5: "Viernes",
  6: "Sábado",
  7: "Domingo"
};

export const SPANISH_WEEKDAYS_SHORT: Readonly<Record<1 | 2 | 3 | 4 | 5 | 6 | 7, string>> = {
  1: "Lun",
  2: "Mar",
  3: "Mié",
  4: "Jue",
  5: "Vie",
  6: "Sáb",
  7: "Dom"
};

export const SPANISH_MONTHS_LONG: Readonly<Record<number, string>> = {
  1: "enero",
  2: "febrero",
  3: "marzo",
  4: "abril",
  5: "mayo",
  6: "junio",
  7: "julio",
  8: "agosto",
  9: "septiembre",
  10: "octubre",
  11: "noviembre",
  12: "diciembre"
};

export const SPANISH_MONTHS_SHORT: Readonly<Record<number, string>> = {
  1: "ene",
  2: "feb",
  3: "mar",
  4: "abr",
  5: "may",
  6: "jun",
  7: "jul",
  8: "ago",
  9: "sep",
  10: "oct",
  11: "nov",
  12: "dic"
};

export function pad2(value: number): string {
  const n = Math.floor(Math.abs(value));
  return n < 10 ? `0${n}` : `${n}`;
}

export function pad4(value: number): string {
  const n = Math.floor(Math.abs(value));
  if (n < 10) return `000${n}`;
  if (n < 100) return `00${n}`;
  if (n < 1000) return `0${n}`;
  return `${n}`;
}

export function formatDateKey(year: number, month: number, day: number): string {
  return `${pad4(year)}-${pad2(month)}-${pad2(day)}`;
}

/**
 * Algoritmo civil de Howard Hinnant para convertir días desde 1970-01-01 a (year, month, day)
 * en calendario gregoriano proléptico sin depender de la configuración regional del sistema.
 */
export function civilFromEpochDays(epochDays: number): { year: number; month: number; day: number } {
  const z = epochDays + 719468;
  const era = Math.floor((z >= 0 ? z : z - 146096) / 146097);
  const doe = z - era * 146097; // [0, 146096]
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp + (mp < 10 ? 3 : -9);
  return {
    year: y + (m <= 2 ? 1 : 0),
    month: m,
    day: d
  };
}

/**
 * Algoritmo inverso: convierte una fecha civil (year, month, day) al número entero de días
 * desde 1970-01-01.
 */
export function epochDaysFromCivil(year: number, month: number, day: number): number {
  const y = year - (month <= 2 ? 1 : 0);
  const era = Math.floor((y >= 0 ? y : y - 399) / 400);
  const yoe = y - era * 400;
  const m = month;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

/**
 * Calcula el día de la semana ISO-8601 (1 = Lunes .. 7 = Domingo) a partir de epochDays
 * (donde 1970-01-01 fue Jueves = 4).
 */
export function isoWeekdayFromEpochDays(epochDays: number): 1 | 2 | 3 | 4 | 5 | 6 | 7 {
  const mod = ((epochDays + 3) % 7 + 7) % 7;
  return (mod + 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7;
}

/**
 * Convierte un instante epoch UTC (`epochMs`) a sus componentes civiles exactos en
 * `America/Guayaquil` (`UTC-05:00`).
 */
export function toGuayaquilCivilParts(epochMs: number): CivilDateParts {
  const shiftedMs = Math.floor(epochMs) + GUAYAQUIL_UTC_OFFSET_MS;
  const epochDays = Math.floor(shiftedMs / MS_PER_DAY);
  const dayRemainderMs = ((shiftedMs % MS_PER_DAY) + MS_PER_DAY) % MS_PER_DAY;

  const hour = Math.floor(dayRemainderMs / MS_PER_HOUR);
  const minute = Math.floor((dayRemainderMs % MS_PER_HOUR) / MS_PER_MINUTE);
  const second = Math.floor((dayRemainderMs % MS_PER_MINUTE) / MS_PER_SECOND);

  const { year, month, day } = civilFromEpochDays(epochDays);
  const isoWeekday = isoWeekdayFromEpochDays(epochDays);

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    isoWeekday,
    dateKey: formatDateKey(year, month, day),
    timeZone: GUAYAQUIL_TIMEZONE
  };
}

/**
 * Construye un instante `epochMs` UTC a partir de una fecha y hora civil en `America/Guayaquil`.
 */
export function fromGuayaquilCivilParts(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0
): number {
  const days = epochDaysFromCivil(year, month, day);
  const localMs =
    days * MS_PER_DAY +
    hour * MS_PER_HOUR +
    minute * MS_PER_MINUTE +
    second * MS_PER_SECOND;
  return localMs - GUAYAQUIL_UTC_OFFSET_MS;
}

/**
 * Parsea una clave `YYYY-MM-DD` validando formato y rango civil.
 */
export function parseDateKey(dateKey: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) {
    throw new Error(`Clave de fecha civil inválida: "${dateKey}". Se esperaba YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const roundTrip = civilFromEpochDays(epochDaysFromCivil(year, month, day));
  if (roundTrip.year !== year || roundTrip.month !== month || roundTrip.day !== day) {
    throw new Error(`Fecha civil inexistente en calendario gregoriano: "${dateKey}".`);
  }
  return { year, month, day };
}

/**
 * Suma o resta días civiles a una clave `YYYY-MM-DD` sin verse afectado por husos del sistema.
 */
export function addCivilDays(dateKey: string, deltaDays: number): string {
  const { year, month, day } = parseDateKey(dateKey);
  const targetDays = epochDaysFromCivil(year, month, day) + Math.trunc(deltaDays);
  const next = civilFromEpochDays(targetDays);
  return formatDateKey(next.year, next.month, next.day);
}

/**
 * Compara dos claves `YYYY-MM-DD` (-1 si a < b, 0 si a === b, 1 si a > b).
 */
export function compareDateKeys(a: string, b: string): -1 | 0 | 1 {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/**
 * Construye la semana civil completa (Lunes a Domingo) que contiene a `referenceDateKey`,
 * marcando cuál de las 7 celdas corresponde a `todayDateKey` (en America/Guayaquil).
 */
export function buildCivilWeek(referenceDateKey: string, todayDateKey: string): CivilWeekRange {
  const { year, month, day } = parseDateKey(referenceDateKey);
  const refDays = epochDaysFromCivil(year, month, day);
  const refWeekday = isoWeekdayFromEpochDays(refDays);
  const mondayEpochDays = refDays - (refWeekday - 1);

  const cells: WeekDayCell[] = [];
  for (let offset = 0; offset < 7; offset += 1) {
    const currentEpochDays = mondayEpochDays + offset;
    const civil = civilFromEpochDays(currentEpochDays);
    const isoWeekday = (offset + 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7;
    const dateKey = formatDateKey(civil.year, civil.month, civil.day);
    cells.push({
      dateKey,
      year: civil.year,
      month: civil.month,
      day: civil.day,
      isoWeekday,
      weekdayNameLong: SPANISH_WEEKDAYS_LONG[isoWeekday],
      weekdayNameShort: SPANISH_WEEKDAYS_SHORT[isoWeekday],
      monthNameShort: SPANISH_MONTHS_SHORT[civil.month],
      isToday: dateKey === todayDateKey
    });
  }

  const first = cells[0]!;
  const last = cells[6]!;
  let headerTitle: string;
  if (first.year === last.year && first.month === last.month) {
    headerTitle = `${first.day} – ${last.day} de ${SPANISH_MONTHS_LONG[first.month]} de ${first.year}`;
  } else if (first.year === last.year) {
    headerTitle = `${first.day} de ${SPANISH_MONTHS_SHORT[first.month]} – ${last.day} de ${SPANISH_MONTHS_SHORT[last.month]} de ${first.year}`;
  } else {
    headerTitle = `${first.day} de ${SPANISH_MONTHS_SHORT[first.month]} de ${first.year} – ${last.day} de ${SPANISH_MONTHS_SHORT[last.month]} de ${last.year}`;
  }

  return {
    weekStartKey: first.dateKey,
    weekEndKey: last.dateKey,
    headerTitle,
    days: cells as unknown as CivilWeekRange["days"]
  };
}

/**
 * Devuelve el año y mes civil inmediatamente siguiente a `(year, month)` (1..12).
 */
export function nextCivilMonth(year: number, month: number): { readonly year: number; readonly month: number } {
  if (month === 12) {
    return { year: year + 1, month: 1 };
  }
  return { year, month: month + 1 };
}

/**
 * Construye una cuadrícula mensual completa (6 semanas × 7 días, Lunes a Domingo)
 * para `(year, month)` marcando `todayDateKey` cuando corresponda.
 */
export function buildCivilMonthGrid(year: number, month: number, todayDateKey: string): CivilMonthGrid {
  const firstEpochDays = epochDaysFromCivil(year, month, 1);
  const firstIsoWeekday = isoWeekdayFromEpochDays(firstEpochDays);
  const gridStartEpochDays = firstEpochDays - (firstIsoWeekday - 1);

  const weeks: MonthDayCell[][] = [];
  for (let w = 0; w < 6; w += 1) {
    const row: MonthDayCell[] = [];
    for (let d = 0; d < 7; d += 1) {
      const epochDays = gridStartEpochDays + w * 7 + d;
      const civil = civilFromEpochDays(epochDays);
      const dateKey = formatDateKey(civil.year, civil.month, civil.day);
      row.push({
        dateKey,
        day: civil.day,
        inCurrentMonth: civil.year === year && civil.month === month,
        isToday: dateKey === todayDateKey,
        isoWeekday: (d + 1) as 1 | 2 | 3 | 4 | 5 | 6 | 7
      });
    }
    weeks.push(row);
  }

  const monthName = SPANISH_MONTHS_LONG[month] ?? "";
  const capitalizedMonth = monthName.charAt(0).toUpperCase() + monthName.slice(1);

  return {
    year,
    month,
    title: `${capitalizedMonth} de ${year}`,
    weeks
  };
}

/**
 * Detecta si entre dos instantes `epochMs` ocurrió un cambio de día civil en `America/Guayaquil`.
 */
export function didCivilDayChange(previousEpochMs: number, nextEpochMs: number): {
  readonly changed: boolean;
  readonly previousDateKey: string;
  readonly nextDateKey: string;
} {
  const prev = toGuayaquilCivilParts(previousEpochMs);
  const next = toGuayaquilCivilParts(nextEpochMs);
  return {
    changed: prev.dateKey !== next.dateKey,
    previousDateKey: prev.dateKey,
    nextDateKey: next.dateKey
  };
}

/**
 * Formatea una fecha civil completa en español con tildes:
 * Ejemplo: "Miércoles, 6 de mayo de 2026"
 */
export function formatSpanishLongDate(parts: Pick<CivilDateParts, "year" | "month" | "day" | "isoWeekday">): string {
  const weekday = SPANISH_WEEKDAYS_LONG[parts.isoWeekday];
  const month = SPANISH_MONTHS_LONG[parts.month];
  return `${weekday}, ${parts.day} de ${month} de ${parts.year}`;
}

/**
 * Formatea la hora civil en formato 24h con segundos (`HH:MM:SS`) o corto (`HH:MM`).
 */
export function formatSpanishCivilTime(
  parts: Pick<CivilDateParts, "hour" | "minute" | "second">,
  includeSeconds = true
): string {
  if (!includeSeconds) {
    return `${pad2(parts.hour)}:${pad2(parts.minute)}`;
  }
  return `${pad2(parts.hour)}:${pad2(parts.minute)}:${pad2(parts.second)}`;
}

/**
 * Construye el estado dual de relojes manteniendo estrictamente separados:
 * 1) El reloj por fotogramas de PocketJS (`frameCount`, `virtualElapsedMs`, `simulationHz`).
 * 2) El reloj civil de `America/Guayaquil` (`epochMs`, `civil`).
 *
 * Avanzar fotogramas (`frameCount`) NO altera `epochMs` ni la fecha civil;
 * sólo una actualización explícita del instante civil (`epochMs`) modifica la fecha civil.
 */
export function createDualClockState(params: {
  frameCount: number;
  virtualElapsedMs: number;
  simulationHz: number;
  civilEpochMs: number;
}): DualClockState {
  return {
    frameClock: {
      kind: "pocketjs-frame-clock",
      frameCount: Math.max(0, Math.trunc(params.frameCount)),
      virtualElapsedMs: Math.max(0, Math.trunc(params.virtualElapsedMs)),
      simulationHz: params.simulationHz
    },
    civilClock: {
      kind: "civil-wall-clock",
      timeZone: GUAYAQUIL_TIMEZONE,
      utcOffsetLabel: "UTC-05:00",
      epochMs: Math.trunc(params.civilEpochMs),
      civil: toGuayaquilCivilParts(params.civilEpochMs)
    }
  };
}
