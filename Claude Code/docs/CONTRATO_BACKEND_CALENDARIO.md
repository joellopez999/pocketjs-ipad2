# Contrato backend ↔ iPad: Google Calendar UTM en solo lectura (Fase 5, 2026-11-09)

Estado: **app, contrato, stub de backend con fixtures y puente de red en el host (§5, Fase 5 «red host»)**. No hay proyecto OAuth, ni consola de Google, ni despliegue en Vercel, ni secretos reales. La autorización humana la hace Joel aparte (§7).

## 1. Reglas

- **Solo lectura.** Scope `https://www.googleapis.com/auth/calendar.readonly` (o `calendar.events.readonly`). Nunca escritura.
- **Dónde viven las credenciales.** El client secret y el refresh token de Google viven **solo en el backend**, en variables de entorno del proyecto. Nunca en el iPad, en el repo ni en el `.pocket`. Hay una prueba (`tests/fuente.test.ts`, «sin secretos») que busca formatos de credenciales de Google en `backend/`, `src/`, `app/`, `docs/`, `tests/`, `perfiles/`, `nativo/` y en el `.pocket`.
- **El iPad nunca habla con Google.** Solo llama al endpoint del backend con un **token iPad→backend**: opaco, de al menos 32 caracteres y rotativo. No es un token de Google.
- **Zona y días.** La zona es `America/Guayaquil`. Los días son civiles, como en `src/core/civil.js`.
- **Sin red, ficticios.** Si no hay red ni caché, la app muestra los ficticios, que también sirven para las pruebas offline.

## 2. Endpoint

```yaml
openapi: 3.0.3
info: { title: Calendario iPad — backend de solo lectura, version: "1" }
paths:
  /api/calendario:
    get:
      security: [{ tokenIpad: [] }]
      parameters:
        - { name: desde, in: query, required: true, schema: { type: string, pattern: '^\d{4}-\d{2}-\d{2}$' }, description: primer día civil (incluido) }
        - { name: hasta, in: query, required: true, schema: { type: string, pattern: '^\d{4}-\d{2}-\d{2}$' }, description: día civil EXCLUSIVO; hasta − desde ∈ [1, 120] }
      responses:
        "200": { description: OK, headers: { Cache-Control: { schema: { type: string, enum: [no-store] } } },
                 content: { application/json: { schema: { $ref: "#/components/schemas/Respuesta" } } } }
        "400": { description: "fechas o ventana inválidas — {\"error\":\"fechas\"|\"ventana\"}" }
        "401": { description: "sin token o token distinto — {\"error\":\"token\"}" }
        "405": { description: "método distinto de GET" }
        "500": { description: "backend mal configurado (token esperado < 32 caracteres)" }
        "502": { description: "fallo hablando con Google — {\"error\":\"google\"}, sin detalles" }
components:
  securitySchemes:
    tokenIpad: { type: http, scheme: bearer, description: token iPad→backend, NO de Google }
  schemas:
    Respuesta:
      type: object
      required: [version, zona, desde, hasta, generadoMs, eventos]
      properties:
        version: { type: integer, enum: [1] }
        zona: { type: string, enum: [America/Guayaquil] }
        desde: { type: string }
        hasta: { type: string }
        generadoMs: { type: number, description: instante UTC en ms }
        eventos: { type: array, maxItems: 600, items: { $ref: "#/components/schemas/Evento" } }
    Evento:
      type: object
      required: [id, titulo, todoElDia]
      description: >
        Todo el día: inicio + finExclusivo (YYYY-MM-DD, fin EXCLUSIVO, igual que end.date de Google).
        Con hora: inicioMs + finMs (instantes UTC en ms, [inicio, fin)).
      properties:
        id: { type: string, maxLength: 256 }
        calendarId: { type: string }
        titulo: { type: string }
        todoElDia: { type: boolean }
        inicio: { type: string }
        finExclusivo: { type: string }
        inicioMs: { type: number }
        finMs: { type: number }
        categoria: { type: string, enum: [trabajo, clases, audiencias, personal] }
        colorId: { type: string }
        ubicacion: { type: string }
        descripcion: { type: string, description: texto plano }
        participantes: { type: array, items: { type: string }, description: nombres visibles, sin correos }
```

La fixture `tests/fixtures/respuesta-backend-v1.json` es la salida **exacta** del stub para `tests/fixtures/google-events-ficticio.json`, y una prueba lo comprueba. Las dos fixtures son ficticias, con dominio `.invalid`.

## 3. Mapeo Google → contrato → modelo de la app

