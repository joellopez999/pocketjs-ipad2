// Emite, cada 30 min de 1970 a 2100 y alrededor de las transiciones de 1992-93, la fecha/hora civil calculada por civil.js.
import { aCivil, inicioDiaCivil, numeroDeClave, claveCivilDe } from "../src/core/civil.js";
const out = [];
const paso = 30 * 60000;
for (let ms = Date.UTC(1970, 0, 1); ms < Date.UTC(2100, 0, 1); ms += paso * 7 + 60000) {
  const c = aCivil(ms);
  out.push([ms, c.anio, c.mes, c.dia, c.hora, c.minuto]);
}
for (let ms = Date.UTC(1992, 10, 27); ms < Date.UTC(1993, 1, 7); ms += 60000 * 15) {
  const c = aCivil(ms);
  out.push([ms, c.anio, c.mes, c.dia, c.hora, c.minuto]);
}
const inicios = [];
for (let n = numeroDeClave("1970-01-02"); n < numeroDeClave("2100-01-01"); n += 1) inicios.push([n, inicioDiaCivil(n)]);
await Bun.write(process.argv[2], JSON.stringify({ muestras: out, inicios }));
console.log(out.length, "muestras,", inicios.length, "inicios de día");
