import { simulationHz, virtualNow } from "@pocketjs/framework/clock";
import { Text, View } from "@pocketjs/framework/components";
import { reportAppAction } from "@pocketjs/framework/host";
import { onFrame } from "@pocketjs/framework/lifecycle";
import { createMemo, createSignal, For, Show } from "@pocketjs/framework/solid";
import {
  buildCalendarScreenViewModel,
  type DayColumnViewModel,
  jumpToGuayaquilMidnightTestEpoch
} from "./calendar/calendar-model";
import {
  didCivilDayChange,
  SPANISH_GLYPH_MANIFEST
} from "./calendar/civil-time";
import {
  type CalendarEventCategory,
  DEFAULT_REFERENCE_GUAYAQUIL_EPOCH_MS,
  type FictitiousCalendarEvent
} from "./calendar/fictitious-data";

/**
 * Referencia explícita al manifiesto de glifos en español con tildes y eñes
 * para garantizar que el compilador AOT de fuentes (`bake-font.ts`) hornee
 * cada codepoint en el paquete `.pak` de iPad 2.
 */
const BAKED_SPANISH_GLYPHS_ANCHOR = SPANISH_GLYPH_MANIFEST;

function categoryCardClass(category: CalendarEventCategory): string {
  switch (category) {
    case "academico":
      return "w-full rounded-md border border-sky-400 bg-sky-950 p-1.5 flex-col gap-1";
    case "cultura":
      return "w-full rounded-md border border-amber-500 bg-amber-950 p-1.5 flex-col gap-1";
    case "salud":
      return "w-full rounded-md border border-emerald-500 bg-emerald-950 p-1.5 flex-col gap-1";
    case "comunidad":
      return "w-full rounded-md border border-slate-700 bg-indigo-950 p-1.5 flex-col gap-1";
    case "tecnico":
      return "w-full rounded-md border border-slate-700 bg-slate-800 p-1.5 flex-col gap-1";
  }
}

function categoryBadgeText(category: CalendarEventCategory): string {
  switch (category) {
    case "academico":
      return "Académico";
    case "cultura":
      return "Cultura y Ñ";
    case "salud":
      return "Salud";
    case "comunidad":
      return "Comunidad";
    case "tecnico":
      return "Técnico iOS";
  }
}

