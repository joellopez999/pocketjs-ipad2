// Calendario de ESCRITORIO para iPad 2 (1024x768 lógicos, densidad 1, horizontal).
// API usada, verificada en pocket-nexus/pocketjs @ fddc5f38696bfc835ec75f6a4d151d5dcf97783e:
//   - View, Text de "@pocketjs/framework/components"    (site/content/docs/components.md)
//   - onFrame de "@pocketjs/framework/lifecycle"        (framework/src/lifecycle.ts, apps/devkit/app.tsx)
//   - For, Show, createSignal, createMemo de "solid-js" (CLAUDE.md del upstream: primitivas desde solid-js)
//   - Clases: subconjunto Tailwind compilado en build    (site/content/docs/styling.md)
//   - View `focusable` + `onPress`: un toque en un host táctil lo activa
//     (site/content/docs/components.md; framework/src/touch-activation.ts → pressNode). El toque sube
//     por los ANCESTROS del nodo tocado hasta el primer focusable (framework/src/input.ts cursorTarget).
//   - reportAppAction de "@pocketjs/framework/host"    (framework/src/host.ts; apps/nexus-touch/app.tsx)
//     En el iPad llega a ui.__reportAppAction (programs/native/quickjs/pocket_qjs_program.c) y el
//     host lo escribe en pocketjs.status como action_name / action_value / action_sequence.
//   - `absolute` / `inset-0` / `z-50` para los paneles flotantes (styling.md, «Layout and box»).
//
// FASE 4i (2026-11-09): escritorio.
//   - Vista principal de 3 días (hoy + 2). « Anterior / Siguiente » mueven ±3 días; «Hoy» vuelve.
//   - Toda tarjeta de evento (panel y columnas) es pulsable y abre su DETALLE en un panel flotante.
//   - Un solo panel flotante (una señal `flotante`). Se cierra con × o tocando fuera: el
//     velo es un rectángulo opaco pulsable y el panel es su HERMANO posterior, no su hijo, así que un
//     toque dentro del panel no lo cierra.
//
// FASE 5 (2026-11-09): fuente de eventos remota → caché → ficticios (src/data/fuente.js) e indicador de
//   sincronización en el pie. Sin `globalThis.http` + `__CALENDARIO_BACKEND` (lo instala el host desde
//   «red host Fase5» solo con archivo de configuración) la app usa ficticios y el indicador lo dice.
//
// FASE 5 «calendarios reales» (2026-11-11): tres calendarios (UTM, despacho, personal) del backend v2, un color
//   por calendario y su leyenda en el pie; caché en DISCO del host (globalThis.cacheCalendario) para ver lo
//   último sin conexión («Sin conexión, datos de HH:MM»); refresco al abrir, al volver a primer plano, al
//   cambiar de mes y cada 15 min; ventana = mes mostrado ± 1 mes. Con configuración nunca hay ficticios.
//
// FASE 4j (2026-11-09): nuevo diseño (esquema con medidas en Resultado.md, «Nuevo diseño Fase 4j»).
//   - Cabecera de 80 px: mes/año + rango/relativa a la izquierda, píldoras de 44 px, HORA text-5xl a la derecha.
//   - Panel izquierdo: MES FIJO (antes, selector flotante «Mes») y los 3 días SIGUIENTES a los visibles
//     (antes, el panel de HOY, que repetía la primera columna). Sin reloj en el panel.
//   - El mes mostrado es el del primer día visible + un desfase que solo cambian « »; Anterior / Hoy /
//     Siguiente y elegir un día lo ponen a 0. Ya no hay botón «Mes» ni segundo panel flotante.
//
// FASE 4k (2026-11-10): desplazamiento vertical (esquema en Resultado.md, «Scroll vertical Fase 4k»).
//   - Las 3 columnas, los 3 días siguientes (Fase 4l: el panel de hoy) y el cuerpo del detalle son listas desplazables (./desplazable.tsx:
//     overflow-hidden + translateY + createScroller + createGesture, inercia y tope elástico). Se ven y se
//     pulsan TODOS los eventos; la pista «N más abajo» y el pulgar dicen que hay más.
//   - Columnas (y días siguientes, hasta la 4l) van en <Index> (clave por posición): la actualización del minuto o de la
//     sincronización no recrea la lista ni corta un arrastre; al cambiar de día el offset vuelve a 0.
//   - En el detalle, la cabecera (categoría y ×) y el velo son fijos; solo se desplaza el cuerpo.
//
// FASE 4l (2026-11-11): día actual y mes deslizable (esquema aprobado en Resultado.md, «Fase 4l»).
//   - Bajo el mes fijo, el panel del DÍA ACTUAL (fecha del dispositivo, no la de la vista) sustituye a los 3
//     días siguientes: título, lista desplazable de 250 px (mismo Desplazable de la 4k) y pista; «Sin eventos
//     hoy» si no hay; si la lista cargada no cubre hoy, «Toca Hoy para ver los eventos de hoy».
//   - Arrastre HORIZONTAL sobre el mes (createGesture axis "x", sin onTap): al soltar, |dx| > 40 y |dx| > |dy|
//     → izquierda = mes siguiente, derecha = anterior (el mismo hojearMes de « »). Los botones « » se mantienen.
//   - El giro de 180° (LandscapeLeft/Right) lo hace el host (nativo/ipad2-ios9/host.c); el invitado no se entera.
//
// TEMA: todas las clases salen de src/ui/tema.ts. En este archivo no hay literales de clase.
//
// RELOJ: el reloj de PocketJS (`@pocketjs/framework/clock`) es un CONTADOR DE FOTOGRAMAS
// (framework/src/clock.ts, docs/DETERMINISM.md). No sirve para la fecha civil. onFrame solo
// marca el momento de revisar: la fecha se obtiene de Date.now() (reloj de pared de QuickJS)
// convertido a America/Guayaquil en src/core/civil.js. Esto rompe a propósito el determinismo
// de la cinta de fotogramas. La única entrada no determinista está aislada en `fuenteReloj`.
import { For, Index, Show, createEffect, createMemo, createSignal, on, untrack } from "solid-js";
import type { Accessor } from "solid-js";
import { View, Text } from "@pocketjs/framework/components";
import { onFrame } from "@pocketjs/framework/lifecycle";
import { createGesture } from "@pocketjs/framework/gesture";
import { createScroller } from "@pocketjs/framework/kinetics";
import type { Scroller } from "@pocketjs/framework/kinetics";
import { Desplazable, estiloItem } from "./desplazable.tsx";
import { masAbajo, maximo } from "../../src/ui/desplazamiento.js";
import { reportAppAction } from "@pocketjs/framework/host";
import { crearReloj } from "../../src/core/reloj.js";
import { claveCivilDe, claveDeNumero, numeroDeClave } from "../../src/core/civil.js";
import { ficticiosParaRango } from "../../src/data/ficticios.js";
import { crearFuente, detectarAlmacen, detectarHttp, leerConfig } from "../../src/data/fuente.js";
import type { Fuente } from "../../src/data/fuente.js";
import { DIAS_CONSULTA, cubre, ventanaConsulta } from "../../src/data/contrato.js";
import { modeloSinHora } from "../../src/ui/modelo.js";
import { modeloEscritorio, detalleEvento, modeloMes, mesMostrado, cuadriculaMes, valorMes, deslizarMes, DISENO_ESCRITORIO as D } from "../../src/ui/escritorio.js";
import { ACCIONES, ACCIONES_PANEL, LIMITE_MESES, navegar, claveInicio, diasHasta } from "../../src/ui/navegacion.js";
import type { AccionNavegacion } from "../../src/ui/navegacion.js";
import { CLASES as C, CALENDARIOS_TEMA, ORDEN_CALENDARIOS, TEXTO_TODO_DIA, temaCategoria } from "../../src/ui/tema.ts";
import type { VistaError } from "../../src/ui/modelo.js";
import type { Escritorio, ColumnaDia, PanelHoy, Renglon } from "../../src/ui/escritorio.js";