| Google `events.list` (`singleEvents=true`) | Contrato | Modelo de la app (`src/data/contrato.js`) |
|---|---|---|
| `status: "cancelled"` | se omite | — |
| `id` (las instancias recurrentes ya vienen expandidas) | `id` | `id`; los duplicados se descartan |
| `summary` | `titulo`, o «(Sin título)» si falta | se pasa a los glifos horneados y se recorta a 200 |
| `start.date` / `end.date` | `todoElDia: true`, `inicio`, `finExclusivo` | igual |
| `start.dateTime` / `end.dateTime` (RFC 3339) | `todoElDia: false`, `inicioMs`, `finMs` | igual |
| `colorId`, calendario | `categoria` según el mapa de configuración del backend (`categoriaPorColor` y luego `categoriaPorCalendario`) | si la categoría es desconocida, se quita y cuenta como «personal» |
| `location` | `ubicacion` | glifos y tope de 200 |
| `description` (puede traer HTML) | `descripcion` en texto plano (`backend/google.js` `textoPlano`) | glifos y tope de 1000 |
| `attendees[]` | `participantes`: `displayName`, o la parte local del correo; nunca el correo completo; sin salas (`resource`) | tope de 30 participantes de 80 caracteres |
| — | — | `origen: "remoto"`, sin `ficticio` |

- **Glifos.** La fuente del iPad solo tiene U+0020–00FF y `– — · … −` (`app/calendario/fonts.json`).
  - Las comillas tipográficas pasan a rectas y `•` pasa a `·`.
  - Los emoji se quitan y cualquier otro carácter pasa a `?`.
  - Ejemplo: «Tutoría Łukasz» se ve como «Tutoría ?ukasz». Si hiciera falta más cobertura, habría que hornear más glifos, a costa de más memoria.
- **Validación.** `validarLista(lista, { origen: "remoto" })` exige `origen: "remoto"` y rechaza `ficticio: true`. La validación por defecto sigue exigiendo `ficticio: true`. Las dos clases nunca se mezclan en una lista.
- **Errores.**
  - Un evento inválido se descarta y se cuenta en `descartados`.
  - Una respuesta con otra `version` o `zona`, con una ventana de más de 120 días o con un JSON roto se rechaza entera. En ese caso la app conserva lo que ya tenía.

## 4. Comportamiento de la app (`src/data/fuente.js`)

- **Prioridad de fuentes:** remota, luego caché, luego ficticios.
  - Sin caché, se muestran los ficticios.
  - Con caché remota, un rango que la caché no cubre sale **vacío** y se pide su ventana. Nunca se rellena con ficticios.
  - Se conserva un nivel de caché anterior. Así un mes o un día que ya estaba en caché sigue con datos aunque la vista salte meses adelante.
- **Ventana pedida:**
  - Va de 7 días antes a 30 días después de lo visible. Lo visible son los 3 días, los 3 siguientes del panel izquierdo y la cuadrícula de 42 días del mes fijo, que desde la Fase 4j siempre está a la vista.
  - Incluye hoy si el total cabe en 120 días.
- **Ritmo de peticiones:**
  - Refresco cada `intervaloMin`: 15 por defecto, configurable entre 1 y 1440.
  - Separación mínima de 10 s entre peticiones.
  - Tras un fallo, se reintenta a los 60 s, 120 s, 240 s… con el intervalo como máximo.
  - Una petición sin respuesta en 30 s se cancela.
- **Caché:** hoy vive en memoria. Si el host monta el módulo `fs` de PocketJS (capacidad `data.fs`, spec `contracts/spec/fs.ts` del upstream), el `almacen` opcional la persiste. Una caché dañada se ignora.
- **Indicador en el pie:** un punto de 8 px y un texto corto, en el tema cálido:

| Modo | Texto | Punto | Aviso de la izquierda del pie |
|---|---|---|---|
| `sin-red` (el host no tiene `http`, como el iPad 2 hoy) | «Sin red» | gris | DATOS FICTICIOS… |
| `sin-backend` (hay `http` pero no configuración) | «Sin backend» | gris | DATOS FICTICIOS… |
| `sincronizando` (primera petición) | «Sincronizando…» | amarillo | DATOS FICTICIOS… |
| `al-dia` | «Sync 10:15» (o «Sync 8 nov» si es de otro día) | verde | «Calendario UTM — solo lectura» |
| `copia` (falló, pero hay caché) | «Sin red · copia 10:15», «Token rechazado · copia …», «Error HTTP 500 · copia …», «Sin respuesta · …», «Respuesta inválida · …» | rojo | «Calendario UTM — solo lectura» |
| `error` (falló y no hay caché) | «Token rechazado», «Sin red»… | rojo | DATOS FICTICIOS… |

