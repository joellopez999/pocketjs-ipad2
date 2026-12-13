// Fase 5 «calendarios reales» (2026-11-11), ruta A: expansión de eventos recurrentes del .ics (RRULE, EXDATE,
// RDATE, RECURRENCE-ID) y eventos cancelados. Todo con .ics FICTICIOS escritos aquí (dominio .invalid): sin red,
// sin Google, sin eventos reales.
import { test, expect, describe } from "bun:test";
import { analizarIcal } from "../backend/lib/ical.js";
import { normalizarIcal } from "../backend/lib/normalizar.js";
import { leerRegla, expandir, MAX_PERIODOS } from "../backend/lib/recurrencia.js";

/** Envuelve VEVENTs en un VCALENDAR (CRLF, como Google) y los normaliza en [desde, hasta). */
function eventos(cuerpo: string, desde = "2026-11-01", hasta = "2026-12-01", o: { correo?: string } = {}) {
  const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Ficticio//ES", cuerpo.trim(), "END:VCALENDAR"].join("\r\n").replace(/\n(?!\r)/g, "\r\n");
  return normalizarIcal(analizarIcal(ics), { calendario: "utm", desde, hasta, correo: o.correo });
}
const ev = (lineas: string[]) => ["BEGIN:VEVENT", ...lineas, "END:VEVENT"].join("\n");
const inicios = (r: { eventos: { inicio: string }[] }) => r.eventos.map((e) => e.inicio);

describe("RRULE: frecuencias, COUNT, UNTIL, INTERVAL", () => {
  test("semanal lunes y miércoles con COUNT=6: la 1.ª instancia es el DTSTART y COUNT cuenta antes de EXDATE", () => {
    const r = eventos(ev(["UID:clase@ejemplo.invalid", "DTSTART;TZID=America/Guayaquil:20261102T090000", "DTEND;TZID=America/Guayaquil:20261102T103000", "RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=6", "EXDATE;TZID=America/Guayaquil:20261104T090000", "SUMMARY:Clase semanal"]));
    expect(inicios(r)).toEqual(["2026-11-02T09:00:00-05:00", "2026-11-09T09:00:00-05:00", "2026-11-11T09:00:00-05:00", "2026-11-16T09:00:00-05:00", "2026-11-18T09:00:00-05:00"]);
    expect(r.eventos.every((e) => e.fin.slice(11, 16) === "10:30")).toBe(true);
    expect(r.avisos).toBe(0);
  });

  test("UNTIL en UTC (como lo escribe Google) es inclusivo; INTERVAL=2 salta semanas", () => {
    const r = eventos(ev(["UID:u@ejemplo.invalid", "DTSTART;TZID=America/Guayaquil:20261103T180000", "DTEND;TZID=America/Guayaquil:20261103T190000", "RRULE:FREQ=WEEKLY;INTERVAL=2;UNTIL=20261201T230000Z", "SUMMARY:Cada dos martes"]), "2026-11-01", "2027-01-01");
    expect(inicios(r)).toEqual(["2026-11-03T18:00:00-05:00", "2026-11-17T18:00:00-05:00", "2026-12-01T18:00:00-05:00"]);
    const corto = eventos(ev(["UID:u2@ejemplo.invalid", "DTSTART;TZID=America/Guayaquil:20261103T180000", "DTEND;TZID=America/Guayaquil:20261103T190000", "RRULE:FREQ=WEEKLY;UNTIL=20261117T225959Z", "SUMMARY:Hasta antes del 17"]));
    expect(inicios(corto)).toEqual(["2026-11-03T18:00:00-05:00", "2026-11-10T18:00:00-05:00"]); // 17 nov 18:00 = 23:00Z > 22:59:59Z
  });

  test("mensual: «segundo martes», «último viernes», «último día» y BYMONTHDAY=31 (salta los meses cortos)", () => {
    const base = (uid: string, rrule: string, dt = "20260113T100000") => ev([`UID:${uid}@ejemplo.invalid`, `DTSTART;TZID=America/Guayaquil:${dt}`, `DTEND;TZID=America/Guayaquil:${dt.slice(0, 9)}110000`, `RRULE:${rrule}`, "SUMMARY:" + uid]);
    const d = (r: { eventos: { inicio: string }[] }) => r.eventos.map((e) => e.inicio.slice(0, 10));
    expect(d(eventos(base("seg", "FREQ=MONTHLY;BYDAY=2TU"), "2026-09-01", "2026-12-31"))).toEqual(["2026-09-08", "2026-10-13", "2026-11-10", "2026-12-08"]);
    expect(d(eventos(base("ult", "FREQ=MONTHLY;BYDAY=-1FR", "20260130T100000"), "2026-09-01", "2026-12-31"))).toEqual(["2026-09-25", "2026-10-30", "2026-11-27", "2026-12-25"]);
    expect(d(eventos(base("fin", "FREQ=MONTHLY;BYMONTHDAY=-1", "20260131T100000"), "2027-01-01", "2027-04-01"))).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
    expect(d(eventos(base("t31", "FREQ=MONTHLY;BYMONTHDAY=31", "20260131T100000"), "2027-01-01", "2027-05-01"))).toEqual(["2027-01-31", "2027-03-31"]);
    // BYSETPOS=-1 sobre los días laborables: el último día hábil del mes.
    expect(d(eventos(base("habil", "FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1", "20260130T100000"), "2026-10-01", "2027-01-01"))).toEqual(["2026-10-30", "2026-11-30", "2026-12-31"]);
  });

  test("anual de todo el día desde 1990 (cumpleaños) y diario cada 2 días desde 2012: salto directo a la ventana", () => {
    const cumple = eventos(ev(["UID:cumple@ejemplo.invalid", "DTSTART;VALUE=DATE:19901115", "DTEND;VALUE=DATE:19901116", "RRULE:FREQ=YEARLY", "SUMMARY:Cumpleaños de Personaje Inventado"]));
    expect(cumple.eventos.map((e) => [e.inicio, e.fin, e.todoElDia])).toEqual([["2026-11-15", "2026-11-16", true]]);
    const bis = eventos(ev(["UID:bis@ejemplo.invalid", "DTSTART;VALUE=DATE:20240229", "RRULE:FREQ=YEARLY", "SUMMARY:29 de febrero"]), "2027-01-01", "2029-01-01");
    expect(bis.eventos.map((e) => e.inicio)).toEqual(["2028-02-29"]); // los años no bisiestos no tienen instancia
    const diario = eventos(ev(["UID:d2@ejemplo.invalid", "DTSTART;TZID=America/Guayaquil:20120102T070000", "DTEND;TZID=America/Guayaquil:20120102T073000", "RRULE:FREQ=DAILY;INTERVAL=2", "SUMMARY:Correr"]), "2026-11-01", "2026-11-08");
    // 2 ene 2012 → 1 nov 2026 son 5417 días (impar): la primera instancia de la ventana es el 2 de noviembre.
    expect(inicios(diario)).toEqual(["2026-11-02T07:00:00-05:00", "2026-11-04T07:00:00-05:00", "2026-11-06T07:00:00-05:00"]);
    expect(diario.avisos).toBe(0);
  });

  test("diario con BYDAY (días laborables) y BYMONTH; RDATE añade instancias sueltas", () => {
    const r = eventos(ev(["UID:lab@ejemplo.invalid", "DTSTART;TZID=America/Guayaquil:20261101T080000", "DTEND;TZID=America/Guayaquil:20261101T081500", "RRULE:FREQ=DAILY;BYDAY=MO,TU,WE,TH,FR;BYMONTH=11", "RDATE;TZID=America/Guayaquil:20261205T080000", "SUMMARY:Firma"]), "2026-11-26", "2026-12-08");
    expect(r.eventos.map((e) => e.inicio.slice(0, 10))).toEqual(["2026-11-26", "2026-11-27", "2026-11-30", "2026-12-05"]);
  });
});

