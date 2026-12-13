// Fase 5 «calendarios reales» (2026-11-11): endpoint GET /api/calendario del backend (ruta A, iCal secreto).
// Autenticación por clave del iPad, validación del rango, caché de 5 minutos, calendarios caídos, tamaño y
// que NINGÚN secreto (clave ni dirección iCal) salga en respuestas ni registros. Sin red: la descarga se inyecta
// y todos los valores son de ejemplo (dominio .invalid), no secretos.
import { test, expect, describe } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { crearManejador, mismaClave, descargarIcs, ajustarTamano, CACHE_MS, COPIA_MAX_MS, MAX_EVENTOS, MAX_DIAS, MAX_RESPUESTA_BYTES } from "../backend/lib/manejador.js";
import { normalizarRespuesta } from "../src/data/contrato.js";
import salud from "../backend/api/salud.js";

const RAIZ = resolve(import.meta.dir, "..");
const CLAVE = "clave-de-ejemplo-ficticia-0123456789abcdef"; // ≥ 32: valor de prueba, no es un secreto
const URLS = {
  utm: "https://calendario.ejemplo.invalid/ical/utm-privado-ficticio/basic.ics",
  despacho: "https://calendario.ejemplo.invalid/ical/despacho-privado-ficticio/basic.ics",
  personal: "https://calendario.ejemplo.invalid/ical/personal-privado-ficticio/basic.ics",
};
const ENTORNO = { CLAVE_IPAD: CLAVE, ICAL_UTM: URLS.utm, ICAL_DESPACHO: URLS.despacho, ICAL_PERSONAL: URLS.personal };
const AHORA = Date.UTC(2026, 10, 9, 15, 0);

const ics = (...eventos: string[]) => ["BEGIN:VCALENDAR", "VERSION:2.0", ...eventos, "END:VCALENDAR"].join("\r\n");
const vevent = (uid: string, titulo: string, inicio: string, fin: string) =>
  ["BEGIN:VEVENT", `UID:${uid}@ejemplo.invalid`, `DTSTART;TZID=America/Guayaquil:${inicio}`, `DTEND;TZID=America/Guayaquil:${fin}`, `SUMMARY:${titulo}`, "END:VEVENT"].join("\r\n");
const FEEDS: Record<string, string> = {
  [URLS.utm]: ics(vevent("u1", "Clase de Derecho Procesal (ficticia)", "20261109T080000", "20261109T100000"), ["BEGIN:VEVENT", "UID:u2@ejemplo.invalid", "DTSTART;TZID=America/Guayaquil:20261103T180000", "DTEND;TZID=America/Guayaquil:20261103T190000", "RRULE:FREQ=WEEKLY;COUNT=3", "SUMMARY:Tutoría semanal", "END:VEVENT"].join("\r\n")),
  [URLS.despacho]: ics(vevent("d1", "Audiencia ficticia", "20261110T090000", "20261110T110000"), ["BEGIN:VEVENT", "UID:d2@ejemplo.invalid", "DTSTART;TZID=America/Guayaquil:20261111T090000", "DTEND;TZID=America/Guayaquil:20261111T100000", "STATUS:CANCELLED", "SUMMARY:Cancelada", "END:VEVENT"].join("\r\n")),
  [URLS.personal]: ics(["BEGIN:VEVENT", "UID:p1@ejemplo.invalid", "DTSTART;VALUE=DATE:20261112", "DTEND;VALUE=DATE:20261113", "SUMMARY:Feriado ficticio", "END:VEVENT"].join("\r\n")),
};

function preparar(o: { entorno?: Record<string, string | undefined>; fallan?: string[] } = {}) {
  const estado = { ahora: AHORA, descargas: [] as string[], registros: [] as string[], fallan: new Set(o.fallan ?? []) };
  const manejar = crearManejador({
    entorno: o.entorno ?? ENTORNO,
    ahora: () => estado.ahora,
    registrar: (l) => { estado.registros.push(l); },
    descargar: async (url) => {
      estado.descargas.push(url);
      const cal = Object.entries(URLS).find(([, u]) => u === url)?.[0] ?? "";
      if (estado.fallan.has(cal)) throw new Error("http 404");
      return FEEDS[url]!;
    },
  });
  /** auth null = sin cabecera Authorization. */
  const pedir = (ruta = "/api/calendario?desde=2026-11-01&hasta=2026-12-01", auth: string | null = "Bearer " + CLAVE, method = "GET") =>
    manejar({ method, url: ruta, headers: auth === null ? {} : { authorization: auth } });
  return { estado, pedir };
}

