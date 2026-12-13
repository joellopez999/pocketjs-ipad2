import { simulationHz, virtualNow } from "@pocketjs/framework/clock";
import { Text, View } from "@pocketjs/framework/components";
import { onFrame } from "@pocketjs/framework/lifecycle";
import { createMemo, createSignal, For, Show } from "@pocketjs/framework/solid";
import { buildThreeColumnCalendarViewModel } from "./calendar/calendar-model";
import {
  type CivilMonthGrid,
  type MonthDayCell,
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
const BAKED_SPANISH_GLYPHS_ANCHOR = SPANISH_GLYPH_MANIFEST + "BateríaMañana";

const MINI_WEEKDAY_LABELS = ["L", "M", "X", "J", "V", "S", "D"] as const;

function categoryCardClass(category: CalendarEventCategory): string {
  switch (category) {
    case "academico":
      return "w-full rounded-md border border-sky-400 bg-sky-950 p-2 flex-col gap-1";
    case "cultura":
      return "w-full rounded-md border border-amber-500 bg-amber-950 p-2 flex-col gap-1";
    case "salud":
      return "w-full rounded-md border border-emerald-500 bg-emerald-950 p-2 flex-col gap-1";
    case "comunidad":
      return "w-full rounded-md border border-slate-700 bg-indigo-950 p-2 flex-col gap-1";
    case "tecnico":
      return "w-full rounded-md border border-slate-700 bg-slate-800 p-2 flex-col gap-1";
  }
}

function MiniMonthBlock(props: { readonly grid: CivilMonthGrid; readonly label: string }) {
  return (
    <View class="w-full flex-1 bg-slate-900 rounded-lg border border-slate-800 p-2.5 flex-col gap-1.5 overflow-hidden">
      <View class="w-full flex-row items-center justify-between">
        <Text class="text-lg font-bold text-white">{props.grid.title}</Text>
        <Text class="text-sm font-semibold text-sky-300">{props.label}</Text>
      </View>

      <View class="w-full flex-row justify-between px-0.5">
        <For each={MINI_WEEKDAY_LABELS}>
          {(wd: string) => (
            <View class="w-[38px] items-center justify-center">
              <Text class="text-sm font-bold text-slate-400">{wd}</Text>
            </View>
          )}
        </For>
      </View>

      <View class="w-full h-[1px] bg-slate-800" />

      <View class="w-full flex-1 flex-col justify-between">
        <For each={props.grid.weeks}>
          {(weekRow: readonly MonthDayCell[]) => (
            <View class="w-full flex-row justify-between px-0.5">
              <For each={weekRow}>
                {(cell: MonthDayCell) => (
                  <View
                    class={
                      cell.isToday
                        ? "w-[38px] h-[34px] rounded bg-sky-600 border border-sky-400 items-center justify-center"
                        : cell.inCurrentMonth
                          ? "w-[38px] h-[34px] rounded bg-slate-950 items-center justify-center"
                          : "w-[38px] h-[34px] rounded items-center justify-center"
                    }
                  >
                    <Text
                      class={
                        cell.isToday
                          ? "text-base font-bold text-white"
                          : cell.inCurrentMonth
                            ? "text-base font-semibold text-slate-200"
                            : "text-sm text-slate-600"
                      }
                    >
                      {`${cell.day}`}
                    </Text>
                  </View>
                )}
              </For>
            </View>
          )}
        </For>
      </View>
    </View>
  );
}

export function App() {
  // Reloj civil (America/Guayaquil UTC-05:00) estrictamente independiente del reloj de fotogramas.
  const [civilEpochMs] = createSignal<number>(DEFAULT_REFERENCE_GUAYAQUIL_EPOCH_MS);
  // Nivel de batería desacoplado (PocketJS host.ts no expone op nativa de batería iOS todavía).
  const [batteryLevel] = createSignal<number>(84);

  // Reloj por fotogramas de PocketJS (CADisplayLink 60 Hz): sólo telemetría visual.
  const [frameCount, setFrameCount] = createSignal<number>(0);
  const [virtualElapsedMs, setVirtualElapsedMs] = createSignal<number>(0);

  onFrame(() => {
    setFrameCount((c) => c + 1);
    setVirtualElapsedMs(Math.trunc(virtualNow()));
  });

  const viewModel = createMemo(() =>
    buildThreeColumnCalendarViewModel({
      civilEpochMs: civilEpochMs(),
      frameCount: frameCount(),
      virtualElapsedMs: virtualElapsedMs(),
      simulationHz: simulationHz(),
      batteryLevelPercent: batteryLevel()
    })
  );

  return (
    <View class="w-[1024px] h-[768px] bg-slate-950 flex-col overflow-hidden font-sans">
      {/* Área principal de 3 columnas: 30% (307px) | 40% (410px) | 30% (307px) = 1024px */}
      <View class="w-full h-[724px] flex-row overflow-hidden shrink-0">
        {/* Columna izquierda (30% = 307px): Mes actual arriba y Mes siguiente debajo */}
        <View class="w-[307px] h-full bg-slate-950 border border-slate-800 p-2.5 flex-col gap-2.5 overflow-hidden shrink-0">
          <MiniMonthBlock grid={viewModel().leftColumn.currentMonth} label="Mes actual" />
          <MiniMonthBlock grid={viewModel().leftColumn.nextMonth} label="Mes siguiente" />
        </View>

        {/* Columna centro (40% = 410px): Día actual */}
        <View class="w-[410px] h-full bg-slate-900 border border-sky-400 p-3 flex-col gap-2.5 overflow-hidden shrink-0">
          <View class="w-full rounded-lg bg-sky-950 border border-sky-400 p-3 flex-col gap-1 shrink-0">
            <View class="flex-row items-center justify-between">
              <Text class="text-xl font-bold text-sky-300">DÍA ACTUAL · HOY</Text>
              <View class="rounded bg-amber-500 px-2 py-0.5">
                <Text class="text-sm font-bold text-slate-950">FICTICIO</Text>
              </View>
            </View>
            <Text class="text-2xl font-bold text-white">
              {viewModel().centerColumn.longDateLabel}
            </Text>
            <View class="flex-row items-center justify-between mt-1">
              <Text class="text-2xl font-mono font-bold text-amber-300">
                {viewModel().civilTimeLabel}
              </Text>
              <Text class="text-sm font-semibold text-slate-200">
                America/Guayaquil
              </Text>
            </View>
          </View>

          <View class="w-full flex-col gap-1.5 shrink-0">
            <Text class="text-lg font-bold text-amber-300">
              {`Día completo (${viewModel().centerColumn.allDayEvents.length})`}
            </Text>
            <Show
              when={viewModel().centerColumn.allDayEvents.length > 0}
              fallback={
                <Text class="text-base text-slate-400">Sin eventos de día completo.</Text>
              }
            >
              <For each={viewModel().centerColumn.allDayEvents}>
                {(ev: FictitiousCalendarEvent) => (
                  <View class="w-full rounded-md bg-amber-950 border border-amber-500 p-2 flex-col gap-0.5">
                    <Text class="text-sm font-bold text-amber-300">
                      {`${ev.badge} · DÍA COMPLETO`}
                    </Text>
                    <Text class="text-lg font-bold text-white">{ev.title}</Text>
                    <Text class="text-base text-slate-200">{ev.location}</Text>
                  </View>
                )}
              </For>
            </Show>
          </View>

          <View class="w-full h-[1px] bg-slate-800 shrink-0" />

          <View class="w-full flex-1 flex-col gap-2 overflow-hidden">
            <Text class="text-lg font-bold text-sky-300">
              {`Agenda del día (${viewModel().centerColumn.timedEvents.length})`}
            </Text>
            <Show
              when={viewModel().centerColumn.timedEvents.length > 0}
              fallback={
                <Text class="text-base text-slate-400">Sin eventos con horario.</Text>
              }
            >
              <For each={viewModel().centerColumn.timedEvents}>
                {(ev: FictitiousCalendarEvent) => (
                  <View class={categoryCardClass(ev.category)}>
                    <View class="flex-row items-center justify-between">
                      <Text class="text-base font-mono font-bold text-sky-300">
                        {`${ev.startTime ?? ""} – ${ev.endTime ?? ""}`}
                      </Text>
                      <Text class="text-sm font-bold text-amber-300">{ev.badge}</Text>
                    </View>
                    <Text class="text-lg font-bold text-white">{ev.title}</Text>
                    <Text class="text-base text-slate-300">{ev.location}</Text>
                  </View>
                )}
              </For>
            </Show>
          </View>
        </View>

        {/* Columna derecha (30% = 307px): Día siguiente */}
        <View class="w-[307px] h-full bg-slate-950 border border-slate-800 p-3 flex-col gap-2.5 overflow-hidden shrink-0">
          <View class="w-full rounded-lg bg-slate-900 border border-slate-700 p-3 flex-col gap-1 shrink-0">
            <View class="flex-row items-center justify-between">
              <Text class="text-lg font-bold text-emerald-300">DÍA SIGUIENTE</Text>
              <View class="rounded bg-amber-500 px-1.5 py-0.5">
                <Text class="text-sm font-bold text-slate-950">FICTICIO</Text>
              </View>
            </View>
            <Text class="text-xl font-bold text-white">
              {viewModel().rightColumn.longDateLabel}
            </Text>
          </View>

          <View class="w-full flex-col gap-1.5 shrink-0">
            <Text class="text-lg font-bold text-amber-300">
              {`Día completo (${viewModel().rightColumn.allDayEvents.length})`}
            </Text>
            <Show
              when={viewModel().rightColumn.allDayEvents.length > 0}
              fallback={
                <Text class="text-base text-slate-400">Sin eventos de día completo.</Text>
              }
            >
              <For each={viewModel().rightColumn.allDayEvents}>
                {(ev: FictitiousCalendarEvent) => (
                  <View class="w-full rounded-md bg-amber-950 border border-amber-500 p-2 flex-col gap-0.5">
                    <Text class="text-sm font-bold text-amber-300">
                      {`${ev.badge} · DÍA COMPLETO`}
                    </Text>
                    <Text class="text-base font-bold text-white">{ev.title}</Text>
                    <Text class="text-sm text-slate-200">{ev.location}</Text>
                  </View>
                )}
              </For>
            </Show>
          </View>

          <View class="w-full h-[1px] bg-slate-800 shrink-0" />

          <View class="w-full flex-1 flex-col gap-2 overflow-hidden">
            <Text class="text-lg font-bold text-emerald-300">
              {`Agenda del día (${viewModel().rightColumn.timedEvents.length})`}
            </Text>
            <Show
              when={viewModel().rightColumn.timedEvents.length > 0}
              fallback={
                <Text class="text-base text-slate-400">Sin eventos con horario.</Text>
              }
            >
              <For each={viewModel().rightColumn.timedEvents}>
                {(ev: FictitiousCalendarEvent) => (
                  <View class={categoryCardClass(ev.category)}>
                    <View class="flex-row items-center justify-between">
                      <Text class="text-base font-mono font-bold text-sky-300">
                        {`${ev.startTime ?? ""} – ${ev.endTime ?? ""}`}
                      </Text>
                      <Text class="text-sm font-bold text-amber-300">{ev.badge}</Text>
                    </View>
                    <Text class="text-base font-bold text-white">{ev.title}</Text>
                    <Text class="text-sm text-slate-300">{ev.location}</Text>
                  </View>
                )}
              </For>
            </Show>
          </View>
        </View>
      </View>

      {/* Barra inferior (44px): Nivel de batería + hora civil + datos ficticios + reloj de fotogramas */}
      <View class="w-full h-[44px] bg-slate-900 border border-slate-800 px-3 flex-row items-center justify-between shrink-0">
        <View class="flex-row items-center gap-2.5">
          <View class="rounded bg-amber-500 px-2 py-0.5">
            <Text class="text-sm font-bold text-slate-950">[DATOS FICTICIOS]</Text>
          </View>
          <Text class="text-sm text-slate-300">
            {`iPad 2 · 1024×768 · America/Guayaquil (UTC-05:00) · ${BAKED_SPANISH_GLYPHS_ANCHOR.length > 0 ? "ES" : ""}`}
          </Text>
        </View>

        <View class="flex-row items-center gap-4">
          <Text class="text-sm font-mono text-slate-400">
            {`Fotogramas: #${viewModel().dualClock.frameClock.frameCount} (${viewModel().dualClock.frameClock.simulationHz} Hz)`}
          </Text>
          <View class="flex-row items-center gap-2 rounded bg-emerald-950 border border-emerald-500 px-2.5 py-1">
            <View class="w-[14px] h-[10px] rounded bg-emerald-400" />
            <Text class="text-base font-bold text-emerald-300">
              {viewModel().battery.label}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}