export function App() {
  // Reloj civil (America/Guayaquil UTC-05:00) estrictamente independiente del reloj de fotogramas.
  const [civilEpochMs, setCivilEpochMs] = createSignal<number>(
    DEFAULT_REFERENCE_GUAYAQUIL_EPOCH_MS
  );
  const [weekOffset, setWeekOffset] = createSignal<number>(0);
  const [selectedDateKey, setSelectedDateKey] = createSignal<string | undefined>(undefined);
  const [lastRolloverNotice, setLastRolloverNotice] = createSignal<string>(
    "Sin cambio de día civil reciente"
  );

  // Reloj por fotogramas de PocketJS (CADisplayLink 60 Hz): sólo para telemetría visual/UI,
  // jamás se utiliza para calcular ni avanzar la fecha civil de America/Guayaquil.
  const [frameCount, setFrameCount] = createSignal<number>(0);
  const [virtualElapsedMs, setVirtualElapsedMs] = createSignal<number>(0);

  onFrame(() => {
    setFrameCount((c) => c + 1);
    setVirtualElapsedMs(Math.trunc(virtualNow()));
  });

  const viewModel = createMemo(() =>
    buildCalendarScreenViewModel({
      civilEpochMs: civilEpochMs(),
      weekOffset: weekOffset(),
      selectedDateKey: selectedDateKey(),
      frameCount: frameCount(),
      virtualElapsedMs: virtualElapsedMs(),
      simulationHz: simulationHz()
    })
  );

  function advanceCivilTimeByMs(deltaMs: number, actionTag: string) {
    const prevEpoch = civilEpochMs();
    const nextEpoch = prevEpoch + deltaMs;
    const rollover = didCivilDayChange(prevEpoch, nextEpoch);
    setCivilEpochMs(nextEpoch);
    if (rollover.changed) {
      setLastRolloverNotice(
        `Cambio de día civil detectado: ${rollover.previousDateKey} → ${rollover.nextDateKey}`
      );
      setSelectedDateKey(rollover.nextDateKey);
    }
    reportAppAction(actionTag);
  }

  function handlePrevWeek() {
    setWeekOffset((w) => w - 1);
    reportAppAction("semana-anterior");
  }

  function handleNextWeek() {
    setWeekOffset((w) => w + 1);
    reportAppAction("semana-siguiente");
  }

  function handleReturnToday() {
    setWeekOffset(0);
    setSelectedDateKey(viewModel().todayPanel.todayDateKey);
    reportAppAction("volver-a-hoy");
  }

  function handlePrepareMidnightRollover() {
    const target = jumpToGuayaquilMidnightTestEpoch(civilEpochMs());
    setCivilEpochMs(target);
    setLastRolloverNotice("Reloj civil situado en 23:59:58 (America/Guayaquil)");
    reportAppAction("preparar-medianoche");
  }

  function handleSelectDay(dateKey: string) {
    setSelectedDateKey(dateKey);
    reportAppAction(`seleccionar-dia:${dateKey}`);
  }

  return (
    <View class="w-[1024px] h-[768px] bg-slate-950 flex-col overflow-hidden font-sans">
      {/* 1. Cintillo superior de seguridad: etiquetado explícito de DATOS FICTICIOS y separación de relojes */}
      <View class="w-full h-[52px] bg-amber-950 px-3 py-1.5 flex-row items-center justify-between shrink-0">
        <View class="flex-row items-center gap-2">
          <View class="rounded bg-amber-500 px-2 py-1">
            <Text class="text-base font-bold text-slate-950">[DATOS FICTICIOS]</Text>
          </View>
          <Text class="text-base font-semibold text-amber-300">
            Calendario Semanal iPad 2 (1024×768 · Densidad 1) — Sin Google ni eventos reales
          </Text>
        </View>
        <View class="flex-row items-center gap-3">
          <Text class="text-sm font-mono text-slate-300">
            {`Fotogramas: #${viewModel().dualClock.frameClock.frameCount} (${viewModel().dualClock.frameClock.simulationHz} Hz)`}
          </Text>
          <Text class="text-sm font-mono text-sky-300">
            {`Hora civil Guayaquil: ${viewModel().todayPanel.civilTimeLabel}`}
          </Text>
        </View>
      </View>

      <View class="w-full h-[1px] bg-slate-800 shrink-0" />

      {/* 2. Barra de navegación semanal con letras grandes y controles de verificación de cambio de día */}
      <View class="w-full h-[64px] bg-slate-900 px-3 py-2 flex-row items-center justify-between shrink-0">
        <View class="flex-col gap-1">
          <Text class="text-2xl font-bold text-white">
            {`Semana: ${viewModel().week.headerTitle}`}
          </Text>
          <Text class="text-sm text-slate-300">
            {`Huso fijo: ${viewModel().todayPanel.timeZoneLabel} · ${lastRolloverNotice()}`}
          </Text>
        </View>

        <View class="flex-row items-center gap-2">
          <View
            class="rounded-md border border-slate-700 bg-slate-800 px-3 py-2"
            onTap={handlePrevWeek}
          >
            <Text class="text-base font-semibold text-white">« Semana ant.</Text>
          </View>
          <View
            class="rounded-md border border-sky-400 bg-sky-600 px-3 py-2"
            onTap={handleReturnToday}
          >
            <Text class="text-base font-bold text-white">Ir a Hoy</Text>
          </View>
          <View
            class="rounded-md border border-slate-700 bg-slate-800 px-3 py-2"
            onTap={handleNextWeek}
          >
            <Text class="text-base font-semibold text-white">Semana sig. »</Text>
          </View>
          <View
            class="rounded-md border border-amber-500 bg-amber-950 px-2.5 py-2"
            onTap={handlePrepareMidnightRollover}
          >
            <Text class="text-sm font-semibold text-amber-300">23:59:58</Text>
          </View>
          <View
            class="rounded-md border border-emerald-500 bg-emerald-950 px-2.5 py-2"
            onTap={() => advanceCivilTimeByMs(5000, "avanzar-5s-civil")}
          >
            <Text class="text-sm font-semibold text-emerald-300">+5 s civil</Text>
          </View>
        </View>
      </View>

      <View class="w-full h-[1px] bg-slate-800 shrink-0" />

      {/* 3. Cuerpo principal horizontal: Rejilla semanal de 7 columnas (714px) + Panel lateral "Hoy" (310px) */}
      <View class="w-full flex-1 flex-row overflow-hidden">
        {/* Rejilla semanal de 7 días (Lunes a Domingo), 7 x 102px = 714px exactos */}
        <View class="w-[714px] h-full flex-row overflow-hidden shrink-0">
          <For each={viewModel().columns}>
            {(col: DayColumnViewModel) => (
              <View
                class={
                  col.cell.isToday
                    ? "w-[102px] h-full bg-slate-900 border border-sky-400 flex-col overflow-hidden shrink-0"
                    : col.isSelectedFocusDay
                      ? "w-[102px] h-full bg-slate-900 border border-amber-500 flex-col overflow-hidden shrink-0"
                      : "w-[102px] h-full bg-slate-950 border border-slate-800 flex-col overflow-hidden shrink-0"
                }
                onTap={() => handleSelectDay(col.cell.dateKey)}
              >
                {/* Cabecera del día de la semana con letras grandes */}
                <View
                  class={
                    col.cell.isToday
                      ? "w-full h-[72px] bg-sky-950 px-1.5 py-1.5 flex-col items-center justify-center shrink-0"
                      : "w-full h-[72px] bg-slate-900 px-1.5 py-1.5 flex-col items-center justify-center shrink-0"
                  }
                >
                  <Text
                    class={
                      col.cell.isToday
                        ? "text-base font-bold text-sky-300"
                        : "text-base font-semibold text-slate-300"
                    }
                  >
                    {col.cell.weekdayNameShort}
                  </Text>
                  <View class="flex-row items-center gap-1">
                    <Text class="text-2xl font-bold text-white">{`${col.cell.day}`}</Text>
                    <Show when={col.cell.isToday}>
                      <View class="rounded bg-sky-600 px-1 py-0.5">
                        <Text class="text-sm font-bold text-white">HOY</Text>
                      </View>
                    </Show>
                  </View>
                </View>

                <View class="w-full h-[1px] bg-slate-800 shrink-0" />

                {/* Cintillo fijo para eventos de Día Completo (`allDay: true`) */}
                <View class="w-full h-[96px] bg-slate-900 p-1 flex-col gap-1 overflow-hidden shrink-0">
                  <Text class="text-sm font-bold text-amber-300">Día completo</Text>
                  <Show
                    when={col.allDayEvents.length > 0}
                    fallback={
                      <Text class="text-sm text-slate-400">Sin evento</Text>
                    }
                  >
                    <For each={col.allDayEvents}>
                      {(ev: FictitiousCalendarEvent) => (
                        <View class="w-full rounded bg-amber-950 border border-amber-500 px-1 py-0.5">
                          <Text class="text-sm font-semibold text-amber-300">
                            {ev.title}
                          </Text>
                        </View>
                      )}
                    </For>
                  </Show>
                </View>

                <View class="w-full h-[1px] bg-slate-800 shrink-0" />

                {/* Columna de eventos con horario en el día */}
                <View class="w-full flex-1 p-1 flex-col gap-1.5 overflow-hidden">
                  <Show
                    when={col.timedEvents.length > 0}
                    fallback={
                      <View class="w-full p-1">
                        <Text class="text-base text-slate-400">Libre</Text>
                      </View>
                    }
                  >
                    <For each={col.timedEvents}>
                      {(ev: FictitiousCalendarEvent) => (
                        <View class={categoryCardClass(ev.category)}>
                          <Text class="text-sm font-bold text-sky-300">
                            {`${ev.startTime ?? ""}–${ev.endTime ?? ""}`}
                          </Text>
                          <Text class="text-base font-bold text-white">
                            {ev.title}
                          </Text>
                          <Text class="text-sm text-slate-300">
                            {ev.location}
                          </Text>
                        </View>
                      )}
                    </For>
                  </Show>
                </View>
              </View>
            )}
          </For>
        </View>

        {/* Panel lateral derecho "Hoy" (310px de ancho) con tipografía grande para lectura cómoda en iPad 2 */}
        <View class="w-[310px] h-full bg-slate-900 border border-slate-700 p-3 flex-col gap-2.5 overflow-hidden shrink-0">
          {/* Encabezado del panel Hoy */}
          <View class="w-full rounded-lg bg-sky-950 border border-sky-400 p-2.5 flex-col gap-1 shrink-0">
            <View class="flex-row items-center justify-between">
              <Text class="text-xl font-bold text-sky-300">PANEL HOY</Text>
              <View class="rounded bg-amber-500 px-1.5 py-0.5">
                <Text class="text-sm font-bold text-slate-950">FICTICIO</Text>
              </View>
            </View>
            <Text class="text-lg font-bold text-white">
              {viewModel().todayPanel.todayLongLabel}
            </Text>
            <View class="flex-row items-center justify-between mt-1">
              <Text class="text-2xl font-mono font-bold text-amber-300">
                {viewModel().todayPanel.civilTimeLabel}
              </Text>
              <Text class="text-sm font-semibold text-slate-200">
                America/Guayaquil
              </Text>
            </View>
          </View>

          {/* Indicador del día enfocado si el usuario tocó otra columna de la semana */}
          <Show when={!viewModel().todayPanel.isFocusSameAsToday}>
            <View class="w-full rounded-md bg-amber-950 border border-amber-500 px-2.5 py-1.5 flex-col shrink-0">
              <Text class="text-sm font-bold text-amber-300">
                Día inspeccionado en la vista:
              </Text>
              <Text class="text-base font-bold text-white">
                {viewModel().todayPanel.focusLongLabel}
              </Text>
            </View>
          </Show>

          {/* Eventos de día completo en el panel Hoy */}
          <View class="w-full flex-col gap-1.5 shrink-0">
            <Text class="text-lg font-bold text-amber-300">
              {`Día completo (${viewModel().todayPanel.allDayEvents.length})`}
            </Text>
            <Show
              when={viewModel().todayPanel.allDayEvents.length > 0}
              fallback={
                <Text class="text-base text-slate-300">
                  Sin eventos de día completo.
                </Text>
              }
            >
              <For each={viewModel().todayPanel.allDayEvents}>
                {(ev: FictitiousCalendarEvent) => (
                  <View class="w-full rounded-md bg-amber-950 border border-amber-500 p-2 flex-col gap-1">
                    <View class="flex-row items-center justify-between">
                      <Text class="text-sm font-bold text-amber-300">
                        {`${ev.badge} · DÍA COMPLETO`}
                      </Text>
                      <Text class="text-sm font-semibold text-slate-200">
                        {categoryBadgeText(ev.category)}
                      </Text>
                    </View>
                    <Text class="text-lg font-bold text-white">{ev.title}</Text>
                    <Text class="text-base text-slate-200">{ev.location}</Text>
                  </View>
                )}
              </For>
            </Show>
          </View>

          <View class="w-full h-[1px] bg-slate-800 shrink-0" />

          {/* Agenda detallada por horas en el panel Hoy */}
          <View class="w-full flex-1 flex-col gap-1.5 overflow-hidden">
            <Text class="text-lg font-bold text-sky-300">
              {`Agenda por horas (${viewModel().todayPanel.timedEvents.length})`}
            </Text>
            <Show
              when={viewModel().todayPanel.timedEvents.length > 0}
              fallback={
                <Text class="text-base text-slate-300">
                  No hay actividades ficticias con hora para este día.
                </Text>
              }
            >
              <For each={viewModel().todayPanel.timedEvents}>
                {(ev: FictitiousCalendarEvent) => (
                  <View class="w-full rounded-md bg-slate-800 border border-slate-700 p-2 flex-col gap-1">
                    <View class="flex-row items-center justify-between">
                      <Text class="text-base font-mono font-bold text-sky-300">
                        {`${ev.startTime ?? ""} – ${ev.endTime ?? ""}`}
                      </Text>
                      <Text class="text-sm font-bold text-amber-300">
                        {ev.badge}
                      </Text>
                    </View>
                    <Text class="text-lg font-bold text-white">{ev.title}</Text>
                    <Text class="text-base text-slate-300">{ev.location}</Text>
                  </View>
                )}
              </For>
            </Show>
          </View>

          {/* Pie técnico con ancla de glifos en español y separación de relojes */}
          <View class="w-full rounded bg-slate-950 border border-slate-800 px-2 py-1 flex-col shrink-0">
            <Text class="text-sm text-slate-400">
              {`Glifos ES horneados: áéíóúñÑü¡¿ (${BAKED_SPANISH_GLYPHS_ANCHOR.length} cars)`}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}
