// Fase 5 «calendarios reales» (2026-11-11), ruta A: zonas horarias (America/Guayaquil, UTC, hora flotante,
// New York con cambio de horario, TZID de Outlook), eventos de todo el día y saneado del texto. .ics FICTICIOS.
import { test, expect, describe } from "bun:test";
import { analizarIcal, desplegar, propiedad, desescapar, duracion } from "../backend/lib/ical.js";
import { normalizarIcal, idCorto, TOPES_V2 } from "../backend/lib/normalizar.js";
import { instanteDeLocal, desfaseMin, isoSalida, zonaValida } from "../backend/lib/zonas.js";

function eventos(cuerpo: string, desde = "2026-11-01", hasta = "2026-12-01", o: { correo?: string; calendario?: string } = {}) {
  const ics = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\n" + cuerpo.trim().replace(/\r?\n/g, "\r\n") + "\r\nEND:VCALENDAR\r\n";
  return normalizarIcal(analizarIcal(ics), { calendario: o.calendario ?? "personal", desde, hasta, correo: o.correo });
}
const ev = (lineas: string[]) => ["BEGIN:VEVENT", ...lineas, "END:VEVENT"].join("\n");

describe("zonas horarias", () => {
  test("Guayaquil (TZID), UTC (Z) y hora flotante dan el mismo instante en la salida −05:00", () => {
    const r = eventos([
      ev(["UID:a@ejemplo.invalid", "DTSTART;TZID=America/Guayaquil:20261110T090000", "DTEND;TZID=America/Guayaquil:20261110T100000", "SUMMARY:Guayaquil"]),
      ev(["UID:b@ejemplo.invalid", "DTSTART:20261110T140000Z", "DTEND:20261110T150000Z", "SUMMARY:UTC"]),
      ev(["UID:c@ejemplo.invalid", "DTSTART:20261110T090000", "DTEND:20261110T100000", "SUMMARY:Flotante"]),
    ].join("\n"));
    expect(r.eventos.map((e) => [e.titulo, e.inicio, e.fin])).toEqual([
      ["Flotante", "2026-11-10T09:00:00-05:00", "2026-11-10T10:00:00-05:00"],
      ["Guayaquil", "2026-11-10T09:00:00-05:00", "2026-11-10T10:00:00-05:00"],
      ["UTC", "2026-11-10T09:00:00-05:00", "2026-11-10T10:00:00-05:00"],
    ]);
    expect(r.avisos).toBe(0);
  });

  test("reunión semanal 9:00 de New York: 8:00 en Guayaquil con horario de verano, 9:00 sin él (cambios del 1 nov 2026 y 14 mar 2027)", () => {
    const serie = ev(["UID:ny@ejemplo.invalid", "DTSTART;TZID=America/New_York:20261019T090000", "DTEND;TZID=America/New_York:20261019T100000", "RRULE:FREQ=WEEKLY", "SUMMARY:Llamada NY"]);
    expect(eventos(serie, "2026-10-19", "2026-11-10").eventos.map((e) => e.inicio)).toEqual(["2026-10-19T08:00:00-05:00", "2026-10-26T08:00:00-05:00", "2026-11-02T09:00:00-05:00", "2026-11-09T09:00:00-05:00"]);
    expect(eventos(serie, "2027-03-08", "2027-03-23").eventos.map((e) => e.inicio)).toEqual(["2027-03-08T09:00:00-05:00", "2027-03-15T08:00:00-05:00", "2027-03-22T08:00:00-05:00"]);
  });

  test("conversión local → instante: Guayaquil fijo −300; hora inexistente de primavera avanza; ambigua de otoño toma la primera", () => {
    expect(zonaValida("America/Guayaquil")).toBe(true);
    expect(zonaValida("SA Pacific Standard Time")).toBe(false);
    expect(desfaseMin("America/Guayaquil", Date.UTC(2026, 6, 1))).toBe(-300);
    expect(instanteDeLocal("America/Guayaquil", { y: 2026, m: 11, d: 9, h: 10, mi: 0, s: 0 })).toBe(Date.UTC(2026, 10, 9, 15));
    expect(instanteDeLocal(-300, { y: 2026, m: 11, d: 9, h: 10, mi: 0, s: 0 })).toBe(Date.UTC(2026, 10, 9, 15));
    expect(isoSalida(instanteDeLocal("America/New_York", { y: 2027, m: 3, d: 14, h: 2, mi: 30, s: 0 }))).toBe("2027-03-14T02:30:00-05:00"); // 2:30 no existe → 3:30 EDT
    expect(isoSalida(instanteDeLocal("America/New_York", { y: 2026, m: 11, d: 1, h: 1, mi: 30, s: 0 }))).toBe("2026-11-01T00:30:00-05:00"); // 1:30 EDT (la primera)
  });

  test("TZID de Outlook con VTIMEZONE de un solo desfase: se usa ese desfase; TZID desconocida sin VTIMEZONE: Guayaquil y un aviso", () => {
    const vtz = ["BEGIN:VTIMEZONE", "TZID:SA Pacific Standard Time", "BEGIN:STANDARD", "DTSTART:16010101T000000", "TZOFFSETFROM:-0500", "TZOFFSETTO:-0500", "END:STANDARD", "END:VTIMEZONE"].join("\n");
    const ok = eventos(vtz + "\n" + ev(["UID:o@ejemplo.invalid", "DTSTART;TZID=SA Pacific Standard Time:20261110T090000", "DTEND;TZID=SA Pacific Standard Time:20261110T100000", "SUMMARY:Invitación de Outlook"]));
    expect([ok.eventos[0]!.inicio, ok.avisos]).toEqual(["2026-11-10T09:00:00-05:00", 0]);
    const madrid = ["BEGIN:VTIMEZONE", "TZID:Hora de Madrid", "BEGIN:STANDARD", "TZOFFSETTO:+0100", "END:STANDARD", "END:VTIMEZONE"].join("\n");
    const fijo = eventos(madrid + "\n" + ev(["UID:m@ejemplo.invalid", 'DTSTART;TZID="Hora de Madrid":20261110T150000', 'DTEND;TZID="Hora de Madrid":20261110T160000', "SUMMARY:Desde Madrid"]));
    expect(fijo.eventos[0]!.inicio).toBe("2026-11-10T09:00:00-05:00");
    const raro = eventos(ev(["UID:x@ejemplo.invalid", "DTSTART;TZID=Zona/Inventada:20261110T090000", "DTEND;TZID=Zona/Inventada:20261110T100000", "SUMMARY:Zona rara"]));
    expect([raro.eventos[0]!.inicio, raro.avisos > 0]).toEqual(["2026-11-10T09:00:00-05:00", true]);
  });

  test("un evento que cruza la medianoche o el borde de la ventana entra si se solapa con ella", () => {
    const r = eventos(ev(["UID:n@ejemplo.invalid", "DTSTART;TZID=America/Guayaquil:20261031T220000", "DTEND;TZID=America/Guayaquil:20261101T020000", "SUMMARY:Noche"]));
    expect(r.eventos.map((e) => [e.inicio, e.fin])).toEqual([["2026-10-31T22:00:00-05:00", "2026-11-01T02:00:00-05:00"]]);
    expect(eventos(ev(["UID:n2@ejemplo.invalid", "DTSTART;TZID=America/Guayaquil:20261031T200000", "DTEND;TZID=America/Guayaquil:20261101T000000", "SUMMARY:Antes"])).eventos).toEqual([]);
  });
});