describe("autenticación por clave del iPad", () => {
  test("sin cabecera, clave ajena, otro esquema o clave en la URL → 401; la clave correcta en «Authorization: Bearer» → 200", async () => {
    const { pedir, estado } = preparar();
    expect((await pedir(undefined, null)).status).toBe(401);
    expect((await pedir(undefined, "Bearer otra-clave-cualquiera-0123456789abcdef")).status).toBe(401);
    expect((await pedir(undefined, "Bearer " + CLAVE.slice(0, -1))).status).toBe(401);
    expect((await pedir(undefined, "Basic " + CLAVE)).status).toBe(401);
    expect((await pedir(undefined, "Bearer " + CLAVE + " extra")).status).toBe(401);
    // La clave en la query se rechaza AUNQUE la cabecera sea correcta: nunca debe viajar en la URL.
    for (const q of ["clave", "token", "key", "Authorization", "x-vercel-protection-bypass"]) {
      expect((await pedir(`/api/calendario?desde=2026-11-01&hasta=2026-12-01&${q}=${CLAVE}`)).status).toBe(401);
    }
    expect(estado.descargas).toEqual([]); // sin clave válida no se toca Google
    const ok = await pedir();
    expect(ok.status).toBe(200);
    expect(ok.headers["cache-control"]).toBe("no-store");
    expect(JSON.parse((await pedir(undefined, "Bearer nada")).body)).toEqual({ error: "clave" });
  });

  test("comparación en tiempo constante: misma longitud no basta; tipos raros → false", () => {
    expect(mismaClave(CLAVE, CLAVE)).toBe(true);
    expect(mismaClave(CLAVE, CLAVE.replace("0", "1"))).toBe(false);
    expect(mismaClave("a", "ab")).toBe(false);
    expect(mismaClave(undefined as never, CLAVE)).toBe(false);
  });

  test("configuración: clave < 32, sin calendarios, o iCal sin https → 500 «configuracion» (sin decir qué falta)", async () => {
    for (const entorno of [{ ...ENTORNO, CLAVE_IPAD: "corta" }, { CLAVE_IPAD: CLAVE }, { CLAVE_IPAD: CLAVE, ICAL_UTM: "http://calendario.ejemplo.invalid/x.ics" }, {}]) {
      const r = await preparar({ entorno }).pedir();
      expect(r.status).toBe(500);
      expect(JSON.parse(r.body)).toEqual({ error: "configuracion" });
    }
    // Basta con un calendario configurado.
    const solo = await preparar({ entorno: { CLAVE_IPAD: CLAVE, ICAL_PERSONAL: URLS.personal } }).pedir();
    expect(solo.status).toBe(200);
    expect(JSON.parse(solo.body).eventos.map((e: { calendario: string }) => e.calendario)).toEqual(["personal"]);
  });

  test("método distinto de GET → 405; fechas o ventana inválidas → 400", async () => {
    const { pedir } = preparar();
    expect((await pedir(undefined, null, "POST")).status).toBe(405);
    expect((await pedir(undefined, "Bearer " + CLAVE, "DELETE")).status).toBe(405);
    for (const q of ["desde=2026-13-01&hasta=2026-12-01", "desde=2026-11-01", "desde=2026-02-30&hasta=2026-03-10", "desde=1-1-1&hasta=2026-12-01"]) {
      expect((await pedir("/api/calendario?" + q)).status).toBe(400);
    }
    expect(MAX_DIAS).toBe(120);
    expect((await pedir("/api/calendario?desde=2026-12-01&hasta=2026-11-01")).status).toBe(400);
    expect((await pedir("/api/calendario?desde=2026-11-01&hasta=2026-11-01")).status).toBe(400);
    expect((await pedir("/api/calendario?desde=2026-11-01&hasta=2027-03-02")).status).toBe(400); // 121 días
    expect((await pedir("/api/calendario?desde=2026-11-01&hasta=2027-03-01")).status).toBe(200); // 120 días
  });
});