describe("excepciones (RECURRENCE-ID) y cancelados", () => {
  const serie = [
    "UID:serie@ejemplo.invalid",
    "DTSTART;TZID=America/Guayaquil:20261102T090000",
    "DTEND;TZID=America/Guayaquil:20261102T100000",
    "RRULE:FREQ=WEEKLY;COUNT=4",
    "SUMMARY:Reunión semanal",
  ];
  test("una instancia movida sustituye a la original (hora, título y lugar nuevos); su id es el de la instancia original", () => {
    const sinExc = eventos(ev(serie));
    const r = eventos(ev(serie) + "\n" + ev(["UID:serie@ejemplo.invalid", "RECURRENCE-ID;TZID=America/Guayaquil:20261109T090000", "DTSTART;TZID=America/Guayaquil:20261110T150000", "DTEND;TZID=America/Guayaquil:20261110T160000", "SUMMARY:Reunión semanal (movida)", "LOCATION:Sala 3 imaginaria"]));
    expect(r.eventos.map((e) => [e.inicio, e.titulo])).toEqual([
      ["2026-11-02T09:00:00-05:00", "Reunión semanal"],
      ["2026-11-10T15:00:00-05:00", "Reunión semanal (movida)"],
      ["2026-11-16T09:00:00-05:00", "Reunión semanal"],
      ["2026-11-23T09:00:00-05:00", "Reunión semanal"],
    ]);
    expect(r.eventos[1]!.lugar).toBe("Sala 3 imaginaria");
    expect(r.eventos[1]!.id).toBe(sinExc.eventos[1]!.id); // el detalle abierto sigue siendo el mismo evento
  });

  test("una instancia cancelada desaparece; la serie cancelada desaparece entera (con sus excepciones); un evento suelto cancelado también", () => {
    const una = eventos(ev(serie) + "\n" + ev(["UID:serie@ejemplo.invalid", "RECURRENCE-ID;TZID=America/Guayaquil:20261116T090000", "DTSTART;TZID=America/Guayaquil:20261116T090000", "DTEND;TZID=America/Guayaquil:20261116T100000", "STATUS:CANCELLED", "SUMMARY:Reunión semanal"]));
    expect(una.eventos.map((e) => e.inicio.slice(0, 10))).toEqual(["2026-11-02", "2026-11-09", "2026-11-23"]);
    const toda = eventos(ev([...serie, "STATUS:CANCELLED"]) + "\n" + ev(["UID:serie@ejemplo.invalid", "RECURRENCE-ID;TZID=America/Guayaquil:20261109T090000", "DTSTART;TZID=America/Guayaquil:20261110T150000", "DTEND;TZID=America/Guayaquil:20261110T160000", "SUMMARY:Movida"]));
    expect(toda.eventos).toEqual([]);
    const suelto = eventos(ev(["UID:s@ejemplo.invalid", "DTSTART:20261110T150000Z", "DTEND:20261110T160000Z", "STATUS:CANCELLED", "SUMMARY:Cancelado"]));
    expect(suelto.eventos).toEqual([]);
    const confirmado = eventos(ev(["UID:s2@ejemplo.invalid", "DTSTART:20261110T150000Z", "DTEND:20261110T160000Z", "STATUS:CONFIRMED", "SUMMARY:Sí"]));
    expect(confirmado.eventos.length).toBe(1);
  });

  test("excepción sin evento maestro en el feed: se muestra como evento suelto", () => {
    const r = eventos(ev(["UID:huerfana@ejemplo.invalid", "RECURRENCE-ID;TZID=America/Guayaquil:20261109T090000", "DTSTART;TZID=America/Guayaquil:20261109T110000", "DTEND;TZID=America/Guayaquil:20261109T120000", "SUMMARY:Instancia suelta"]));
    expect(r.eventos.map((e) => e.inicio)).toEqual(["2026-11-09T11:00:00-05:00"]);
  });
});