describe("todo el día", () => {
  test("1 día, varios días (fin EXCLUSIVO), sin DTEND (1 día) y DURATION P3D", () => {
    const r = eventos([
      ev(["UID:t1@ejemplo.invalid", "DTSTART;VALUE=DATE:20261112", "DTEND;VALUE=DATE:20261113", "SUMMARY:Feriado ficticio"]),
      ev(["UID:t2@ejemplo.invalid", "DTSTART;VALUE=DATE:20261120", "DTEND;VALUE=DATE:20261123", "SUMMARY:Congreso de 3 días"]),
      ev(["UID:t3@ejemplo.invalid", "DTSTART;VALUE=DATE:20261125", "SUMMARY:Sin fin"]),
      ev(["UID:t4@ejemplo.invalid", "DTSTART;VALUE=DATE:20261127", "DURATION:P3D", "SUMMARY:Con duración"]),
    ].join("\n"));
    expect(r.eventos.map((e) => [e.titulo, e.inicio, e.fin, e.todoElDia])).toEqual([
      ["Feriado ficticio", "2026-11-12", "2026-11-13", true],
      ["Congreso de 3 días", "2026-11-20", "2026-11-23", true],
      ["Sin fin", "2026-11-25", "2026-11-26", true],
      ["Con duración", "2026-11-27", "2026-11-30", true],
    ]);
  });

  test("todo el día en el borde: termina el día 1 (exclusivo) → fuera; empieza el día anterior a la ventana y sigue → dentro", () => {
    expect(eventos(ev(["UID:b1@ejemplo.invalid", "DTSTART;VALUE=DATE:20261031", "DTEND;VALUE=DATE:20261101", "SUMMARY:Fuera"])).eventos).toEqual([]);
    expect(eventos(ev(["UID:b2@ejemplo.invalid", "DTSTART;VALUE=DATE:20261030", "DTEND;VALUE=DATE:20261103", "SUMMARY:Dentro"])).eventos.length).toBe(1);
  });

  test("con hora: DURATION PT1H30M; sin DTEND ni DURATION → 1 minuto (para que el iPad lo pinte)", () => {
    const r = eventos([
      ev(["UID:d1@ejemplo.invalid", "DTSTART;TZID=America/Guayaquil:20261110T090000", "DURATION:PT1H30M", "SUMMARY:Con duración"]),
      ev(["UID:d2@ejemplo.invalid", "DTSTART;TZID=America/Guayaquil:20261110T120000", "SUMMARY:Recordatorio"]),
    ].join("\n"));
    expect(r.eventos.map((e) => [e.inicio, e.fin])).toEqual([["2026-11-10T09:00:00-05:00", "2026-11-10T10:30:00-05:00"], ["2026-11-10T12:00:00-05:00", "2026-11-10T12:01:00-05:00"]]);
    expect(duracion("P1W")).toEqual({ dias: 7, ms: 0 });
    expect(duracion("PT15M")).toEqual({ dias: 0, ms: 900000 });
    expect(duracion("P")).toBeNull();
  });
});