describe("respuesta v2", () => {
  test("los tres calendarios juntos, ordenados, con recurrentes expandidos y cancelados fuera; la app la acepta tal cual", async () => {
    const r = await preparar().pedir();
    const cuerpo = JSON.parse(r.body);
    expect(cuerpo).toMatchObject({ version: 2, zona: "America/Guayaquil", desde: "2026-11-01", hasta: "2026-12-01", generado: "2026-11-09T10:00:00-05:00", fallidos: [], avisos: 0 });
    expect(cuerpo.eventos.map((e: { calendario: string; titulo: string; inicio: string }) => [e.calendario, e.titulo, e.inicio])).toEqual([
      ["utm", "Tutoría semanal", "2026-11-03T18:00:00-05:00"],
      ["utm", "Clase de Derecho Procesal (ficticia)", "2026-11-09T08:00:00-05:00"],
      ["utm", "Tutoría semanal", "2026-11-10T18:00:00-05:00"],
      ["despacho", "Audiencia ficticia", "2026-11-10T09:00:00-05:00"],
      ["personal", "Feriado ficticio", "2026-11-12"],
      ["utm", "Tutoría semanal", "2026-11-17T18:00:00-05:00"],
    ].sort((a, b) => (a[2]! < b[2]! ? -1 : 1)));
    const app = normalizarRespuesta(r.body); // contrato del iPad: lo que sale del backend entra en la app
    expect(app.eventos.length).toBe(6);
    expect(app.descartados).toBe(0);
    expect(app.eventos.find((e) => e.titulo === "Feriado ficticio")).toMatchObject({ todoElDia: true, inicio: "2026-11-12", finExclusivo: "2026-11-13", calendario: "personal" });
  });

  test("tope de 1 500 eventos y de 480 KiB: sin notas, luego sin lugar, luego menos eventos (todo cuenta como aviso); cabe en los 512 KiB del host", async () => {
    const muchos = Array.from({ length: 1700 }, (_, i) => {
      const dia = 1 + (i % 28);
      const h = 6 + Math.floor(i / 28) % 14;
      const f = (hh: number) => `202611${String(dia).padStart(2, "0")}T${String(hh).padStart(2, "0")}${String(i % 60).padStart(2, "0")}00`;
      return vevent("m" + i, "Evento de carga ficticio número " + i + " con un título largo de relleno", f(h), f(h + 1)).replace("END:VEVENT", "LOCATION:Sala de reuniones imaginaria número " + i + "\r\nDESCRIPTION:" + "Notas ficticias de relleno. ".repeat(10) + "\r\nEND:VEVENT");
    });
    const manejar = crearManejador({ entorno: { CLAVE_IPAD: CLAVE, ICAL_UTM: URLS.utm }, ahora: () => AHORA, registrar: () => {}, descargar: async () => ics(...muchos) });
    const r = await manejar({ method: "GET", url: "/api/calendario?desde=2026-11-01&hasta=2026-12-01", headers: { authorization: "Bearer " + CLAVE } });
    const cuerpo = JSON.parse(r.body);
    expect(MAX_EVENTOS).toBe(1500);
    expect(MAX_RESPUESTA_BYTES).toBe(480 * 1024);
    // 1 700 eventos → 1 500 (200 avisos) → aún > 480 KiB → sin notas (1 500 avisos más) → ya cabe con su lugar.
    expect(cuerpo.eventos.length).toBe(1500);
    expect(cuerpo.avisos).toBe(1700);
    expect(cuerpo.eventos.every((e: object) => !("descripcion" in e) && "lugar" in e)).toBe(true);
    expect(Buffer.byteLength(r.body, "utf8")).toBeLessThanOrEqual(480 * 1024);
    expect(normalizarRespuesta(r.body).eventos.length).toBe(1500); // y la app lo acepta (su tope también es 1 500)
    // Presupuesto pequeño: también caen los lugares y después los últimos eventos; siempre cabe.
    const e = (i: number) => ({ id: "x" + i, calendario: "utm", titulo: "Título ñ ".repeat(20), inicio: "2026-11-09", fin: "2026-11-10", todoElDia: true, lugar: "L".repeat(200), descripcion: "D".repeat(200) });
    const chico = { version: 2, avisos: 0, eventos: Array.from({ length: 100 }, (_, i) => e(i)) };
    const t = ajustarTamano(chico, 10000);
    expect(Buffer.byteLength(t, "utf8")).toBeLessThanOrEqual(10000);
    const o = JSON.parse(t);
    expect(o.eventos.length).toBeLessThan(100);
    expect(o.eventos.every((x: object) => !("lugar" in x) && !("descripcion" in x))).toBe(true);
    expect(o.avisos).toBe(200 + (100 - o.eventos.length));
  });
});

