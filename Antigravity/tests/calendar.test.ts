import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  addCivilDays,
  buildCivilWeek,
  createDualClockState,
  didCivilDayChange,
  formatSpanishCivilTime,
  formatSpanishLongDate,
  fromGuayaquilCivilParts,
  GUAYAQUIL_TIMEZONE,
  SPANISH_GLYPH_MANIFEST,
  toGuayaquilCivilParts
} from "../src/calendar/civil-time";
import {
  DEFAULT_REFERENCE_GUAYAQUIL_EPOCH_MS,
  eventOccursOnDate,
  FICTITIOUS_CALENDAR_EVENTS,
  FICTITIOUS_DATA_BANNER,
  getAllDayEventsForDate,
  getTimedEventsForDate
} from "../src/calendar/fictitious-data";
import {
  buildCalendarScreenViewModel,
  jumpToGuayaquilMidnightTestEpoch
} from "../src/calendar/calendar-model";
import {
  admitIpad2Surface,
  type Ios9SysrootManifest,
  validateExternalAppDescriptor,
  verifyIos9SysrootManifest
} from "../programs/ipad2/ipad2-ios9-contract";

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`FALLO DE PRUEBA: ${message}`);
  }
}

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (actual !== expected) {
    throw new Error(
      `FALLO DE PRUEBA: ${message}\n  Esperado: ${JSON.stringify(expected)}\n  Recibido: ${JSON.stringify(actual)}`
    );
  }
}

interface TestCase {
  name: string;
  fn: () => void;
}

