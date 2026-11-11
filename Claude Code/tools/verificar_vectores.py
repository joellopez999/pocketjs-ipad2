"""Oráculo independiente (Python stdlib) para los valores esperados de tests/*.test.js.

No ejecuta el JavaScript: recalcula con datetime/zoneinfo los mismos vectores que las
pruebas JS dan por correctos. Si tzdata no está disponible (frecuente en Windows), las
comprobaciones de zona se marcan OMITIDAS en lugar de inventarse.

Uso: python -I tools/verificar_vectores.py
"""
import datetime as dt
import sys

UTC = dt.timezone.utc
fallos = 0
omitidas = 0
ok = 0


def check(nombre, obtenido, esperado):
    global fallos, ok
    if obtenido == esperado:
        ok += 1
        print(f"PASA  {nombre}")
    else:
        fallos += 1
        print(f"FALLA {nombre}: obtenido={obtenido!r} esperado={esperado!r}")


def u(*a):
    return dt.datetime(*a, tzinfo=UTC)


# ---- Calendario puro (sin zonas) ----
d = dt.date
check("1970-01-01 es jueves", d(1970, 1, 1).isoweekday(), 4)
check("2026-11-08 es domingo", d(2026, 11, 8).isoweekday(), 7)
check("2024-02-29 es jueves", d(2024, 2, 29).isoweekday(), 4)
check("2026-12-01 es martes", d(2026, 12, 1).isoweekday(), 2)
check("ISO 2026-11-08", d(2026, 11, 8).isocalendar()[:2], (2026, 45))
check("ISO 2026-12-31", d(2026, 12, 31).isocalendar()[:2], (2026, 53))
check("ISO 2027-01-01", d(2027, 1, 1).isocalendar()[:2], (2026, 53))
check("ISO 2027-01-04", d(2027, 1, 4).isocalendar()[:2], (2027, 1))
check("ISO 2026-01-01", d(2026, 1, 1).isocalendar()[:2], (2026, 1))
check("ISO 2026-12-01", d(2026, 12, 1).isocalendar()[:2], (2026, 49))


def semana(x):
    lunes = x - dt.timedelta(days=x.isoweekday() - 1)
    return [(lunes + dt.timedelta(days=i)).isoformat() for i in range(7)]


check("semana de 2026-11-08", semana(d(2026, 11, 8))[0] + ".." + semana(d(2026, 11, 8))[6], "2026-11-02..2026-11-08")
check("semana de 2026-12-31", semana(d(2026, 12, 31))[0] + ".." + semana(d(2026, 12, 31))[6], "2026-12-28..2027-01-03")
check("semana de 2024-02-29", semana(d(2024, 2, 29))[0] + ".." + semana(d(2024, 2, 29))[6], "2024-02-26..2024-03-03")
check("semana de 2026-12-01", semana(d(2026, 12, 1))[0] + ".." + semana(d(2026, 12, 1))[6], "2026-11-30..2026-12-06")
check("1-1-1970 +3 jueves (fórmula JS ((n+3)%7)+1)", ((0 + 3) % 7) + 1, 4)
# La fórmula de civil.js diaSemanaDeNumero debe coincidir con isoweekday en todo el rango.
epoch = d(1970, 1, 1)
malos = [x for x in range(0, (d(2199, 12, 31) - epoch).days + 1, 1)
         if ((x + 3) % 7) + 1 != (epoch + dt.timedelta(days=x)).isoweekday()]
