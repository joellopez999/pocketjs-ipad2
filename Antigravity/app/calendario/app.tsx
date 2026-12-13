// Calendario de ESCRITORIO en 3 columnas para iPad 2 (1024x768 lógicos, densidad 1, horizontal).
//   - Izquierda 30% (307 px): mes actual arriba y mes siguiente debajo (deslizable horizontalmente).
//   - Centro 40% (410 px): día actual con sus eventos.
//   - Derecha 30% (307 px): día siguiente con sus eventos.
//   - Ventana flotante de detalle de evento + barra inferior con sincronización ("Datos de ejemplo" si
//     se usan ficticios sin config ni caché) y batería real del iPad (UIDevice, consultada cada 60 s).
import { For, Index, Show, createEffect, createMemo, createSignal, on, untrack } from "solid-js";
import type { Accessor } from "solid-js";
import { View, Text } from "@pocketjs/framework/components";
import { onFrame } from "@pocketjs/framework/lifecycle";
import { createGesture } from "@pocketjs/framework/gesture";
import { createScroller } from "@pocketjs/framework/kinetics";
import { Desplazable, estiloItem } from "./desplazable.tsx";
import { masAbajo, maximo } from "../../src/ui/desplazamiento.js";
import { reportAppAction } from "@pocketjs/framework/host";
import { crearReloj } from "../../src/core/reloj.js";
import { claveCivilDe } from "../../src/core/civil.js";
import { ficticiosParaRango } from "../../src/data/ficticios.js";
import { crearFuente, detectarAlmacen, detectarHttp, leerConfig } from "../../src/data/fuente.js";
import type { Fuente } from "../../src/data/fuente.js";
import { leerBateria, formatearBateria, INTERVALO_BATERIA_MS } from "../../src/data/bateria.js";
import { DIAS_CONSULTA, ventanaConsulta } from "../../src/data/contrato.js";
import { modeloSinHora } from "../../src/ui/modelo.js";
import {
  modeloEscritorio,
  detalleEvento,
  modeloMes,
  mesDe,
  moverMes,
  cuadriculaMes,
  valorMes,
  deslizarMes,
  DISENO_ESCRITORIO as D,
} from "../../src/ui/escritorio.js";
import { ACCIONES, ACCIONES_PANEL, LIMITE_DIAS, LIMITE_MESES, claveInicio } from "../../src/ui/navegacion.js";
type AccionNavegacion = (typeof ACCIONES)[keyof typeof ACCIONES];
import { CLASES as C, TEXTO_TODO_DIA, temaCategoria } from "../../src/ui/tema.ts";
import type { VistaError } from "../../src/ui/modelo.js";
import type { EscritorioTresColumnas, ColumnaDia, MesModelo, Renglon } from "../../src/ui/escritorio.js";

function fuenteReloj(): number {
  const fijo = (globalThis as { __CALENDARIO_MS_FIJO?: unknown }).__CALENDARIO_MS_FIJO;
  return typeof fijo === "number" ? fijo : Date.now();
}

function listaDias(f: Fuente, ms: number, dias: number): unknown[] {
  return f.eventos(claveInicio(claveCivilDe(ms), dias), DIAS_CONSULTA);
}

function calcular(f: Fuente, ms: number, dias: number): EscritorioTresColumnas | VistaError {
  try {
    return modeloEscritorio(ms, listaDias(f, ms, dias), dias);
  } catch (_e) {
    return modeloSinHora();
  }
}

type Flotante = { tipo: "evento"; id: string } | null;

function clasePunto(punto: string): string {
  if (punto === "varios") return C.puntoVarios;
  return temaCategoria(punto).punto;
}

function claseSyncPunto(modo: string): string {
  if (modo === "al-dia") return C.syncPuntoOk;
  if (modo === "sincronizando") return C.syncPuntoEnCurso;
  if (modo === "error" || modo === "copia") return C.syncPuntoError;
  return C.syncPuntoApagado;
}

function claseRenglon(tipo: Renglon["tipo"]): string {
  if (tipo === "titulo") return C.detalleTitulo;
  if (tipo === "rotulo") return C.detalleRotulo;
  if (tipo === "valor") return C.detalleValor;
  if (tipo === "calendario") return C.detalleCalendario;
  return C.detalleCuerpo;
}