/** Instante fijo opcional para capturas reproducibles (lo publica el host antes del bundle). */
function fuenteReloj(): number {
  const fijo = (globalThis as { __CALENDARIO_MS_FIJO?: unknown }).__CALENDARIO_MS_FIJO;
  return typeof fijo === "number" ? fijo : Date.now();
}

/**
 * UNA lista de la fuente (remota, caché o ficticios: nunca mezcladas) para los 3 días visibles y los 3
 * siguientes del panel (Fase 4j): [inicio, inicio + DIAS_CONSULTA). Fase 4l: el panel ya no usa esos 3 días
 * (pide hoy aparte con listaHoy); la ventana de 6 se conserva para no cambiar la consulta remota.
 */
function lista(f: Fuente, ms: number, dias: number): unknown[] {
  return f.eventos(claveInicio(claveCivilDe(ms), dias), DIAS_CONSULTA);
}

/**
 * Eventos del DÍA ACTUAL (Fase 4l), de la misma fuente; se piden aparte porque la vista puede estar lejos de hoy.
 * Desde AYER (2 días): un evento que empezó anoche y sigue hoy también es de hoy (con ficticios, el generador
 * solo lo crea si el rango incluye su día de inicio).
 */
function listaHoy(f: Fuente, ms: number): unknown[] {
  return f.eventos(claveDeNumero(numeroDeClave(claveCivilDe(ms)) - 1), 2);
}