const tests: TestCase[] = [
  {
    name: "1. Conversión exacta de epoch UTC a hora civil America/Guayaquil (UTC-05:00)",
    fn: () => {
      // 2026-05-06T14:30:00Z debe ser 2026-05-06 09:30:00 en America/Guayaquil (Miércoles = 3)
      const utcMs = Date.UTC(2026, 4, 6, 14, 30, 0);
      assertEqual(utcMs, DEFAULT_REFERENCE_GUAYAQUIL_EPOCH_MS, "Epoch de referencia coincide con UTC");
      const parts = toGuayaquilCivilParts(utcMs);
      assertEqual(parts.year, 2026, "Año civil");
      assertEqual(parts.month, 5, "Mes civil");
      assertEqual(parts.day, 6, "Día civil");
      assertEqual(parts.hour, 9, "Hora civil Guayaquil");
      assertEqual(parts.minute, 30, "Minuto civil Guayaquil");
      assertEqual(parts.second, 0, "Segundo civil Guayaquil");
      assertEqual(parts.isoWeekday, 3, "Miércoles es isoWeekday 3");
      assertEqual(parts.dateKey, "2026-05-06", "dateKey YYYY-MM-DD");
      assertEqual(parts.timeZone, GUAYAQUIL_TIMEZONE, "Huso America/Guayaquil");
      assertEqual(
        formatSpanishLongDate(parts),
        "Miércoles, 6 de mayo de 2026",
        "Formato largo en español con tilde en Miércoles"
      );
      assertEqual(formatSpanishCivilTime(parts, true), "09:30:00", "Formato hora HH:MM:SS");
    }
  },
  {
    name: "2. Transición exacta de día civil a medianoche de America/Guayaquil (05:00:00Z UTC)",
    fn: () => {
      // En Guayaquil (UTC-05:00):
      // 2026-05-06 23:59:59 = 2026-05-07T04:59:59Z
      // 2026-05-07 00:00:00 = 2026-05-07T05:00:00Z
      const beforeMidnightMs = fromGuayaquilCivilParts(2026, 5, 6, 23, 59, 59);
      const atMidnightMs = fromGuayaquilCivilParts(2026, 5, 7, 0, 0, 0);

      assertEqual(atMidnightMs - beforeMidnightMs, 1000, "Diferencia de 1 segundo exacto");
      assertEqual(beforeMidnightMs, Date.UTC(2026, 4, 7, 4, 59, 59), "23:59:59 Guayaquil es 04:59:59Z UTC");
      assertEqual(atMidnightMs, Date.UTC(2026, 4, 7, 5, 0, 0), "00:00:00 Guayaquil es 05:00:00Z UTC");

      // Verificar que a las 00:00:00Z UTC todavía es el día anterior (19:00:00) en Guayaquil
      const utcMidnight = Date.UTC(2026, 4, 7, 0, 0, 0);
      const guayaquilAtUtcMidnight = toGuayaquilCivilParts(utcMidnight);
      assertEqual(guayaquilAtUtcMidnight.dateKey, "2026-05-06", "A las 00:00Z UTC sigue siendo 6 de mayo en Guayaquil");
      assertEqual(guayaquilAtUtcMidnight.hour, 19, "A las 00:00Z UTC son las 19:00 en Guayaquil");

      const change = didCivilDayChange(beforeMidnightMs, atMidnightMs);
      assertEqual(change.changed, true, "Debe detectar cambio de día civil");
      assertEqual(change.previousDateKey, "2026-05-06", "Día previo 2026-05-06");
      assertEqual(change.nextDateKey, "2026-05-07", "Día siguiente 2026-05-07");

      const noChange = didCivilDayChange(
        fromGuayaquilCivilParts(2026, 5, 6, 18, 59, 59),
        fromGuayaquilCivilParts(2026, 5, 6, 19, 0, 1)
      );
      assertEqual(noChange.changed, false, "Cruzar 00:00Z UTC (19:00 Guayaquil) NO cambia el día civil local");
    }
  },
  {
    name: "3. Cálculo de semana civil ISO (Lunes a Domingo), cambios de mes/año y bisiestos",
    fn: () => {
      const week = buildCivilWeek("2026-05-06", "2026-05-06");
      assertEqual(week.weekStartKey, "2026-05-04", "Semana inicia en Lunes 2026-05-04");
      assertEqual(week.weekEndKey, "2026-05-10", "Semana termina en Domingo 2026-05-10");
      assertEqual(week.headerTitle, "4 – 10 de mayo de 2026", "Título de cabecera semanal");
      assertEqual(week.days.length, 7, "7 columnas en la vista semanal");
      assertEqual(week.days[2].weekdayNameLong, "Miércoles", "Día 3 es Miércoles con tilde");
      assertEqual(week.days[5].weekdayNameLong, "Sábado", "Día 6 es Sábado con tilde");
      assertEqual(week.days[2].isToday, true, "Miércoles 6 marcado como Hoy");
      assertEqual(week.days[0].isToday, false, "Lunes 4 no es Hoy");

      // Semana que cruza fin de mes (abril -> mayo 2026)
      const crossMonth = buildCivilWeek("2026-04-29", "2026-05-06");
      assertEqual(crossMonth.weekStartKey, "2026-04-27", "Inicio Lunes 27 de abril");
      assertEqual(crossMonth.weekEndKey, "2026-05-03", "Fin Domingo 3 de mayo");
      assertEqual(crossMonth.headerTitle, "27 de abr – 3 de may de 2026", "Título inter-mensual");

      // Año bisiesto 2024 (29 de febrero) vs no bisiesto 2026
      assertEqual(addCivilDays("2024-02-28", 1), "2024-02-29", "2024 es bisiesto");
      assertEqual(addCivilDays("2024-02-29", 1), "2024-03-01", "Día tras 29-feb-2024 es 01-mar");
      assertEqual(addCivilDays("2026-02-28", 1), "2026-03-01", "2026 no es bisiesto");
    }
  },
  {
    name: "4. Eventos de día completo (un día y multi-día) y ordenamiento de eventos con hora",
    fn: () => {
      // Evento multi-día 2026-05-05 al 2026-05-07
      const feria = FICTITIOUS_CALENDAR_EVENTS.find((e) => e.id === "fic-allday-feria-libro")!;
      assert(Boolean(feria), "Existe evento fic-allday-feria-libro");
      assertEqual(feria.allDay, true, "Es evento de día completo");
      assertEqual(eventOccursOnDate(feria, "2026-05-04"), false, "No ocurre el lunes 4");
      assertEqual(eventOccursOnDate(feria, "2026-05-05"), true, "Ocurre el martes 5");
      assertEqual(eventOccursOnDate(feria, "2026-05-06"), true, "Ocurre el miércoles 6");
      assertEqual(eventOccursOnDate(feria, "2026-05-07"), true, "Ocurre el jueves 7");
      assertEqual(eventOccursOnDate(feria, "2026-05-08"), false, "No ocurre el viernes 8");

      // Miércoles 6 tiene 2 eventos de día completo y 4 eventos por hora ordenados
      const wedAllDay = getAllDayEventsForDate(FICTITIOUS_CALENDAR_EVENTS, "2026-05-06");
      assertEqual(wedAllDay.length, 2, "Miércoles 6 tiene 2 eventos de día completo");

      const wedTimed = getTimedEventsForDate(FICTITIOUS_CALENDAR_EVENTS, "2026-05-06");
      assertEqual(wedTimed.length, 4, "Miércoles 6 tiene 4 eventos con horario");
      assertEqual(wedTimed[0].startTime, "08:00", "Primer evento 08:00");
      assertEqual(wedTimed[1].startTime, "10:00", "Segundo evento 10:00");
      assertEqual(wedTimed[2].startTime, "12:30", "Tercer evento 12:30");
      assertEqual(wedTimed[3].startTime, "16:30", "Cuarto evento 16:30");
    }
  },
  {
    name: "5. Separación estricta entre reloj por fotogramas (60 Hz) y reloj civil (America/Guayaquil)",
    fn: () => {
      const fixedCivilEpoch = fromGuayaquilCivilParts(2026, 5, 6, 23, 59, 59);
      // Avanzamos 100 000 fotogramas (~27 minutos de animación a 60 Hz) sin cambiar civilEpochMs:
      const stateFrame0 = createDualClockState({
        frameCount: 0,
        virtualElapsedMs: 0,
        simulationHz: 60,
        civilEpochMs: fixedCivilEpoch
      });
      const stateFrame100k = createDualClockState({
        frameCount: 100_000,
        virtualElapsedMs: 1_666_667,
        simulationHz: 60,
        civilEpochMs: fixedCivilEpoch
      });

      assertEqual(
        stateFrame0.civilClock.civil.dateKey,
        "2026-05-06",
        "Fecha civil en fotograma 0"
      );
      assertEqual(
        stateFrame100k.civilClock.civil.dateKey,
        "2026-05-06",
        "Avanzar 100 000 fotogramas NO altera la fecha civil si el reloj civil no avanzó"
      );
      assertEqual(
        stateFrame100k.frameClock.frameCount,
        100_000,
        "El contador de fotogramas sí registra los 100 000 cuadros"
      );

      // Función de salto de prueba a medianoche (23:59:58) y avance civil de 5 segundos:
      const jumpEpoch = jumpToGuayaquilMidnightTestEpoch(DEFAULT_REFERENCE_GUAYAQUIL_EPOCH_MS);
      const jumpParts = toGuayaquilCivilParts(jumpEpoch);
      assertEqual(jumpParts.dateKey, "2026-05-06", "Sigue en 2026-05-06 a las 23:59:58");
      assertEqual(formatSpanishCivilTime(jumpParts, true), "23:59:58", "Hora exacta 23:59:58");

      const after5s = toGuayaquilCivilParts(jumpEpoch + 5000);
      assertEqual(after5s.dateKey, "2026-05-07", "Tras +5s civiles pasa a 2026-05-07");
      assertEqual(formatSpanishCivilTime(after5s, true), "00:00:03", "Hora exacta 00:00:03");
    }
  },
  {
    name: "6. Etiquetado explícito de DATOS FICTICIOS y presencia de tildes y eñes (ñ/Ñ)",
    fn: () => {
      assert(FICTITIOUS_DATA_BANNER.includes("DATOS FICTICIOS"), "Banner declara DATOS FICTICIOS");
      assert(FICTITIOUS_CALENDAR_EVENTS.length >= 15, "Conjunto rico de eventos ficticios");
      for (const ev of FICTITIOUS_CALENDAR_EVENTS) {
        assertEqual(ev.isFictitious, true, `Evento ${ev.id} tiene isFictitious=true`);
        assertEqual(ev.badge, "[FICTICIO]", `Evento ${ev.id} tiene badge [FICTICIO]`);
      }
      const requiredSpanishChars = ["á", "é", "í", "ó", "ú", "Á", "É", "ñ", "Ñ", "¡", "¿"];
      for (const ch of requiredSpanishChars) {
        assert(
          SPANISH_GLYPH_MANIFEST.includes(ch),
          `SPANISH_GLYPH_MANIFEST incluye el carácter español '${ch}'`
        );
      }
    }
  },
  {
    name: "7. Contrato de vista 1024×768 densidad 1, límite táctil de 10 bits y validez de clases PocketJS",
    fn: () => {
      const vm = buildCalendarScreenViewModel({
        civilEpochMs: DEFAULT_REFERENCE_GUAYAQUIL_EPOCH_MS,
        weekOffset: 0,
        frameCount: 120,
        virtualElapsedMs: 2000,
        simulationHz: 60
      });
      assertEqual(vm.viewport.width, 1024, "Ancho lógico 1024");
      assertEqual(vm.viewport.height, 768, "Alto lógico 768");
      assertEqual(vm.viewport.rasterDensity, 1, "Densidad 1");
      assertEqual(vm.columns.length, 7, "7 columnas en modelo de pantalla");
      assertEqual(vm.todayPanel.todayDateKey, "2026-05-06", "Panel Hoy apunta a 2026-05-06");

      const appJson = JSON.parse(readFileSync(resolve(__dirname, "../pocket.app.json"), "utf8"));
      const hostJson = JSON.parse(
        readFileSync(resolve(__dirname, "../hosts/ipad2-ios9-dev/pocket.host.json"), "utf8")
      );
      assertEqual(appJson.pocket, 2, "pocket.app.json pocket 2");
      assertEqual(appJson.app.framework, "solid", "app.framework solid");
      assertEqual(appJson.app.tickHz, 60, "app.tickHz 60");
      assertEqual(appJson.app.viewport.fixed.logical[0][0], 1024, "logical viewport width 1024");
      assertEqual(appJson.app.viewport.fixed.logical[0][1], 768, "logical viewport height 768");
      assertEqual(hostJson.display.rasterDensity, 1, "host display.rasterDensity 1");
      assertEqual(hostJson.panel.primary[0], 1024, "panel.primary[0] === 1024");
      assertEqual(hostJson.panel.primary[1], 768, "panel.primary[1] === 768");
      const maxCoord = 1 << hostJson.input.coordinateBits;
      assert(
        hostJson.panel.primary[0] <= maxCoord && hostJson.panel.primary[1] <= maxCoord,
        `1024x768 cabe dentro del límite de ${hostJson.input.coordinateBits} bits (${maxCoord})`
      );
    }
  },
  {
    name: "8. Contrato aislado ipad2-ios9-dev: admisión 1024×768@1, Info.plist iOS 9.3, descriptor externo y rechazo de placeholders sysroot",
    fn: () => {
      // Admisión de superficies en ipad2-ios9-dev
      const landscapeOk = admitIpad2Surface(1024, 768, 1);
      assertEqual(landscapeOk.admitted, true, "Admite 1024x768 @ 1x");
      assertEqual(landscapeOk.isLandscape, true, "1024x768 es horizontal");

      const portraitOk = admitIpad2Surface(768, 1024, 1);
      assertEqual(portraitOk.admitted, true, "Admite 768x1024 @ 1x");
      assertEqual(portraitOk.isLandscape, false, "768x1024 es vertical");

      const ipodRejected = admitIpad2Surface(320, 480, 2);
      assertEqual(ipodRejected.admitted, false, "Rechaza 320x480 @ 2x en el perfil ipad2-ios9-dev");

      const overflowRejected = admitIpad2Surface(1025, 768, 1);
      assertEqual(overflowRejected.admitted, false, "Rechaza >1024 por límite de 10 bits táctiles");

      // Descriptor externo ipad2-app.json cumple los 9 EXTERNAL_FIELDS de upstream
      const extDesc = JSON.parse(
        readFileSync(resolve(__dirname, "../programs/ipad2/ipad2-app.json"), "utf8")
      );
      const descValidation = validateExternalAppDescriptor(extDesc);
      assertEqual(descValidation.valid, true, "ipad2-app.json contiene los 9 campos EXTERNAL_FIELDS");

      // Plantilla ios9-manifest.unverified.json debe ser bloqueada (no se aceptan placeholders como validación)
      const unverifiedManifest = JSON.parse(
        readFileSync(resolve(__dirname, "../programs/ipad2/ios9-manifest.unverified.json"), "utf8")
      ) as Ios9SysrootManifest;
      const manifestCheck = verifyIos9SysrootManifest(unverifiedManifest);
      assertEqual(
        manifestCheck.readyForLink,
        false,
        "Manifiesto sin insumo real iOS 9.3.5 debe ser rechazado (no placeholders)"
      );
      assert(
        manifestCheck.blockers.length >= 7,
        "Reporta bloqueo por shared cache y por cada uno de los 6 stubs .tbd sin verificar"
      );
    }
  }
];

let passed = 0;
console.log("=== EJECUCIÓN DE PRUEBAS AUTOMATIZADAS: CALENDARIO POCKETJS iPad 2 ===");
for (const t of tests) {
  t.fn();
  passed += 1;
  console.log(`[PASS] ${t.name}`);
}
console.log(`=== RESULTADO FINAL: ${passed}/${tests.length} PRUEBAS SUPERADAS ===`);