describe("reglas no admitidas y topes", () => {
  test("FREQ=HOURLY, BYHOUR o BYWEEKNO: solo la primera instancia y un aviso (nunca un error)", () => {
    for (const rrule of ["FREQ=HOURLY;COUNT=5", "FREQ=DAILY;BYHOUR=9,15", "FREQ=YEARLY;BYWEEKNO=20", "FREQ=WEEKLY;BYDAY=XX"]) {
      expect(leerRegla(rrule).admitida).toBe(false);
      const r = eventos(ev(["UID:na@ejemplo.invalid", "DTSTART;TZID=America/Guayaquil:20261110T090000", "DTEND;TZID=America/Guayaquil:20261110T100000", "RRULE:" + rrule, "SUMMARY:Rara"]));
      expect(r.eventos.map((e) => e.inicio)).toEqual(["2026-11-10T09:00:00-05:00"]);
      expect(r.avisos).toBe(1);
    }
  });

  test("COUNT enorme desde 1990: corta en MAX_PERIODOS con un aviso, sin colgarse", () => {
    expect(MAX_PERIODOS).toBe(10000);
    const t0 = performance.now();
    const r = eventos(ev(["UID:largo@ejemplo.invalid", "DTSTART;TZID=America/Guayaquil:19900101T080000", "DTEND;TZID=America/Guayaquil:19900101T083000", "RRULE:FREQ=DAILY;COUNT=50000", "SUMMARY:Sin fin"]));
    expect(r.avisos).toBe(1);
    expect(r.eventos).toEqual([]); // 10 000 días desde 1990 no llegan a 2026
    expect(performance.now() - t0).toBeLessThan(2000);
  });

  test("expandir directamente: DTSTART fuera de la regla cuenta como 1.ª instancia (como Google)", () => {
    const p0 = Date.UTC(2026, 10, 13, 10); // viernes 13 (no es el último viernes)
    const r = expandir({ inicioPared: p0, regla: leerRegla("FREQ=MONTHLY;BYDAY=-1FR;COUNT=2"), desdePared: p0 - 86400000, hastaPared: Date.UTC(2027, 0, 1) });
    expect(r.inicios.map((p) => new Date(p).toISOString().slice(0, 10))).toEqual(["2026-11-13", "2026-11-27"]);
  });
});