function MesBloque(p: { mes: MesModelo; debugName: string }) {
  return (
    <View debugName={p.debugName} class={C.mesPanel}>
      <View class={C.mesCabecera}>
        <Text class={C.mesTitulo}>{p.mes.titulo}</Text>
      </View>
      <View class={C.mesFila}>
        <For each={p.mes.iniciales}>
          {(ini) => <Text class={C.mesInicial}>{ini}</Text>}
        </For>
      </View>
      <For each={p.mes.semanas}>
        {(sem) => {
          const diasMes = () => sem.dias.filter((d) => d.delMes);
          const desplazamiento = () => {
            const idx = sem.dias.findIndex((d) => d.delMes);
            return idx > 0 ? idx * D.celdaMesAncho : 0;
          };
          return (
            <Show when={diasMes().length > 0}>
              <View class={C.mesFila}>
                <For each={diasMes()}>
                  {(dia, i) => (
                    <View
                      class={dia.enVista ? C.celdaVista : C.celda}
                      style={i() === 0 && desplazamiento() > 0 ? { marginL: desplazamiento() } : {}}
                    >
                      <Show when={dia.esHoy} fallback={<Text class={C.celdaNumero}>{dia.numero}</Text>}>
                        <View class={C.celdaCirculoHoy}>
                          <Text class={C.celdaNumeroHoy}>{dia.numero}</Text>
                        </View>
                      </Show>
                      <Show when={dia.punto}>
                        <View class={clasePunto(dia.punto)} />
                      </Show>
                    </View>
                  )}
                </For>
              </View>
            </Show>
          );
        }}
      </For>
    </View>
  );
}

function ColumnaDiaVista(p: {
  col: Accessor<ColumnaDia>;
  esHoy: boolean;
  debugName: string;
  abrir: (id: string) => void;
}) {
  const scroller = createScroller({
    max: () => maximo(p.col().contenido, D.columnaLista),
    extent: () => D.columnaLista,
  });
  createEffect(on(() => p.col().clave, () => scroller.scrollTo(0), { defer: true }));
  const pendientes = createMemo(() => masAbajo(p.col().items, scroller.offset(), D.columnaLista));

  return (
    <View debugName={p.debugName} class={p.esHoy ? C.columnaHoy : C.columna}>
      <View class={C.columnaCabecera}>
        <View class={p.col().esHoy ? C.circuloHoy : C.circuloOtro}>
          <Text class={p.col().esHoy ? C.numeroHoy : C.numeroOtro}>{p.col().numero}</Text>
        </View>
        <View class={C.columnaTextos}>
          <Text class={p.col().esHoy ? C.columnaDiaHoy : C.columnaDia}>{p.col().etiqueta + " · " + p.col().diaNombre}</Text>
          <Text class={C.columnaEtiqueta}>{p.col().fechaTexto}</Text>
        </View>
      </View>
      <Show
        when={p.col().items.length > 0}
        fallback={
          <View class={C.columnaVacio} style={{ height: D.columnaLista }}>
            <Text class={C.columnaVacioTexto}>Sin eventos</Text>
          </View>
        }
      >
        <Desplazable
          debugName={p.debugName + "-lista"}
          clase={C.columnaLista}
          clasePulgar={C.pulgar}
          alto={D.columnaLista}
          contenido={p.col().contenido}
          items={p.col().items}
          margenPulgar={D.pulgarHueco}
          anchoPulgar={4}
          scroller={scroller}
          render={(it) => (
            <View
              class={it.todoElDia ? temaCategoria(it.categoria).tarjetaColumnaTodoDia : temaCategoria(it.categoria).tarjetaColumna}
              style={estiloItem(it)}
              focusable
              onPress={() => p.abrir(it.id)}
            >
              <Show when={!it.todoElDia}>
                <View class={temaCategoria(it.categoria).barra} />
              </Show>
              <View class={C.tarjetaTextos}>
                <Text class={it.todoElDia ? TEXTO_TODO_DIA.etiqueta : temaCategoria(it.categoria).etiqueta}>
                  {it.etiqueta}
                </Text>
                <For each={it.lineas}>
                  {(ln) => (
                    <Text class={it.todoElDia ? TEXTO_TODO_DIA.textoColumna : temaCategoria(it.categoria).textoColumna}>
                      {ln}
                    </Text>
                  )}
                </For>
              </View>
            </View>
          )}
        />
      </Show>
      <View class={C.columnaPista}>
        <Text class={C.columnaPistaTexto}>
          {pendientes() > 0 ? "Desliza: " + pendientes() + " más abajo" : ""}
        </Text>
      </View>
    </View>
  );
}

