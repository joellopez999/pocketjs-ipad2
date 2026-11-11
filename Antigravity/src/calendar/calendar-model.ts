import {
  addCivilDays,
  buildCivilWeek,
  type CivilDateParts,
  type CivilWeekRange,
  createDualClockState,
  type DualClockState,
  formatSpanishCivilTime,
  formatSpanishLongDate,
  toGuayaquilCivilParts,
  type WeekDayCell
} from "./civil-time";
import {
  FICTITIOUS_CALENDAR_EVENTS,
  FICTITIOUS_DATA_BANNER,
  type FictitiousCalendarEvent,
  getAllDayEventsForDate,
  getTimedEventsForDate
} from "./fictitious-data";

export interface DayColumnViewModel {
  readonly cell: WeekDayCell;
  readonly isSelectedFocusDay: boolean;
  readonly allDayEvents: readonly FictitiousCalendarEvent[];
  readonly timedEvents: readonly FictitiousCalendarEvent[];
}

export interface TodayPanelViewModel {
  readonly todayDateKey: string;
  readonly todayLongLabel: string;
  readonly civilTimeLabel: string;
  readonly timeZoneLabel: string;
  readonly focusDateKey: string;
  readonly focusLongLabel: string;
  readonly isFocusSameAsToday: boolean;
  readonly allDayEvents: readonly FictitiousCalendarEvent[];
  readonly timedEvents: readonly FictitiousCalendarEvent[];
  readonly totalEventsCount: number;
}

export interface CalendarScreenViewModel {
  readonly viewport: {
    readonly width: 1024;
    readonly height: 768;
    readonly rasterDensity: 1;
  };
  readonly fictitiousBanner: string;
  readonly dualClock: DualClockState;
  readonly week: CivilWeekRange;
  readonly columns: readonly [
    DayColumnViewModel,
    DayColumnViewModel,
    DayColumnViewModel,
    DayColumnViewModel,
    DayColumnViewModel,
    DayColumnViewModel,
    DayColumnViewModel
  ];
  readonly todayPanel: TodayPanelViewModel;
}

export interface BuildCalendarViewModelInput {
  readonly civilEpochMs: number;
  readonly weekOffset: number;
  readonly selectedDateKey?: string;
  readonly frameCount: number;
  readonly virtualElapsedMs: number;
  readonly simulationHz: number;
  readonly events?: readonly FictitiousCalendarEvent[];
}

/**
 * Construye el modelo completo de la vista semanal horizontal 1024×768 densidad 1
 * y del panel lateral "Hoy", manteniendo separado el reloj civil de America/Guayaquil
 * respecto al reloj por fotogramas de PocketJS.
 */
export function buildCalendarScreenViewModel(
  input: BuildCalendarViewModelInput
): CalendarScreenViewModel {
  const events = input.events ?? FICTITIOUS_CALENDAR_EVENTS;
  const dualClock = createDualClockState({
    frameCount: input.frameCount,
    virtualElapsedMs: input.virtualElapsedMs,
    simulationHz: input.simulationHz,
    civilEpochMs: input.civilEpochMs
  });

  const todayCivil: CivilDateParts = dualClock.civilClock.civil;
  const todayDateKey = todayCivil.dateKey;
  const referenceDateKey = addCivilDays(todayDateKey, input.weekOffset * 7);
  const week = buildCivilWeek(referenceDateKey, todayDateKey);

  const focusDateKey = input.selectedDateKey ?? todayDateKey;
  const columns = week.days.map((cell): DayColumnViewModel => ({
    cell,
    isSelectedFocusDay: cell.dateKey === focusDateKey,
    allDayEvents: getAllDayEventsForDate(events, cell.dateKey),
    timedEvents: getTimedEventsForDate(events, cell.dateKey)
  })) as unknown as CalendarScreenViewModel["columns"];

  const focusCell = week.days.find((d) => d.dateKey === focusDateKey);
  const focusLongLabel = focusCell
    ? formatSpanishLongDate({
        year: focusCell.year,
        month: focusCell.month,
        day: focusCell.day,
        isoWeekday: focusCell.isoWeekday
      })
    : formatSpanishLongDate(todayCivil);

  const panelAllDay = getAllDayEventsForDate(events, focusDateKey);
  const panelTimed = getTimedEventsForDate(events, focusDateKey);

  return {
    viewport: {
      width: 1024,
      height: 768,
      rasterDensity: 1
    },
    fictitiousBanner: FICTITIOUS_DATA_BANNER,
    dualClock,
    week,
    columns,
    todayPanel: {
      todayDateKey,
      todayLongLabel: formatSpanishLongDate(todayCivil),
      civilTimeLabel: formatSpanishCivilTime(todayCivil, true),
      timeZoneLabel: "America/Guayaquil (UTC-05:00)",
      focusDateKey,
      focusLongLabel,
      isFocusSameAsToday: focusDateKey === todayDateKey,
      allDayEvents: panelAllDay,
      timedEvents: panelTimed,
      totalEventsCount: panelAllDay.length + panelTimed.length
    }
  };
}

/**
 * Calcula un instante civil de prueba justo antes de la medianoche de America/Guayaquil
 * (`23:59:58` del día civil actual) para verificar de forma interactiva o automatizada
 * la transición de día civil (`23:59:59` -> `00:00:00`).
 */
export function jumpToGuayaquilMidnightTestEpoch(currentEpochMs: number): number {
  const civil = toGuayaquilCivilParts(currentEpochMs);
  const midnightMinus2s =
    currentEpochMs +
    ((23 - civil.hour) * 3600 + (59 - civil.minute) * 60 + (58 - civil.second)) * 1000;
  return midnightMinus2s;
}
