// Desplazamiento vertical (Fase 4k, 2026-11-10). Puro: no depende de PocketJS.
export const OVERSCAN = 60;
export const PULGAR_MINIMO = 16;

export function apilar(altos, hueco) {
  const tops = [];
  let y = 0;
  for (let i = 0; i < altos.length; i++) {
    if (i > 0) y += hueco;
    tops.push(y);
    y += altos[i];
  }
  return { tops, contenido: y };
}

export function maximo(contenido, alto) {
  return Math.max(0, contenido - alto);
}

export function ventanaVisible(items, offset, alto, overscan = OVERSCAN) {
  const a = offset - overscan;
  const b = offset + alto + overscan;
  return items.filter((it) => it.top + it.alto > a && it.top < b);
}

export function masAbajo(items, offset, alto) {
  const borde = offset + alto + 0.5;
  let n = 0;
  for (const it of items) if (it.top + it.alto > borde) n++;
  return n;
}

export function pulgar(offset, alto, contenido, minimo = PULGAR_MINIMO) {
  if (!(contenido > alto) || alto <= 0) return null;
  const h = Math.max(minimo, Math.round((alto * alto) / contenido));
  const max = contenido - alto;
  const o = Math.max(0, Math.min(max, offset));
  return { alto: h, y: Math.round(((alto - h) * o) / max) };
}
