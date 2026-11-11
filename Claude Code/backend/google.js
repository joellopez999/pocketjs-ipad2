// STUB de backend (Fase 5): Google Calendar API v3 (events.list, singleEvents=true) → contrato del iPad.
// Puro y sin red: NO llama a Google, NO lee secretos ni variables de entorno. Lo usa backend/manejador.js
// con una función `listarEventos` INYECTADA; la real (OAuth calendar.readonly, refresh token en el
// backend) la configura Joel fuera de este repo. Ver docs/CONTRATO_BACKEND_CALENDARIO.md.
//
// Privacidad: de los asistentes solo sale el nombre visible (o la parte local del correo si no hay
// nombre); nunca el correo completo. Las salas/recursos (attendee.resource) no se envían.

const ENTIDADES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " };

/** Las descripciones de Google pueden traer HTML: a texto plano de una línea. */
export function textoPlano(html) {
  return String(html)
    .replace(/<\s*br\s*\/?>/gi, " ")
    .replace(/<\/\s*(p|div|li)\s*>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENTIDADES[m])
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Un `item` de events.list → evento del contrato, o null si se omite (cancelado o sin fechas).
 * @param {object} item
 * @param {string} calendarId
 * @param {{ categoriaPorColor?: Record<string,string>, categoriaPorCalendario?: Record<string,string> }} [mapa]
 */
export function eventoGoogleAContrato(item, calendarId, mapa = {}) {
  if (!item || typeof item !== "object" || typeof item.id !== "string" || item.status === "cancelled") return null;
  const e = { id: item.id, calendarId, titulo: typeof item.summary === "string" && item.summary.trim() ? item.summary : "(Sin título)" };
  const s = item.start || {};
  const f = item.end || {};
  if (typeof s.date === "string" && typeof f.date === "string") {
    e.todoElDia = true;
    e.inicio = s.date;
    e.finExclusivo = f.date; // en Google end.date ya es exclusivo
  } else if (typeof s.dateTime === "string" && typeof f.dateTime === "string") {
    e.todoElDia = false;
    e.inicioMs = Date.parse(s.dateTime); // RFC 3339 con desfase: instante exacto
    e.finMs = Date.parse(f.dateTime);
    if (!Number.isFinite(e.inicioMs) || !Number.isFinite(e.finMs)) return null;
  } else {
    return null;
  }
  const porColor = (mapa.categoriaPorColor || {})[item.colorId];
  const porCalendario = (mapa.categoriaPorCalendario || {})[calendarId];
  if (porColor || porCalendario) e.categoria = porColor || porCalendario;
  if (typeof item.colorId === "string") e.colorId = item.colorId;
  if (typeof item.location === "string" && item.location.trim()) e.ubicacion = item.location.trim();
  if (typeof item.description === "string") {
    const d = textoPlano(item.description);
    if (d) e.descripcion = d;
  }
  if (Array.isArray(item.attendees)) {
    const p = item.attendees
      .filter((a) => a && !a.resource)
      .map((a) => (typeof a.displayName === "string" && a.displayName.trim() ? a.displayName.trim() : typeof a.email === "string" ? a.email.split("@")[0] : ""))
      .filter(Boolean);
    if (p.length) e.participantes = p;
  }
  return e;
}
