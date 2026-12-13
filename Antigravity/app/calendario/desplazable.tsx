// Lista desplazable en vertical (Fase 4k, 2026-11-10) con el contrato de invitado de PocketJS, verificado en
// pocket-nexus/pocketjs @ fddc5f38696bfc835ec75f6a4d151d5dcf97783e:
//   - framework/src/virtual-list.ts: viewport `overflow-hidden` SIN transformar (su tijera sale de su propia
//     caja, así que el nodo que recorta nunca se mueve) + lienzo absoluto con `translateY: -offset()`
//     (solo pintura, sin relayout). Solo se montan los ítems que cortan el viewport ± overscan.
//     Diferencia con VirtualList: alturas por ítem (top/alto del modelo) en vez de filas uniformes.
//   - @pocketjs/framework/kinetics createScroller: arrastre, fling iOS (0,998/ms) y banda elástica.
//     step() se llama una vez por fotograma desde onFrame.
//   - @pocketjs/framework/gesture createGesture con region = el viewport y axis "y". SIN onTap a propósito:
//     un toque lo sigue resolviendo el reconocedor por defecto (framework/src/touch-activation.ts, el único
//     con onTap) → pressNode → el onPress de la tarjeta. Un arrastre que pasa la holgura de 6 px reclama el
//     contacto y cancela el aspecto pulsado (onCancel del reconocedor por defecto).
//   - Pulgar: PocketJS no tiene barra de desplazamiento nativa. Rectángulo opaco absoluto dentro del
//     viewport, con alto y translateY de src/ui/desplazamiento.js; solo existe si el contenido no cabe.
// Sin overflow-y/scroll/auto (no existen en el subset), sin opacity, animaciones CSS, blur ni sombras.
import { For, Show, createMemo } from "solid-js";
import type { JSX } from "solid-js";
import { View } from "@pocketjs/framework/components";
import { onFrame } from "@pocketjs/framework/lifecycle";
import { createGesture } from "@pocketjs/framework/gesture";
import type { Scroller } from "@pocketjs/framework/kinetics";
import { OVERSCAN, pulgar, ventanaVisible } from "../../src/ui/desplazamiento.js";
import type { ItemDesplazable } from "../../src/ui/desplazamiento.js";

export interface PropsDesplazable<T extends ItemDesplazable> {
  /** Clase del viewport (debe llevar overflow-hidden y NINGÚN translate). */
  clase: string;
  clasePulgar: string;
  debugName?: string;
  /** Alto del viewport (px lógicos). */
  alto: number;
  /** Alto total del contenido. */
  contenido: number;
  items: readonly T[];
  /** Margen derecho del lienzo reservado al pulgar. */
  margenPulgar: number;
  anchoPulgar: number;
  overscan?: number;
  scroller: Scroller;
  render: (item: T) => JSX.Element;
}

/** Estilo de un ítem posicionado en el lienzo (la tarjeta misma es el nodo absoluto: sin envoltorio). */
export const estiloItem = (it: ItemDesplazable) => ({ posType: 1, insetT: it.top, insetL: 0, insetR: 0, height: it.alto });

export function Desplazable<T extends ItemDesplazable>(p: PropsDesplazable<T>) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let viewport: any;
  createGesture({
    region: { node: () => viewport },
    axis: "y",
    onDown: () => p.scroller.stop(), // un dedo detiene el fling en curso
    onPanStart: () => p.scroller.beginDrag(),
    onPanMove: (c) => p.scroller.drag(-c.fdy), // el contenido sigue al dedo
    onPanEnd: (c) => p.scroller.endDrag(-c.vy),
    onCancel: () => {
      if (p.scroller.state() === "tracking") p.scroller.endDrag(0);
    },
  });
  onFrame(() => p.scroller.step());
  const visibles = createMemo(() => ventanaVisible(p.items, p.scroller.offset(), p.alto, p.overscan ?? OVERSCAN));
  const barra = createMemo(() => pulgar(p.scroller.offset(), p.alto, p.contenido));
  return (
    <View debugName={p.debugName} class={p.clase} style={{ height: p.alto }} ref={(n: unknown) => (viewport = n)}>
      <View style={{ posType: 1, insetT: 0, insetL: 0, insetR: p.margenPulgar, height: Math.max(p.contenido, p.alto), translateY: -p.scroller.offset() }}>
        <For each={visibles()}>{(it) => p.render(it)}</For>
      </View>
      <Show when={barra()}>
        {(b) => <View class={p.clasePulgar} style={{ posType: 1, insetT: 0, insetR: 0, width: p.anchoPulgar, height: b().alto, translateY: b().y }} />}
      </Show>
    </View>
  );
}
