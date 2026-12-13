// Modelo de vista puro de soporte.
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
  columnaAncho: 104,
  margen: 16,
  maxItemsPanel: 5,
  maxItemsColumna: 5,
};

const CAR_PANEL = maxCaracteres(236, 18);
const CAR_COLUMNA = maxCaracteres(77, 14);

function etiquetaHora(it) {
  if (it.todoElDia) return TEXTOS.todoElDia;
  return (it.continuaAntes ? "… " : "") + horaCorta(it.desdeMs) + "–" + horaCorta(it.hastaMs) + (it.continuaDespues ? " …" : "");
}

export function modeloVista(ms, eventos, semanas = 0, eventosSemana = eventos) {
  const hoy = claveCivilDe(ms);
  const c = aCivil(ms);
  const semana = agendaSemana(eventosSemana, claveSemanaMostrada(hoy, semanas));
  const itemsHoy = eventosDelDia(eventos, hoy);
  const visiblesHoy = itemsHoy.slice(0, DISENO.maxItemsPanel);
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

export function modeloSinHora() {
  return { error: "Hora no disponible: el reloj del sistema no dio una fecha válida.", aviso: TEXTOS.aviso };
}