describe("texto, privacidad e identificadores", () => {
  test("líneas plegadas, parámetros entre comillas y escapes \\n \\, \\; \\\\", () => {
    expect(desplegar("SUMMARY:Hola\r\n  mundo\r\nX:1\n\tdos")).toEqual(["SUMMARY:Hola mundo", "X:1dos"]);
    expect(propiedad('ATTENDEE;CN="Pérez: Ana";PARTSTAT=DECLINED:mailto:ana@ejemplo.invalid')).toEqual({ nombre: "ATTENDEE", params: { CN: "Pérez: Ana", PARTSTAT: "DECLINED" }, valor: "mailto:ana@ejemplo.invalid" });
    expect(desescapar("a\\, b\\; c\\\\d\\ne")).toBe("a, b; c\\d\ne");
    const r = eventos(ev(["UID:e@ejemplo.invalid", "DTSTART:20261110T140000Z", "DTEND:20261110T150000Z", "SUMMARY:Revisión\\, versión 2\\; final", "LOCATION:Aula 1\\, piso 2", "DESCRIPTION:<p>Línea uno</p><br>Línea dos &amp; tres\\nCuatro"]));
    expect(r.eventos[0]).toMatchObject({ titulo: "Revisión, versión 2; final", lugar: "Aula 1, piso 2", descripcion: "Línea uno Línea dos & tres Cuatro" });
  });

  test("la descripción corta se recorta a 200 con «…»; sin título → «(Sin título)»; vacíos fuera; VALARM no pisa la descripción", () => {
    const r = eventos(ev(["UID:l@ejemplo.invalid", "DTSTART:20261110T140000Z", "DTEND:20261110T150000Z", "DESCRIPTION:" + "palabra ".repeat(80), "LOCATION:   ", "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Recordatorio de la alarma", "TRIGGER:-PT10M", "END:VALARM"]));
    const e = r.eventos[0]!;
    expect(TOPES_V2.descripcion).toBe(200);
    expect(e.descripcion!.length).toBe(200);
    expect(e.descripcion!.endsWith("…")).toBe(true);
    expect(e.titulo).toBe("(Sin título)");
    expect("lugar" in e).toBe(false);
    expect(e.descripcion).not.toContain("alarma");
  });

  test("id: 16 hex estables, distintos por instancia y por calendario, sin el UID de Google; sin asistentes ni correos en la salida", () => {
    const cuerpo = ev(["UID:secreto-uid-123@google.com", "DTSTART;TZID=America/Guayaquil:20261102T090000", "DTEND;TZID=America/Guayaquil:20261102T100000", "RRULE:FREQ=WEEKLY;COUNT=2", "ORGANIZER;CN=Jefa:mailto:jefa@ejemplo.invalid", "ATTENDEE;CN=Ana:mailto:ana@ejemplo.invalid", "SUMMARY:Serie"]);
    const a = eventos(cuerpo);
    const b = eventos(cuerpo);
    const otro = eventos(cuerpo, undefined, undefined, { calendario: "utm" });
    expect(a.eventos.map((e) => e.id)).toEqual(b.eventos.map((e) => e.id));
    expect(a.eventos[0]!.id).toMatch(/^[0-9a-f]{16}$/);
    expect(a.eventos[0]!.id).not.toBe(a.eventos[1]!.id);
    expect(a.eventos[0]!.id).not.toBe(otro.eventos[0]!.id);
    expect(idCorto("utm", "x", "")).toBe(idCorto("utm", "x", ""));
    const json = JSON.stringify(a.eventos);
    for (const no of ["secreto-uid", "@", "Jefa", "Ana", "mailto"]) expect(json).not.toContain(no);
    expect(Object.keys(a.eventos[0]!).sort()).toEqual(["calendario", "fin", "id", "inicio", "titulo", "todoElDia"]);
  });

  test("invitaciones rechazadas: se ocultan SOLO si el backend conoce el correo del dueño (CORREO_<CAL>)", () => {
    const cuerpo = ev(["UID:inv@ejemplo.invalid", "DTSTART:20261110T140000Z", "DTEND:20261110T150000Z", "ATTENDEE;PARTSTAT=DECLINED:mailto:Joel.Ficticio@ejemplo.invalid", "ATTENDEE;PARTSTAT=ACCEPTED:mailto:otra@ejemplo.invalid", "SUMMARY:Invitación rechazada"]);
    expect(eventos(cuerpo).eventos.length).toBe(1);
    expect(eventos(cuerpo, undefined, undefined, { correo: "joel.ficticio@ejemplo.invalid" }).eventos).toEqual([]);
    expect(eventos(cuerpo, undefined, undefined, { correo: "otra@ejemplo.invalid" }).eventos.length).toBe(1);
  });

  test("entradas rotas: sin UID o sin DTSTART se ignoran; líneas sin «:» no rompen; .ics vacío → nada", () => {
    const r = eventos([ev(["DTSTART:20261110T140000Z", "SUMMARY:Sin UID"]), ev(["UID:z@ejemplo.invalid", "SUMMARY:Sin inicio"]), "LINEA ROTA SIN DOS PUNTOS", ev(["UID:ok@ejemplo.invalid", "DTSTART:20261110T140000Z", "DTEND:20261110T150000Z", "SUMMARY:Bien"])].join("\n"));
    expect(r.eventos.map((e) => e.titulo)).toEqual(["Bien"]);
    expect(analizarIcal("").eventos).toEqual([]);
  });
});