export function Calendario() {
  const reloj = crearReloj(fuenteReloj);
  const [ms, setMs] = createSignal(fuenteReloj());
  const [bateria, setBateria] = createSignal(leerBateria());
  let ultimaBateriaMs = untrack(ms);

  onFrame(() => {
    try {
      const t = reloj.tick();
      if (t.primerTick || t.cambioDeMinuto || t.cambioDeDia) setMs(t.ms);
      if (t.ms - ultimaBateriaMs >= INTERVALO_BATERIA_MS || t.relojAtras) {
        ultimaBateriaMs = t.ms;
        setBateria(leerBateria());
      }
    } catch (_e) {
      setMs(NaN);
    }
  });

  const [flotante, setFlotante] = createSignal<Flotante>(null);
  const [dias, setDias] = createSignal(0);
  const [desfaseMes, setDesfaseMes] = createSignal(0);

  const fuente = crearFuente({
    http: detectarHttp(),
    config: leerConfig(),
    ficticios: ficticiosParaRango,
    almacen: detectarAlmacen(),
  });
  const [version, setVersion] = createSignal(0);

  const mesActual = createMemo(() => moverMes(mesDe(claveInicio(claveCivilDe(ms()), dias())), desfaseMes()));
  const mesSiguiente = createMemo(() => moverMes(mesActual(), 1));

  const ventana = () => {
    const hoy = claveCivilDe(ms());
    const m = mesActual();
    return ventanaConsulta(hoy, claveInicio(hoy, dias()), m, cuadriculaMes(m.anio, m.mes));
  };

  const mesClave = createMemo(() => mesActual().anio * 100 + mesActual().mes);
  createEffect(on(mesClave, () => fuente.refrescar(), { defer: true }));

  if (fuente.remota) {
    onFrame(() => {
      try {
        if (fuente.tick(fuenteReloj(), ventana)) setVersion(version() + 1);
      } catch (_e) {
        // Un fallo de red o de datos nunca tumba la app.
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
    let next = 0;
    if (accion === ACCIONES.anterior) next = Math.max(-LIMITE_DIAS, dias() - 1);
    else if (accion === ACCIONES.siguiente) next = Math.min(LIMITE_DIAS, dias() + 1);
    setDias(next);
    setDesfaseMes(0);
    reportAppAction(accion, next);
  };

  const mes1Modelo = createMemo(() => {
    version();
    const hoy = claveCivilDe(ms());
    const m = mesActual();
    const q = cuadriculaMes(m.anio, m.mes);
    return modeloMes(hoy, m, fuente.eventos(q.inicio, q.dias), claveInicio(hoy, dias()));
  });

  const mes2Modelo = createMemo(() => {
    version();
    const hoy = claveCivilDe(ms());
    const m = mesSiguiente();
    const q = cuadriculaMes(m.anio, m.mes);
    return modeloMes(hoy, m, fuente.eventos(q.inicio, q.dias), claveInicio(hoy, dias()));
  });

  const hojearMes = (delta: number) => {
    const next = Math.max(-LIMITE_MESES, Math.min(LIMITE_MESES, desfaseMes() + delta));
    if (next === desfaseMes()) return;
    setDesfaseMes(next);
    const m = moverMes(mesDe(claveInicio(claveCivilDe(ms()), dias())), next);
    reportAppAction(delta < 0 ? ACCIONES_PANEL.mesAnterior : ACCIONES_PANEL.mesSiguiente, valorMes(m));
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let panelMeses: any;
  createGesture({
    region: { node: () => panelMeses },
    axis: "x",
    onPanEnd: (c) => {
      const d = deslizarMes(c.dx, c.dy);
      if (d !== 0) hojearMes(d);
    },
  });

  const abrirEvento = (id: string) => {
    setFlotante({ tipo: "evento", id });
    reportAppAction(ACCIONES_PANEL.eventoAbrir, 1);
  };
  const cerrarEvento = () => {
    setFlotante(null);
    reportAppAction(ACCIONES_PANEL.eventoCerrar, 0);
  };

  const cuerpoDetalle = (d: Accessor<{ id: string; contenido: number; altoCuerpo: number }>) =>
    createScroller({ max: () => maximo(d().contenido, d().altoCuerpo), extent: () => d().altoCuerpo });

  const detalle = createMemo(() => {
    const f = flotante();
    if (!f || f.tipo !== "evento") return null;
    version();
    try {
      return detalleEvento(listaDias(fuente, ms(), dias()), f.id);
    } catch (_e) {
      return null;
    }
  });

  return (
    <View debugName="calendario-raiz" class={C.raiz}>
      <Show
        when={ok()}
        fallback={
          <View class={C.errorCaja}>
            <Text class={C.errorTitulo}>{(vista() as VistaError).error}</Text>
            <Text class={C.errorAviso}>{(vista() as VistaError).aviso}</Text>
          </View>
        }
      >
        {(v) => (
          <View class={C.contenido}>
            <View class={C.cabecera}>
              <View class={C.cabeceraBloque}>
                <Text class={C.hoyNumero}>{v().hoyNumero}</Text>
                <View class={C.cabeceraTextos}>
                  <Text class={C.hoyDetalle}>{v().hoyDetalle}</Text>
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
              <View debugName="columna-meses" class={C.panel} ref={(n: unknown) => (panelMeses = n)}>
                <MesBloque debugName="mes-actual" mes={mes1Modelo()} />
                <MesBloque debugName="mes-siguiente" mes={mes2Modelo()} />
              </View>
              <ColumnaDiaVista
                debugName="columna-hoy"
                col={() => v().columnaHoy}
                esHoy={true}
                abrir={abrirEvento}
              />
              <ColumnaDiaVista
                debugName="columna-manana"
                col={() => v().columnaManana}
                esHoy={false}
                abrir={abrirEvento}
              />
            </View>
            <View debugName="barra-inferior" class={C.pie}>
              <View class={C.sync}>
                <View class={claseSyncPunto(sync().modo)} />
                <Text class={sync().esEjemplo ? C.pieEjemplo : sync().modo === "error" || sync().modo === "copia" ? C.syncTextoError : C.syncTexto}>
                  {sync().esEjemplo ? "Datos de ejemplo" : sync().texto}
                </Text>
              </View>
              <Text debugName="bateria-estado" class={C.bateriaTexto}>
                {"Batería: " + formatearBateria(bateria())}
              </Text>
            </View>
          </View>
        )}
      </Show>

      <Show when={detalle()}>
        {(d) => {
          const sc = createMemo(on(() => d().id, () => untrack(() => cuerpoDetalle(d))));
          return (
            <View debugName="capa-detalle" class={C.capa}>
              <View class={C.velo} focusable onPress={cerrarEvento}>
                <Text class={C.veloTexto}>Toca fuera para cerrar</Text>
              </View>
              <View debugName="panel-detalle" class={C.detalle}>
                <View class={C.detalleCabecera}>
                  <View class={temaCategoria(d().categoria).barra} />
                  <Text class={temaCategoria(d().categoria).etiqueta}>{d().nombreCategoria}</Text>
                  <View class={C.espaciador} />
                  <View class={C.cerrar} focusable onPress={cerrarEvento}>
                    <Text class={C.cerrarTexto}>×</Text>
                  </View>
                </View>
                <Desplazable
                  debugName="detalle-cuerpo"
                  clase={C.detalleLista}
                  clasePulgar={C.pulgar}
                  alto={d().altoCuerpo}
                  contenido={d().contenido}
                  items={d().renglones}
                  margenPulgar={D.pulgarHueco}
                  anchoPulgar={4}
                  scroller={sc()}
                  render={(r) => (
                    <Text
                      class={claseRenglon(r.tipo)}
                      style={{ posType: 1, insetT: r.top, insetL: r.x, width: r.ancho, height: r.alto }}
                    >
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
  );
}

export default Calendario;
