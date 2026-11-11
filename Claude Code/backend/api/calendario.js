// Función de Vercel (runtime Node): GET /api/calendario?desde=AAAA-MM-DD&hasta=AAAA-MM-DD.
// Los secretos (CLAVE_IPAD, ICAL_*) se leen de las variables de entorno del proyecto; nunca del repo.
// La caché de 5 minutos vive en esta instancia (`manejar` se crea una vez por instancia caliente).
import { crearManejador } from "../lib/manejador.js";

const manejar = crearManejador({ entorno: process.env });

export default async function calendario(req, res) {
  const r = await manejar({ method: req.method, url: req.url, headers: req.headers });
  res.statusCode = r.status;
  for (const [k, v] of Object.entries(r.headers)) res.setHeader(k, v);
  res.end(r.body);
}