## 5. Puente de red en el host (implementado en la Fase 5, «Encargo red host Fase5»)

`nativo/ipad2-ios9/host.c` instala la API que espera `detectarHttp()`. Lo hace como **extensión nativa** del upstream: `pocket_native_extension_v1`, cuyo `boot` recibe el `JSContext`. El diseño completo y sus riesgos están en Resultado.md, en «Red host Fase5».

```text
globalThis.http.get(url, cabeceras) -> handle > 0 | 0   // 0: sin config, URL fuera de la base, 2 en vuelo, segundo plano
globalThis.http.poll(handle) -> null | { status, body } // status 0 = red/TLS/timeout/cuerpo > 512 KiB/cancelada
globalThis.http.cancel(handle)
globalThis.__CALENDARIO_BACKEND = { url, token: "gestionado-por-el-host", intervaloMin }   // solo con config válida
```

- **La petición:**
  - Solo GET, con `NSURLSession` efímera, TLS ≥ 1.2 y 30 s de timeout.
  - El delegado va en la cola principal: nunca bloquea el render.
  - **Un único origen:** la URL debe ser exactamente la base del archivo de configuración, o la base + `?` + una query con caracteres `[A-Za-z0-9-_.=&%]`.
  - No sigue redirecciones; el 3xx llega al guest como «Error HTTP 3xx».
  - Cuerpo de 512 KiB como máximo; si se pasa, `status 0`.
- **Cabeceras:** el host ignora las del guest y pone `Accept: application/json` y `Authorization: Bearer <token del archivo>`. El guest solo ve el marcador `gestionado-por-el-host`.
- **Segundo plano:** al perder el primer plano se cancelan las peticiones, que terminan con `status 0`, y `get()` devuelve 0. Al volver, el guest reintenta con su espera.
- **Status:**
  - Campos `http=absent|sin-config|config-invalida|present`, `http_ok`, `http_fallos`, `http_rechazadas`, `http_ultimo_status`, `http_ultimo_bytes`, `http_ultimo_intento` y `http_ultimo_exito`.
  - Nunca incluye la URL, el cuerpo ni el token.
  - `svc` sigue siendo el estado de svcwire USB (`absent`).

### 5.1 Cómo colocar el archivo de configuración en el iPad (Joel)

El archivo es `/var/mobile/Library/Preferences/dev.local.calendario-ipad2.backend.json`. Está fuera del bundle firmado, fuera del repo y fuera del `.pocket`.

```json
{ "url": "https://<tu-proyecto>.vercel.app/api/calendario", "token": "<IPAD_API_TOKEN, ≥ 32 caracteres [A-Za-z0-9._~+/=-]>", "intervaloMin": 15 }
```

- **Requisitos que comprueba el host:**
  - archivo regular, no un enlace simbólico;
  - del usuario `mobile`, el mismo que ejecuta la app;
  - permisos **600** (o 400): ningún bit de grupo ni de otros;
  - entre 2 B y 4 KiB;
  - `url` con `https://`, sin `@`, `?` ni `#`, de 512 caracteres como máximo.

  Si algo falla, el status dice `http=config-invalida` y la app sigue con los ficticios y «Sin backend».
- **Cómo copiarlo** (por SSH al iPad, con tu autorización; el token no pasa por el repo ni por los logs):

  ```sh
  scp backend.json mobile@<ipad>:/var/mobile/Library/Preferences/dev.local.calendario-ipad2.backend.json
  ssh mobile@<ipad> 'chmod 600 /var/mobile/Library/Preferences/dev.local.calendario-ipad2.backend.json'
  ```

- **Cuándo se lee:** solo al arrancar la app. Si cambias el archivo, cierra la app y vuelve a abrirla.
- **Cómo comprobarlo:** en `pocketjs.status`, `http=present` y, tras la primera sincronización, `http_ok ≥ 1` y `http_ultimo_status=200`.
- **Rotar el token:** cambia el archivo y el backend a la vez y reinicia la app.

### 5.2 Stub LAN en el ASUS (desarrollo)

**Este build no admite HTTP claro:** el host solo acepta bases `https://` y el `Info.plist` no lleva excepción ATS.
- En iOS 9 las excepciones ATS por dirección IP no son fiables, y `NSAllowsLocalNetworking` llegó en iOS 10.
- Abrir ATS de forma global (`NSAllowsArbitraryLoads`) está prohibido por el encargo.

