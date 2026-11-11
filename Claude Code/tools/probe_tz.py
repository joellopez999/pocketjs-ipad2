"""Sonda: comprueba si la base tz de Python conoce America/Guayaquil."""
import datetime
try:
    import zoneinfo
    z = zoneinfo.ZoneInfo("America/Guayaquil")
    for y in (1992, 1993, 2026):
        print(y, datetime.datetime(y, 1, 15, 12, tzinfo=z).utcoffset())
except Exception as e:  # tzdata ausente en Windows
    print("SIN_TZDATA", type(e).__name__, e)
