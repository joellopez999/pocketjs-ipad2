// Modelo de vista puro para la app PocketJS (app/calendario/app.tsx).
// No depende de PocketJS: la app solo mapea este objeto a <View>/<Text>, y las pruebas
// lo verifican sin el host. Límites de texto calculados para las ranuras de fuente Inter
// horneadas por PocketJS (styling.md: text-base 16 px, text-xl 20 px), con una estimación
// de 0,55 em por carácter que hay que confirmar en el dispositivo.
import { claveCivilDe, aCivil, numeroDeClave, diaSemanaDeNumero, fechaDeNumero, semanaISO } from "../core/civil.js";
import { agendaSemana, eventosDelDia, categoriaDe } from "../core/eventos.js";
import { DIAS, DIAS_CORTOS, MESES, TEXTOS, mayuscula, cabeceraDia, horaCorta, tituloSemana, rangoSemana, mesAnioSemana } from "../core/es.js";
import { envolver, maxCaracteres } from "./escena.js";
import { claveSemanaMostrada, textoRelativoSemanas as textoRelativo } from "./navegacion.js";

export const DISENO = {
  ancho: 1024,
  alto: 768,
  densidad: 1,
  cabeceraAlto: 64,
  pieAlto: 32,
  panelAncho: 296,
  columnaAncho: 104, // 296 + 7 * 104 = 1024
  margen: 16,
  maxItemsPanel: 5,
  maxItemsColumna: 5,
};

// Fase 4h: tarjetas con barra de categoría. Panel: 296 − p-4 (32) − p-2 (16) − barra 4 − gap 8 = 236 px
// a text-lg (18 px) → 23 car. Columna: 104 − px-1 (8) − p-1 (8) − barra 3 − gap 4 − 4 = 77 px a text-sm
// (14 px) → 10 car. Mismos límites que antes (≤ 24 y 10) con la estimación de 0,55 em.
const CAR_PANEL = maxCaracteres(236, 18); // text-lg
const CAR_COLUMNA = maxCaracteres(77, 14); // text-sm

function etiquetaHora(it) {
  if (it.todoElDia) return TEXTOS.todoElDia;
  return (it.continuaAntes ? "… " : "") + horaCorta(it.desdeMs) + "–" + horaCorta(it.hastaMs) + (it.continuaDespues ? " …" : "");
}

/**
 * @param {number} ms instante del reloj de pared (UTC ms)
 * @param {Array} eventos lista validada (todos ficticios) para el panel de HOY
 * @param {number} [semanas] desplazamiento de la semana visible respecto de la de hoy (navegación)
 * @param {Array} [eventosSemana] lista validada para la semana visible (por defecto `eventos`)
 */
export function modeloVista(ms, eventos, semanas = 0, eventosSemana = eventos) {
  const hoy = claveCivilDe(ms);
  const c = aCivil(ms);
  const semana = agendaSemana(eventosSemana, claveSemanaMostrada(hoy, semanas));
  const itemsHoy = eventosDelDia(eventos, hoy);
  const visiblesHoy = itemsHoy.slice(0, DISENO.maxItemsPanel);
  // Indicador «ahora» del panel: línea antes del primer evento con hora que aún no terminó.
  const iAhora = visiblesHoy.findIndex((it) => !it.todoElDia && it.hastaMs > ms);
  const claves = semana.map((d) => d.clave);
  return {
    hoy,
    titulo: tituloSemana(claves),
    semanas,
    relativa: textoRelativo(semanas),
    mesAnio: mesAnioSemana(claves),
    rango: rangoSemana(claves),
    semanaTexto: TEXTOS.semana + " " + semanaISO(claves[0]).semana + " · " + textoRelativo(semanas),
    panel: {
      etiqueta: TEXTOS.hoy,
      diaSemana: mayuscula(DIAS[c.diaSemana - 1]),
      fecha: c.dia + " de " + MESES[c.mes - 1],
      anio: "" + c.anio,
      hora: horaCorta(ms),
      vacio: itemsHoy.length === 0 ? TEXTOS.sinEventos : "",
      items: visiblesHoy.map((it, i) => ({
        id: it.evento.id,
        todoElDia: it.todoElDia,
        categoria: categoriaDe(it.evento),
        lineaAntes: i === iAhora,
        enCurso: !it.todoElDia && it.desdeMs <= ms && ms < it.hastaMs,
        etiqueta: etiquetaHora(it),
        lineas: envolver(it.evento.titulo, CAR_PANEL, 2),
      })),
      mas: itemsHoy.length > visiblesHoy.length ? "+" + (itemsHoy.length - visiblesHoy.length) + " más" : "",
      lineaAlFinal: visiblesHoy.length > 0 && iAhora < 0,
    },
    dias: semana.map((d) => {
      const vis = d.items.slice(0, DISENO.maxItemsColumna);
      return {
        clave: d.clave,
        cabecera: cabeceraDia(d.clave),
        diaCorto: DIAS_CORTOS[diaSemanaDeNumero(numeroDeClave(d.clave)) - 1],
        numero: "" + fechaDeNumero(numeroDeClave(d.clave)).dia,
        esHoy: d.clave === hoy,
        items: vis.map((it) => ({
          id: it.evento.id + "@" + d.clave,
          todoElDia: it.todoElDia,
          categoria: categoriaDe(it.evento),
          hora: it.todoElDia ? "" : horaCorta(it.desdeMs),
          lineas: envolver(it.evento.titulo.replace(/^\[F\] /, ""), CAR_COLUMNA, 3),
        })),
        mas: d.items.length > vis.length ? "+" + (d.items.length - vis.length) + " más" : "",
      };
    }),
    aviso: TEXTOS.aviso,
    zona: TEXTOS.zona,
  };
}

/** Modelo para cuando el reloj de pared no da un instante válido (p. ej. Date.now() = 0). */
export function modeloSinHora() {
  return { error: "Hora no disponible: el reloj del sistema no dio una fecha válida.", aviso: TEXTOS.aviso };
}