Para probar contra el ASUS (192.168.100.35) hace falta **HTTPS** en el stub, con un certificado en el que confíe el iPad. Por ejemplo, una CA de desarrollo instalada como perfil en el iPad y un certificado para `asus-calendario.local`, servido con TLS 1.2. Ejemplo **no ejecutado**:

```sh
# en el ASUS, con el stub del repo (backend/manejador.js) envuelto en un servidor HTTPS de Bun/Node:
#   tls: { cert, key }  ·  puerto 8443  ·  tokenEsperado desde una variable de entorno local
# archivo del iPad: { "url": "https://asus-calendario.local:8443/api/calendario", "token": "…" }
```

Si se necesitara HTTP claro de verdad, sería un cambio aparte y explícito del `Info.plist` (`perfiles/ipad2-ios9-dev/contrato.ts`), que hay que autorizar y verificar en el dispositivo. La ruta recomendada sigue siendo Vercel.

## 6. Backend recomendado: Vercel (TLS 1.2), con un stub LAN opcional

- **Por qué no un servidor en la LAN como ruta principal:** la Mac está en 192.168.10.x y el iPad en 192.168.100.x; son subredes distintas.
- **Stub en el ASUS (192.168.100.35):** sí alcanzaría el iPad y sirve para probar con HTTP en desarrollo. Pero es frágil:
  - depende de que el PC esté encendido;
  - la IP la asigna DHCP;
  - no hay HTTPS cómodo en iOS 9.
- **Ruta principal: Vercel con HTTPS.** Una función serverless envuelve `backend/manejador.js`. Ejemplo **no incluido ni desplegado**:

```js
// api/calendario.js — EJEMPLO para Vercel (no está en el repo, no se ha desplegado)
import { crearManejador } from "../backend/manejador.js";
const manejar = crearManejador({
  tokenEsperado: process.env.IPAD_API_TOKEN,      // ≥ 32 caracteres aleatorios
  calendarId: process.env.UTM_CALENDAR_ID,
  listarEventos: listarConGoogle,                  // refresh token → access token → events.list paginado
  mapa: { categoriaPorCalendario: { [process.env.UTM_CALENDAR_ID]: "clases" } },
});
export default async function (req, res) {
  const r = await manejar({ method: req.method, url: req.url, headers: req.headers });
  res.status(r.status);
  for (const [k, v] of Object.entries(r.headers)) res.setHeader(k, v);
  res.send(r.body);
}
```

- **`listarConGoogle`** queda fuera de este repo:
  - usa `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` y el refresh token; mejor guardar el refresh token cifrado;
  - pide `POST https://oauth2.googleapis.com/token` (`grant_type=refresh_token`);
  - después pide `GET https://www.googleapis.com/calendar/v3/calendars/{id}/events?timeMin&timeMax&timeZone&singleEvents=true&orderBy=startTime&maxResults=250&pageToken`, pasando por todas las páginas.
- **Rotación del token del iPad:** una mejora futura es aceptar dos tokens, el actual y el anterior, durante el cambio.

## 7. Qué hace Joel (fuera de Claude)

1. Crear el cliente OAuth de Google con `calendar.readonly`, autorizar la cuenta UTM una vez y guardar el refresh token en el backend.
2. Generar `IPAD_API_TOKEN` y configurarlo en el backend. Más adelante, ponerlo también en el archivo de configuración del iPad, que no se commitea.
3. Autorizar el **encargo HOST de red** (§5) cuando quiera tráfico real en el iPad.
4. Decidir si la primera prueba se hace con Vercel o con el stub LAN del ASUS.

## 8. Archivos

- **App:**
  - `src/data/contrato.js` y `.d.ts`: contrato, ventana, glifos y normalización.
  - `src/data/fuente.js` y `.d.ts`: fuente, caché e indicador.
  - `src/core/eventos.js`: validación por origen.
  - `src/core/es.js`: textos.
  - `src/ui/tema.ts`: clases `sync*` y pares de contraste.
  - `app/calendario/app.tsx`: cableado y pie.
- **Backend stub:** `backend/google.js` (mapeo) y `backend/manejador.js` (endpoint con dependencias inyectadas).
- **Pruebas:**
  - `tests/fuente.test.ts`: 19 pruebas. Incluye 3 e2e con un host `http` simulado en `tests/ayudas/arnes-toques.ts`.
  - `tests/fixtures/google-events-ficticio.json` y `tests/fixtures/respuesta-backend-v1.json`.
