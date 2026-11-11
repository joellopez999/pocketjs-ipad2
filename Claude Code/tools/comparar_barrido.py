"""Compara la salida de tools/barrido_js.mjs con zoneinfo America/Guayaquil (tzdata)."""
import datetime as dt, json, sys
from zoneinfo import ZoneInfo
GYE = ZoneInfo("America/Guayaquil"); UTC = dt.timezone.utc
data = json.load(open(sys.argv[1], encoding="utf-8"))
mal = []
for ms, y, mo, d, h, mi in data["muestras"]:
    t = dt.datetime.fromtimestamp(ms / 1000, UTC).astimezone(GYE)
    if (t.year, t.month, t.day, t.hour, t.minute) != (y, mo, d, h, mi):
        mal.append((ms, (y, mo, d, h, mi), t.isoformat()))
for n, ms in data["inicios"]:
    fecha = dt.date(1970, 1, 1) + dt.timedelta(days=n)
    t = dt.datetime.fromtimestamp(ms / 1000, UTC)
    antes = (t - dt.timedelta(milliseconds=1)).astimezone(GYE).date()
    if t.astimezone(GYE).date() != fecha or antes >= fecha:
        mal.append(("inicio", fecha.isoformat(), t.isoformat()))
print(f"muestras={len(data['muestras'])} inicios={len(data['inicios'])} discrepancias={len(mal)}")
for m in mal[:10]: print("  ", m)
sys.exit(1 if mal else 0)