describe("caché del backend y calendarios caídos", () => {
  test("caché de 5 minutos por calendario: la 2.ª petición no descarga; pasado el TTL, sí", async () => {
    const { pedir, estado } = preparar();
    expect(CACHE_MS).toBe(5 * 60000);
    await pedir();
    expect(estado.descargas.length).toBe(3);
    estado.ahora += CACHE_MS - 1;
    await pedir("/api/calendario?desde=2026-12-01&hasta=2027-01-01"); // otra ventana: misma caché (se guarda el .ics analizado)
    expect(estado.descargas.length).toBe(3);
    estado.ahora += 1;
    await pedir();
    expect(estado.descargas.length).toBe(6);
  });

  test("un calendario caído: 200 con los otros dos y fallidos:[cal]; con copia buena de < 1 h se sirve la copia (marcada)", async () => {
    const { pedir, estado } = preparar({ fallan: ["utm"] });
    const r = JSON.parse((await pedir()).body);
    expect(r.fallidos).toEqual(["utm"]);
    expect(r.eventos.map((e: { calendario: string }) => e.calendario).sort()).toEqual(["despacho", "personal"]);
    // Ahora funciona, y luego vuelve a caer: la copia (< 1 h) sigue saliendo, marcada como no actualizada.
    estado.fallan.clear();
    estado.ahora += CACHE_MS;
    expect(JSON.parse((await pedir()).body).fallidos).toEqual([]);
    estado.fallan.add("utm");
    estado.ahora += CACHE_MS;
    const copia = JSON.parse((await pedir()).body);
    expect(copia.fallidos).toEqual(["utm"]);
    expect(copia.eventos.some((e: { calendario: string }) => e.calendario === "utm")).toBe(true);
    // Pasada la hora, la copia ya no vale.
    estado.ahora += COPIA_MAX_MS;
    const vieja = JSON.parse((await pedir()).body);
    expect(vieja.eventos.some((e: { calendario: string }) => e.calendario === "utm")).toBe(false);
  });

  test("los tres caídos (y sin copia) → 502 sin detalles", async () => {
    const { pedir } = preparar({ fallan: ["utm", "despacho", "personal"] });
    const r = await pedir();
    expect(r.status).toBe(502);
    expect(JSON.parse(r.body)).toEqual({ error: "calendarios", fallidos: ["utm", "despacho", "personal"] });
  });

  test("NINGÚN secreto en respuestas ni registros: ni la clave ni las direcciones iCal, ni con errores", async () => {
    const todos: string[] = [];
    for (const fallan of [[], ["utm"], ["utm", "despacho", "personal"]]) {
      const { pedir, estado } = preparar({ fallan });
      for (const r of [await pedir(), await pedir(undefined, "Bearer mala"), await pedir("/api/calendario?desde=x"), await pedir(`/api/calendario?clave=${CLAVE}`)]) todos.push(r.body, JSON.stringify(r.headers));
      todos.push(...estado.registros);
      if (fallan.length) expect(estado.registros).toContain("utm: http 404"); // solo el código
    }
    const texto = todos.join("\n");
    expect(texto).not.toContain(CLAVE);
    for (const u of Object.values(URLS)) expect(texto).not.toContain(u);
    expect(texto).not.toMatch(/privado-ficticio|\.ics|ejemplo\.invalid/);
    // El código del backend no registra cabeceras, URLs ni cuerpos.
    for (const f of ["lib/manejador.js", "lib/normalizar.js", "lib/ical.js", "lib/recurrencia.js", "lib/zonas.js", "api/calendario.js", "api/salud.js"]) {
      const c = readFileSync(resolve(RAIZ, "backend", f), "utf8");
      expect(c).not.toMatch(/console\.(log|info|debug)\(/);
      expect(c).not.toMatch(/registrar\([^)]*(url|headers|auth|clave|entorno|body)/i);
    }
  });
});

describe("piezas de Vercel", () => {
  test("descargarIcs: errores reducidos a un código corto (http N, no-ics, red), nunca el mensaje ni la URL", async () => {
    const original = globalThis.fetch;
    try {
      const probar = async (f: typeof fetch) => {
        globalThis.fetch = f;
        try {
          return await descargarIcs(URLS.utm);
        } catch (e) {
          return "ERROR " + (e as Error).message;
        }
      };
      expect(await probar((async () => new Response("no", { status: 404 })) as unknown as typeof fetch)).toBe("ERROR http 404");
      expect(await probar((async () => new Response("<html>login</html>")) as unknown as typeof fetch)).toBe("ERROR no-ics");
      expect(await probar((async () => { throw new Error("getaddrinfo ENOTFOUND " + URLS.utm); }) as unknown as typeof fetch)).toBe("ERROR red");
      expect(await probar((async () => new Response(FEEDS[URLS.utm]!)) as unknown as typeof fetch)).toContain("BEGIN:VCALENDAR");
    } finally {
      globalThis.fetch = original;
    }
  });

  test("api/salud.js: 200 {\"ok\":true} sin datos; vercel.json sin rewrites; package.json sin dependencias; .vercelignore deja fuera el stub B", () => {
    const res = { statusCode: 0, cabeceras: {} as Record<string, string>, cuerpo: "", setHeader(k: string, v: string) { this.cabeceras[k] = v; }, end(b: string) { this.cuerpo = b; } };
    salud({}, res);
    expect([res.statusCode, res.cuerpo, res.cabeceras["cache-control"]]).toEqual([200, '{"ok":true}', "no-store"]);
    const vercel = JSON.parse(readFileSync(resolve(RAIZ, "backend/vercel.json"), "utf8"));
    expect(Object.keys(vercel)).toEqual(["functions"]);
    const pkg = JSON.parse(readFileSync(resolve(RAIZ, "backend/package.json"), "utf8"));
    expect([pkg.type, pkg.private, pkg.dependencies, pkg.devDependencies]).toEqual(["module", true, undefined, undefined]);
    expect(readFileSync(resolve(RAIZ, "backend/.vercelignore"), "utf8")).toContain("google.js");
    // Ningún import sale de backend/ (Vercel solo sube esa carpeta).
    for (const f of ["lib/manejador.js", "lib/normalizar.js", "lib/ical.js", "lib/recurrencia.js", "lib/zonas.js", "api/calendario.js"]) {
      for (const m of readFileSync(resolve(RAIZ, "backend", f), "utf8").matchAll(/from "([^"]+)"/g)) expect(m[1]!.startsWith("../../") || m[1]!.startsWith("../src")).toBe(false);
    }
  });
});

describe("UTM por dirección iCal pública (libre/ocupado)", () => {
  test("el feed público de la UTM sale como «Ocupado» junto a los detalles de despacho y personal", async () => {
    const publico = ics(["BEGIN:VEVENT", "UID:b1@ejemplo.invalid", "DTSTART:20261110T140000Z", "DTEND:20261110T160000Z", "SUMMARY:Busy", "END:VEVENT"].join("\r\n"), ["BEGIN:VEVENT", "UID:b2@ejemplo.invalid", "DTSTART:20261111T140000Z", "DTEND:20261111T150000Z", "END:VEVENT"].join("\r\n"));
    const manejar = crearManejador({ entorno: ENTORNO, ahora: () => AHORA, registrar: () => {}, descargar: async (url) => (url === URLS.utm ? publico : FEEDS[url]!) });
    const r = await manejar({ method: "GET", url: "/api/calendario?desde=2026-11-01&hasta=2026-12-01", headers: { authorization: "Bearer " + CLAVE } });
    const ev = JSON.parse(r.body).eventos as { calendario: string; titulo: string }[];
    expect(ev.filter((e) => e.calendario === "utm").map((e) => e.titulo)).toEqual(["Ocupado", "Ocupado"]);
    expect(ev.filter((e) => e.calendario === "despacho").map((e) => e.titulo)).toEqual(["Audiencia ficticia"]);
    expect(normalizarRespuesta(r.body).eventos.filter((e) => e.calendario === "utm").every((e) => e.titulo === "Ocupado")).toBe(true);
  });
});