describe("UTM con dirección iCal PÚBLICA (solo libre/ocupado, 2026-11-11)", () => {
  const busy = (uid: string, resumen: string | null, extra: string[] = []) =>
    ev([`UID:${uid}@ejemplo.invalid`, "DTSTART:20261110T140000Z", "DTEND:20261110T150000Z", ...(resumen === null ? [] : ["SUMMARY:" + resumen]), ...extra]);

  test("«Busy», «Ocupado» o sin título en la UTM → «Ocupado», sin lugar ni notas aunque vinieran", () => {
    const r = eventos([busy("a", "Busy"), busy("b", "Ocupado", ["LOCATION:Aula 1", "DESCRIPTION:no debería salir"]), busy("c", null), busy("d", "busy")].join("\n"), undefined, undefined, { calendario: "utm" });
    expect(r.eventos.map((e) => e.titulo)).toEqual(["Ocupado", "Ocupado", "Ocupado", "Ocupado"]);
    for (const e of r.eventos) expect(Object.keys(e).sort()).toEqual(["calendario", "fin", "id", "inicio", "titulo", "todoElDia"]);
    expect(r.eventos.map((e) => e.calendario)).toEqual(["utm", "utm", "utm", "utm"]);
  });

  test("libre/ocupado también en todo el día y en recurrentes; ids distintos por instancia", () => {
    const r = eventos([
      ev(["UID:td@ejemplo.invalid", "DTSTART;VALUE=DATE:20261112", "DTEND;VALUE=DATE:20261113", "SUMMARY:Busy"]),
      ev(["UID:rec@ejemplo.invalid", "DTSTART;TZID=America/Guayaquil:20261102T090000", "DTEND;TZID=America/Guayaquil:20261102T100000", "RRULE:FREQ=WEEKLY;COUNT=2", "SUMMARY:Busy"]),
    ].join("\n"), undefined, undefined, { calendario: "utm" });
    expect(r.eventos.map((e) => [e.titulo, e.inicio])).toEqual([["Ocupado", "2026-11-02T09:00:00-05:00"], ["Ocupado", "2026-11-09T09:00:00-05:00"], ["Ocupado", "2026-11-12"]]);
    expect(new Set(r.eventos.map((e) => e.id)).size).toBe(3);
  });

  test("en despacho y personal un «Busy» también es «Ocupado», pero un evento sin título sigue siendo «(Sin título)»", () => {
    const p = eventos([busy("a", "Busy"), busy("b", null), busy("c", "Busy meeting")].join("\n"));
    expect(p.eventos.map((e) => e.titulo).sort()).toEqual(["(Sin título)", "Busy meeting", "Ocupado"]);
  });
});