/**
 * ¿La lista cargada cubre hoy? Con ficticios (o sin caché aún) siempre. Con caché remota, solo si su ventana
 * incluye hoy: si Joel navegó más allá del tope de 120 días, el panel no afirma «Sin eventos hoy».
 */
function hoyCubierto(f: Fuente, ms: number): boolean {
  if (!f.remota) return true;
  const c = f.diagnostico().cache;
  const hoy = claveCivilDe(ms);
  return !c || cubre(c, hoy, claveDeNumero(numeroDeClave(hoy) + 1));
}

function calcular(f: Fuente, ms: number, dias: number): Escritorio | VistaError {
  try {
    return modeloEscritorio(ms, lista(f, ms, dias), dias, listaHoy(f, ms), hoyCubierto(f, ms));
  } catch (_e) {
    return modeloSinHora();
  }
}

/** Punto del indicador de sincronización por modo (Fase 5). */
const PUNTO_SYNC: Record<string, string> = {
  "sin-red": C.syncPuntoApagado,
  "sin-backend": C.syncPuntoApagado,
  sincronizando: C.syncPuntoEnCurso,
  "al-dia": C.syncPuntoOk,
  copia: C.syncPuntoError,
  error: C.syncPuntoError,
};

/** Panel flotante abierto: ninguno o el detalle de un evento (Fase 4j: el mes ya no es flotante). */
type Flotante = null | { tipo: "evento"; id: string };

/**
 * Scroller de una lista cuyo contenido cambia de día: offset a 0 al cambiar `clave`, acotado si el
 * contenido encoge (p. ej. tras una sincronización). Rango = contenido − viewport.
 */
function scrollerDeLista(clave: Accessor<string>, contenido: Accessor<number>, alto: number): Scroller {
  const sc = createScroller({ max: () => maximo(contenido(), alto), extent: () => alto });
  // Fase 4l: la clave pasa por un memo (igualdad por valor). Sin él, `on` saltaba con CADA recálculo de la
  // vista (minuto, sincronización, navegar días) aunque el día no cambiara, y devolvía la lista arriba.
  const dia = createMemo(clave);
  createEffect(on(dia, () => sc.scrollTo(0, { immediate: true }), { defer: true }));
  createEffect(() => {
    const m = maximo(contenido(), alto);
    if (untrack(sc.offset) > m) sc.scrollTo(m, { immediate: true });
  });
  return sc;
}

const CLASE_RENGLON: Record<Renglon["tipo"], string> = {
  titulo: C.detalleTitulo,
  rotulo: C.detalleRotulo,
  valor: C.detalleValor,
  cuerpo: C.detalleCuerpo,
  calendario: C.detalleCalendario,
};

