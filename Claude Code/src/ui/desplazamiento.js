// Desplazamiento vertical (Fase 4k, 2026-11-10). Puro: no depende de PocketJS.
// Matemática del contrato de dos nodos de upstream framework/src/virtual-list.ts (viewport overflow-hidden
// SIN transformar + lienzo con translateY), generalizada a ítems de alto variable: cada ítem trae `top` y
// `alto` (px lógicos, calculados por el modelo) y solo se montan los que cortan el viewport ± overscan.

/** Overscan por defecto: el de VirtualList (apps/im OVERSCAN). */
export const OVERSCAN = 60;
/** Alto mínimo del pulgar, para que se vea y se pueda seguir con la vista. */
export const PULGAR_MINIMO = 16;

/**
 * Coloca ítems uno debajo de otro.
 * @param {number[]} altos alto de cada ítem
 * @param {number} hueco separación entre ítems
 * @returns {{ tops: number[], contenido: number }} contenido = alto total (sin hueco final)
 */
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

/** Máximo desplazamiento: contenido − viewport (0 si cabe). */
export function maximo(contenido, alto) {
  return Math.max(0, contenido - alto);
}

/** Ítems que cortan [offset − overscan, offset + alto + overscan). Conserva las referencias (para <For>). */
export function ventanaVisible(items, offset, alto, overscan = OVERSCAN) {
  const a = offset - overscan;
  const b = offset + alto + overscan;
  return items.filter((it) => it.top + it.alto > a && it.top < b);
}

/** Cuántos ítems acaban por debajo del borde inferior del viewport (la pista «N más abajo»). */
export function masAbajo(items, offset, alto) {
  const borde = offset + alto + 0.5;
  let n = 0;
  for (const it of items) if (it.top + it.alto > borde) n++;
  return n;
}

/**
 * Pulgar (barra indicadora, sin barra nativa en PocketJS): null si todo cabe. `y` sigue al offset
 * acotado (durante la banda elástica el pulgar se queda en el extremo).
 */
export function pulgar(offset, alto, contenido, minimo = PULGAR_MINIMO) {
  if (!(contenido > alto) || alto <= 0) return null;
  const h = Math.max(minimo, Math.round((alto * alto) / contenido));
  const max = contenido - alto;
  const o = Math.max(0, Math.min(max, offset));
  return { alto: h, y: Math.round(((alto - h) * o) / max) };
}
