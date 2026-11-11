// Reloj de pared vs. reloj de fotogramas.
// El bucle de render del host (fotogramas) solo sirve como "momento de revisar".
// La fecha civil SIEMPRE se deriva del reloj de pared (ms UTC) convertido a Guayaquil.
// Contar fotogramas (p. ej. 60 por segundo) nunca decide la fecha: si la app se suspende,
// el iPad duerme o baja la tasa de fotogramas, el conteo se desfasa.
import { claveCivilDe, msHastaCambioDeDia, aCivil } from "./civil.js";

/**
 * @param {() => number} ahoraMs fuente de reloj de pared (en el host: Date.now() o equivalente).
 */
export function crearReloj(ahoraMs) {
  let ultimaClave = null;
  let ultimoMinuto = null;
  let ultimoMs = null;
  return {
    /** Llamar en cada fotograma o temporizador. Devuelve qué hay que redibujar. */
    tick() {
      const ms = ahoraMs();
      const k = claveCivilDe(ms);
      const c = aCivil(ms);
      const minuto = c.hora * 60 + c.minuto;
      const r = {
        ms,
        clave: k,
        cambioDeDia: ultimaClave !== null && k !== ultimaClave,
        cambioDeMinuto: ultimoMinuto !== null && (minuto !== ultimoMinuto || k !== ultimaClave),
        relojAtras: ultimoMs !== null && ms < ultimoMs,
        primerTick: ultimaClave === null,
        msHastaCambioDeDia: msHastaCambioDeDia(ms),
      };
      ultimaClave = k;
      ultimoMinuto = minuto;
      ultimoMs = ms;
      return r;
    },
  };
}