/** Una columna central: cabecera fija de 60 px, lista desplazable de 560 y pista de 20. */
function Columna(p: { d: Accessor<ColumnaDia>; abrir: (id: string) => void }) {
  const d = p.d;
  const sc = scrollerDeLista(() => d().clave, () => d().contenido, D.columnaLista);
  const pendientes = createMemo(() => masAbajo(d().items, sc.offset(), D.columnaLista));
  return (
    <View class={d().esHoy ? C.columnaHoy : C.columna}>
      <View class={C.columnaCabecera}>
        <View class={d().esHoy ? C.circuloHoy : C.circuloOtro}>
          <Text class={d().esHoy ? C.numeroHoy : C.numeroOtro}>{d().numero}</Text>
        </View>
        <View class={C.columnaTextos}>
          <Text class={d().esHoy ? C.columnaDiaHoy : C.columnaDia}>{d().diaNombre}</Text>
          <Text class={C.columnaEtiqueta}>{d().etiqueta}</Text>
        </View>
      </View>
      <Desplazable
        debugName="ListaColumna"
        clase={C.columnaLista}
        clasePulgar={C.pulgar}
        alto={D.columnaLista}
        contenido={d().contenido}
        items={d().items}
        margenPulgar={D.pulgarHueco}
        anchoPulgar={4}
        scroller={sc}
        render={(it) => (
          <View
            class={it.todoElDia ? temaCategoria(it.categoria).tarjetaColumnaTodoDia : temaCategoria(it.categoria).tarjetaColumna}
            style={estiloItem(it)}
            focusable
            onPress={() => p.abrir(it.id)}
          >
            <View class={temaCategoria(it.categoria).barra} />
            <View class={C.tarjetaTextos}>
              <Text class={it.todoElDia ? TEXTO_TODO_DIA.etiqueta : temaCategoria(it.categoria).etiqueta}>{it.etiqueta}</Text>
              <For each={it.lineas}>
                {(ln) => <Text class={it.todoElDia ? TEXTO_TODO_DIA.textoColumna : temaCategoria(it.categoria).textoColumna}>{ln}</Text>}
              </For>
            </View>
          </View>
        )}
      />
      <View class={C.columnaPista}>
        <Show when={pendientes() > 0}>
          <Text class={C.columnaPistaTexto}>{"Desliza: " + pendientes() + " más abajo"}</Text>
        </Show>
      </View>
    </View>
  );
}

/**
 * Panel del día actual (Fase 4l): título de 22 px, lista desplazable de 250 y pista de 18 (298 en total).
 * Presupuesto de nodos (tope 420 con un día lleno en panel Y columna): título y pista son UN nodo de texto
 * cada uno (sin caja), y el margen de montaje es el hueco entre filas (4 px), no una fila entera: se montan
 * exactamente las filas que cortan el viewport (como mucho 8; el montaje y el translateY ocurren en el mismo
 * fotograma, así que no hay hueco visible al desplazar).
 */
function PanelDelDia(p: { d: Accessor<PanelHoy>; abrir: (id: string) => void }) {
  const d = p.d;
  const sc = scrollerDeLista(() => d().clave, () => d().contenido, D.hoyLista);
  const pendientes = createMemo(() => masAbajo(d().items, sc.offset(), D.hoyLista));
  return (
    <View debugName="PanelHoy" class={C.hoyPanel}>
      <Text class={C.hoyTitulo}>{d().titulo}</Text>
      <Show
        when={d().vacio === ""}
        fallback={
          <View class={C.hoyVacio}>
            <Text class={C.hoyVacioTexto}>{d().vacio}</Text>
          </View>
        }
      >
        <Desplazable
          debugName="ListaHoy"
          clase={C.hoyLista}
          clasePulgar={C.pulgar}
          alto={D.hoyLista}
          contenido={d().contenido}
          items={d().items}
          margenPulgar={D.pulgarHueco}
          anchoPulgar={4}
          overscan={D.hoyHueco}
          scroller={sc}
          render={(it) => (
            <View class={it.todoElDia ? temaCategoria(it.categoria).filaTodoDia : temaCategoria(it.categoria).fila} style={estiloItem(it)} focusable onPress={() => p.abrir(it.id)}>
              <View class={it.todoElDia ? TEXTO_TODO_DIA.filaBarra : temaCategoria(it.categoria).filaBarra} />
              <Show when={!it.todoElDia}>
                <Text class={temaCategoria(it.categoria).filaHora}>{it.hora}</Text>
              </Show>
              <Text class={it.todoElDia ? TEXTO_TODO_DIA.fila : temaCategoria(it.categoria).filaTexto}>{it.linea}</Text>
            </View>
          )}
        />
      </Show>
      <Text class={C.hoyPista}>{pendientes() > 0 ? "Desliza: " + pendientes() + " más abajo" : ""}</Text>
    </View>
  );
}

