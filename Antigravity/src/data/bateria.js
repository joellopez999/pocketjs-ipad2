// Lectura y formato de la batería real del iPad (UIDevice vía host.c: globalThis.bateria.leer()).
// Sin datos ficticios: si el host no expone lectura válida, devuelve null y se muestra "--".

export const INTERVALO_BATERIA_MS = 60000;

export const ESTADO_BATERIA = Object.freeze({
  desconocido: 0,
  desenchufada: 1,
  cargando: 2,
  llena: 3,
});

/**
 * Lee { porcentaje, estado } desde globalThis.bateria.leer() si existe y es válido; si no, null.
 */
export function leerBateria(g = globalThis) {
  const b = g && g.bateria;
  if (!b || typeof b.leer !== "function") return null;
  let r;
  try {
    r = b.leer();
  } catch (_e) {
    return null;
  }
  if (!r || typeof r !== "object") return null;
  const { porcentaje, estado } = r;
  if (typeof porcentaje !== "number" || !Number.isFinite(porcentaje) || porcentaje < 0 || porcentaje > 100) return null;
  if (typeof estado !== "number" || !Number.isInteger(estado) || estado <= 0) return null;
  return { porcentaje: Math.round(porcentaje), estado };
}

/**
 * Formatea la lectura real para la barra inferior:
 * - null -> "--"
 * - estado 2 -> "<N>% · Cargando"
 * - estado 3 -> "<N>% · Llena"
 * - resto válido -> "<N>%"
 */
export function formatearBateria(lectura) {
  if (!lectura || typeof lectura.porcentaje !== "number" || !Number.isFinite(lectura.porcentaje)) return "--";
  const pct = Math.max(0, Math.min(100, Math.round(lectura.porcentaje)));
  if (lectura.estado === ESTADO_BATERIA.cargando) return pct + "% · Cargando";
  if (lectura.estado === ESTADO_BATERIA.llena) return pct + "% · Llena";
  return pct + "%";
}
