// GET /api/salud → {"ok":true}. Sin clave y sin datos: solo sirve para comprobar el TLS desde Safari del iPad.
export default function salud(_req, res) {
  res.statusCode = 200;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end('{"ok":true}');
}