export default function Calendario() {
  const reloj = crearReloj(fuenteReloj);
  const [ms, setMs] = createSignal(fuenteReloj());
  onFrame(() => {
    try {
      const t = reloj.tick();
      if (t.primerTick || t.cambioDeMinuto || t.cambioDeDia) setMs(t.ms);
    } catch (_e) {
      setMs(NaN);
    }
  });
  const [dias, setDias] = createSignal(0);
  const [flotante, setFlotante] = createSignal<Flotante>(null);
  // Mes fijo (Fase 4j): desfase en meses respecto del mes del primer día visible; solo lo cambian « ».
  const [desfaseMes, setDesfaseMes] = createSignal(0);
  const mostrado = () => mesMostrado(claveCivilDe(ms()), dias(), desfaseMes());

  // --- fuente de eventos (Fase 5): remota → caché → ficticios ---
  // Sin API de red del host (o sin archivo de configuración) la fuente es FICTICIOS y tick() no hace nada.
  const fuente = crearFuente({ http: detectarHttp(), config: leerConfig(), ficticios: ficticiosParaRango, almacen: detectarAlmacen() });
  const [version, setVersion] = createSignal(0);
  const ventana = () => {
    const hoy = claveCivilDe(ms());
    const m = mostrado();
    return ventanaConsulta(hoy, claveInicio(hoy, dias()), m, cuadriculaMes(m.anio, m.mes));
  };
  // Fase 5 «calendarios reales»: cambiar de mes (« », deslizar, Hoy, o navegar días a otro mes) refresca.
  const mesClave = createMemo(() => mostrado().anio * 100 + mostrado().mes);
  createEffect(on(mesClave, () => fuente.refrescar(), { defer: true }));
  if (fuente.remota) {
    onFrame(() => {
      try {
        if (fuente.tick(fuenteReloj(), ventana)) setVersion(version() + 1);
      } catch (_e) {
        // un fallo de red o de datos nunca tumba la app: se queda con lo que ya mostraba
      }
    });
  }
  const sync = createMemo(() => {
    version();
    return fuente.estado(ms());
  });

  const vista = createMemo(() => {
    version();
    return calcular(fuente, ms(), dias());
  });
  const ok = () => {
    const v = vista();
    return "error" in v ? null : v;
  };

  const ir = (accion: AccionNavegacion) => {
    const n = navegar(dias(), accion);
    setDias(n);
    setDesfaseMes(0); // el mes fijo vuelve a seguir al primer día visible
    reportAppAction(accion, n);
  };

  // --- detalle de evento ---
  const abrirEvento = (id: string) => {
    setFlotante({ tipo: "evento", id });
    reportAppAction(ACCIONES_PANEL.eventoAbrir, 1);
  };
  const cerrarEvento = () => {
    setFlotante(null);
    reportAppAction(ACCIONES_PANEL.eventoCerrar, 0);
  };
  /** Scroller del cuerpo del detalle: nace con el panel abierto y vuelve a 0 si cambia de evento. */
  const cuerpoDetalle = (d: Accessor<{ id: string; contenido: number; altoCuerpo: number }>) =>
    createScroller({ max: () => maximo(d().contenido, d().altoCuerpo), extent: () => d().altoCuerpo });
  const detalle = createMemo(() => {
    const f = flotante();
    if (!f || f.tipo !== "evento") return null;
    version();
    try {
      // Fase 4l: el evento puede venir de las columnas o del panel de hoy (que no depende de la vista).
      return detalleEvento(lista(fuente, ms(), dias()), f.id) ?? detalleEvento(listaHoy(fuente, ms()), f.id);
    } catch (_e) {
      return null;
    }
  });

  // --- mes fijo del panel (Fase 4j) ---
  const hojearMes = (delta: number) => {
    const d = Math.max(-LIMITE_MESES, Math.min(LIMITE_MESES, desfaseMes() + delta));
    setDesfaseMes(d);
    let valor = 0;
    try {
      valor = valorMes(mostrado());
    } catch (_e) {
      valor = 0;
    }
    reportAppAction(delta < 0 ? ACCIONES_PANEL.mesAnterior : ACCIONES_PANEL.mesSiguiente, valor);
  };
  // Fase 4l: arrastre horizontal sobre el mes. Sin onTap: un toque sigue eligiendo el día (touch-activation);
  // pasada la holgura de 6 px en x (y dominando x) el gesto reclama el contacto y el toque se cancela.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let nodoMes: any;
  createGesture({
    region: { node: () => nodoMes },
    axis: "x",
    onPanEnd: (c) => {
      const delta = deslizarMes(c.dx, c.dy);
      if (delta !== 0) hojearMes(delta);
    },
  });
  const elegirDia = (clave: string) => {
    const n = diasHasta(claveCivilDe(ms()), clave);
    setDias(n);
    setDesfaseMes(0); // el día elegido es del mes mostrado: el mes no salta
    reportAppAction(ACCIONES_PANEL.mesElegir, n);
  };
  const mes = createMemo(() => {
    version();
    try {
      const hoy = claveCivilDe(ms());
      const m = mostrado();
      const g = cuadriculaMes(m.anio, m.mes);
      return modeloMes(hoy, m, fuente.eventos(g.inicio, g.dias), claveInicio(hoy, dias()));
    } catch (_e) {
      return null;
    }
  });

  return (
    <View debugName="Calendario" class={C.raiz}>
      <Show
        when={ok()}
        fallback={
          <View class={C.errorCaja}>
            <Text class={C.errorTitulo}>{(vista() as VistaError).error}</Text>
            <Text class={C.errorAviso}>{vista().aviso}</Text>
          </View>
        }
      >
        {(v) => (
          <View class={C.contenido}>
            <View class={C.cabecera}>
              <View class={C.cabeceraBloque}>
                <Text class={C.mesAnio}>{v().mesAnio}</Text>
                <View class={C.cabeceraLinea}>
                  <Text class={C.rango}>{v().rango}</Text>
                  <Text class={C.semanaTexto}>{v().diasTexto}</Text>
                </View>
              </View>
              <View class={C.pildoras}>
                <View debugName="DiasAnterior" class={C.pildora} focusable onPress={() => ir(ACCIONES.anterior)}>
                  <Text class={C.pildoraTexto}>« Anterior</Text>
                </View>
                <View debugName="DiasHoy" class={v().dias === 0 ? C.pildora : C.pildoraHoyFuera} focusable onPress={() => ir(ACCIONES.hoy)}>
                  <Text class={v().dias === 0 ? C.pildoraTexto : C.pildoraHoyTexto}>Hoy</Text>
                </View>
                <View debugName="DiasSiguiente" class={C.pildora} focusable onPress={() => ir(ACCIONES.siguiente)}>
                  <Text class={C.pildoraTexto}>Siguiente »</Text>
                </View>
              </View>
              <Text class={C.cabeceraHora}>{v().hora}</Text>
            </View>

            <View class={C.cuerpo}>
              <View class={C.panel}>
                <Show when={mes()}>
                  {(m) => (
                    <View debugName="MesFijo" class={C.mesPanel} ref={(n: unknown) => (nodoMes = n)}>
                      <View class={C.mesCabecera}>
                        <View debugName="MesAnterior" class={C.mesBoton} focusable onPress={() => hojearMes(-1)}>
                          <Text class={C.mesBotonTexto}>«</Text>
                        </View>
                        <Text class={C.mesTitulo}>{m().titulo}</Text>
                        <View debugName="MesSiguiente" class={C.mesBoton} focusable onPress={() => hojearMes(1)}>
                          <Text class={C.mesBotonTexto}>»</Text>
                        </View>
                      </View>
                      <View class={C.mesFila}>
                        <For each={m().iniciales}>
                          {(l) => (
                            <View class={C.mesInicialCaja}>
                              <Text class={C.mesInicial}>{l}</Text>
                            </View>
                          )}
                        </For>
                      </View>
                      <For each={m().semanas}>
                        {(s) => (
                          <View class={C.mesFila}>
                            <For each={s.dias}>
                              {(c) => (
                                <Show when={c.delMes} fallback={<View class={C.celdaVacia} />}>
                                  <View class={c.enVista ? C.celdaVista : C.celda} focusable onPress={() => elegirDia(c.clave)}>
                                    <View class={c.esHoy ? C.celdaCirculoHoy : C.celdaCirculo}>
                                      <Text class={c.esHoy ? C.celdaNumeroHoy : C.celdaNumero}>{c.numero}</Text>
                                    </View>
                                    <View class={c.punto === "" ? C.puntoNinguno : c.punto === "varios" ? C.puntoVarios : temaCategoria(c.punto).punto} />
                                  </View>
                                </Show>
                              )}
                            </For>
                          </View>
                        )}
                      </For>
                    </View>
                  )}
                </Show>
                <PanelDelDia d={() => v().hoyPanel} abrir={abrirEvento} />
                <Text class={C.panelZona}>{v().zona}</Text>
              </View>

              <View class={C.dias}>
                <Index each={v().columnas}>{(d) => <Columna d={d} abrir={abrirEvento} />}</Index>
              </View>
            </View>

            <View class={C.pie}>
              <Text class={C.pieAviso}>{sync().aviso}</Text>
              <View class={C.sync}>
                <View class={PUNTO_SYNC[sync().modo]} />
                <Text class={sync().modo === "error" || sync().modo === "copia" ? C.syncTextoError : C.syncTexto}>{sync().texto}</Text>
              </View>
              <View class={C.leyenda}>
                <For each={ORDEN_CALENDARIOS}>
                  {(k) => (
                    <View class={C.leyendaItem}>
                      <View class={CALENDARIOS_TEMA[k].muestra} />
                      <Text class={C.leyendaTexto}>{CALENDARIOS_TEMA[k].nombre}</Text>
                    </View>
                  )}
                </For>
              </View>
            </View>

            <Show when={detalle()}>
              {(d) => {
                const scDetalle = cuerpoDetalle(d);
                return (
                <View debugName="CapaDetalle" class={C.capa}>
                  <View debugName="VeloDetalle" class={C.velo} focusable onPress={cerrarEvento}>
                    <Text class={C.veloTexto}>Toca fuera para cerrar</Text>
                  </View>
                  <View debugName="Detalle" class={C.detalle}>
                    <View class={C.detalleCabecera}>
                      <View class={temaCategoria(d().categoria).muestra} />
                      <Text class={temaCategoria(d().categoria).etiqueta}>{d().nombreCategoria}</Text>
                      <View class={C.espaciador} />
                      <View debugName="CerrarDetalle" class={C.cerrar} focusable onPress={cerrarEvento}>
                        <Text class={C.cerrarTexto}>×</Text>
                      </View>
                    </View>
                    <Desplazable
                      debugName="CuerpoDetalle"
                      clase={C.detalleLista}
                      clasePulgar={C.pulgar}
                      alto={d().altoCuerpo}
                      contenido={d().contenido}
                      items={d().renglones}
                      margenPulgar={D.pulgarHueco}
                      anchoPulgar={4}
                      scroller={scDetalle}
                      render={(r) => (
                        <Text class={CLASE_RENGLON[r.tipo]} style={{ posType: 1, insetT: r.top, insetL: r.x, width: r.ancho, height: r.alto }}>
                          {r.texto}
                        </Text>
                      )}
                    />
                  </View>
                </View>
                );
              }}
            </Show>

          </View>
        )}
      </Show>
    </View>
  );
}