check("fórmula JS diaSemanaDeNumero = isoweekday (1970-2199)", malos[:3], [])
# semanaISO de civil.js: jueves = n - dow + 4; semana = floor((jueves - 1 ene)/7) + 1
def semana_iso_js(x):
    n = (x - epoch).days
    jueves = n - (((n + 3) % 7) + 1) + 4
    fj = epoch + dt.timedelta(days=jueves)
    return (fj.year, (jueves - (d(fj.year, 1, 1) - epoch).days) // 7 + 1)
malos = [x for x in (d(1971, 1, 1) + dt.timedelta(days=i) for i in range(0, 80000))
         if x.year < 2199 and semana_iso_js(x) != x.isocalendar()[:2]]
check("algoritmo JS semanaISO = isocalendar (1971-2189)", malos[:3], [])
for y, m, dd, ok_ in [(2024, 2, 29, True), (2026, 2, 29, False), (2100, 2, 29, False), (2000, 2, 29, True)]:
    try:
        d(y, m, dd)
        r = True
    except ValueError:
        r = False
    check(f"fecha {y}-{m}-{dd} existe", r, ok_)

# ---- Zona America/Guayaquil (requiere tzdata) ----
try:
    from zoneinfo import ZoneInfo
    GYE = ZoneInfo("America/Guayaquil")
except Exception as e:  # noqa: BLE001
    GYE = None
    print(f"OMITIDA zona: {type(e).__name__}: {e}")

if GYE is not None:
    def civ(x):
        return x.astimezone(GYE)

    def off_min(x):
        return int(civ(x).utcoffset().total_seconds() // 60)

    vectores = [
        ("offset 2026-01-01", off_min(u(2026, 1, 1)), -300),
        ("offset 2026-07-01", off_min(u(2026, 7, 1)), -300),
        ("offset 1993-01-15", off_min(u(1993, 1, 15)), -240),
        ("offset 1992-11-28T04:59Z", off_min(u(1992, 11, 28, 4, 59)), -300),
        ("offset 1992-11-28T05:00Z", off_min(u(1992, 11, 28, 5, 0)), -240),
        ("offset 1993-02-05T03:59Z", off_min(u(1993, 2, 5, 3, 59)), -240),
        ("offset 1993-02-05T04:00Z", off_min(u(1993, 2, 5, 4, 0)), -300),
        ("2026-11-09T04:59:59.999Z civil", civ(u(2026, 11, 9, 4, 59, 59, 999000)).strftime("%Y-%m-%d %H:%M:%S"), "2026-11-08 23:59:59"),
        ("2026-11-09T05:00Z civil", civ(u(2026, 11, 9, 5)).strftime("%Y-%m-%d %H:%M"), "2026-11-09 00:00"),
        ("2027-01-01T04:30Z civil", civ(u(2027, 1, 1, 4, 30)).date().isoformat(), "2026-12-31"),
        ("2026-11-09T02:00Z (trampa UTC) civil", civ(u(2026, 11, 9, 2)).strftime("%Y-%m-%d %H:%M"), "2026-11-08 21:00"),
        ("1992-11-28T05:00Z civil 01:00", civ(u(1992, 11, 28, 5)).strftime("%H:%M"), "01:00"),
        ("civil 2026-11-08 14:07 -> UTC", dt.datetime(2026, 11, 8, 14, 7, tzinfo=GYE).astimezone(UTC).strftime("%H:%M"), "19:07"),
    ]
    for n, a, b in vectores:
        check(n, a, b)

    def dur_h(y, m, dd):
        # inicio del día civil = primer instante cuya fecha civil es (y,m,dd)
        def inicio(fecha):
            t = dt.datetime(fecha.year, fecha.month, fecha.day, 0, 0, tzinfo=UTC) + dt.timedelta(hours=3)
            while civ(t).date() < fecha:
                t += dt.timedelta(minutes=1)
            return t
        a = inicio(d(y, m, dd))
        b = inicio(d(y, m, dd) + dt.timedelta(days=1))
        return (b - a).total_seconds() / 3600, a.strftime("%Y-%m-%dT%H:%MZ")

    check("duración 1992-11-28", dur_h(1992, 11, 28), (23.0, "1992-11-28T05:00Z"))
    check("duración 1993-02-04", dur_h(1993, 2, 4), (25.0, "1993-02-04T04:00Z"))
    check("duración 2026-11-08", dur_h(2026, 11, 8)[0], 24.0)
    largo = [dur_h(2026, 1, 1)[0]]
    check("2026-01-01 dura 24 h", largo[0], 24.0)
else:
    omitidas += 1

print(f"\nResumen: {ok} pasan, {fallos} fallan, {omitidas} grupo(s) omitido(s)")
sys.exit(1 if fallos else 0)
