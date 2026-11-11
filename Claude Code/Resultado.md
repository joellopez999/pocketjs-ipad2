# Resultado

## Calendarios reales Fase 5, 2026-11-11 («Encargo calendarios reales Fase5.txt»): esquema APROBADO (ruta A y cambios de host a, b y c)

Estado: Joel aprobó la ruta A y los cambios de host.c (2026-11-11). Ver «Qué se aplicó (Fase 5 calendarios reales)» al final de esta sección. Este documento no contiene ningún secreto: los nombres en MAYÚSCULAS son variables cuyo valor pone Joel.

Punto de partida, que ya existe y se reutiliza:
- Puente HTTPS del host: `http.get/poll/cancel`, solo GET a un único origen, TLS ≥ 1.2, Bearer puesto por el host.
- Archivo de configuración del iPad, fuera del bundle.
- `src/data/fuente.js`, con caché en memoria, reintentos e indicador en el pie.
- Stub `backend/` con el mapeo de Google `events.list`.

Lo nuevo es el backend real, los tres calendarios, los colores, la caché en disco y los disparadores de refresco.

### 1. Fuente de datos: A (iCal secreto) frente a B (OAuth)

| | **A. Dirección secreta iCal** | **B. OAuth `calendar.readonly`** |
|---|---|---|
| Qué guarda Vercel | 3 URLs secretas (`ICAL_UTM`, `ICAL_DESPACHO`, `ICAL_PERSONAL`) | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` y 3 refresh tokens (cifrados con `CLAVE_CIFRADO`) |
| Trabajo de Joel en Google | Copiar 3 URLs (2 minutos por cuenta) | Proyecto en Cloud Console, pantalla de consentimiento, cliente OAuth y autorizar 3 cuentas |
| Caducidad | No caduca; se invalida solo si Joel la «restablece» | En modo *Testing* los refresh tokens caducan a los **7 días**. Hay que publicar la app en *Producción* sin verificar (aviso «Google no ha verificado esta app», límite de 100 usuarios) |
| Bloqueo de la UTM | El admin puede **ocultar la dirección secreta** si restringe el uso compartido externo | El admin puede **bloquear apps de terceros no configuradas** (`Error 400: admin_policy_enforced`) |
| Recurrentes | Las expande el backend (RRULE, EXDATE, RDATE y excepciones RECURRENCE-ID) | Las expande Google (`singleEvents=true`) |
| Zonas horarias | El backend convierte TZID con `Intl` (Node trae ICU completo) | Google entrega RFC 3339 con desfase |
| Cancelados | `STATUS:CANCELLED` en el evento o en una excepción | `status: "cancelled"`; con `showDeleted=false` no vienen |
| Riesgo si se filtra | Quien tenga la URL lee **todo** ese calendario hasta que se restablezca | Quien tenga el refresh token y el client secret lee **todos** los calendarios de la cuenta |
| Frescura | Google genera el .ics al pedirlo; normalmente refleja cambios en minutos, sin garantía escrita | Inmediata |
| Código | Analizador iCal y expansor de recurrencias propios, sin dependencias npm | Ya existe el mapeo (`backend/google.js`); faltan el canje del token y la paginación |

**Recomiendo A** para los tres calendarios:
- no tiene pasos OAuth, no caduca a los 7 días y no hay consola de Google;
- cada secreto da acceso a un solo calendario, no a una cuenta entera;
- el backend no depende de ninguna librería externa: lo escribo y lo pruebo aquí, sin red.

**Plan de reserva, solo para la UTM** si su admin ocultó la dirección secreta (se decide después de la comprobación del paso G1):
1. Si la UTM permite compartir fuera del dominio «con todos los detalles», Joel comparte el calendario UTM con su Gmail personal. El backend lo lee por **B** con la cuenta personal, que no tiene restricciones de admin. Es un único OAuth, de una cuenta Gmail.
2. Si tampoco lo permite, **B** con la cuenta UTM, lo que requiere que el TI de la UTM marque el cliente OAuth como confiable.

Cualquiera de las dos sería un encargo aparte: hoy **solo implemento A** y dejo el adaptador B como está (stub con pruebas).

**Cómo comprobar si la UTM permite la dirección secreta (G1, Joel, 2 minutos):**
1. En calendar.google.com, con la cuenta UTM, ve a ⚙ Configuración y, bajo «Configuración de mis calendarios», elige tu calendario. Busca «Integrar el calendario».
2. Si aparece **«Dirección secreta en formato iCal»** con una URL que termina en `basic.ics`, está habilitada. Si la sección no aparece, o solo aparece la «Dirección pública», el admin la desactivó.
3. Prueba de contenido: pega esa URL en una ventana privada del navegador. Se descarga un `.ics`; ábrelo con el Bloc de notas y mira si los `SUMMARY:` traen los títulos reales o solo «Ocupado». Si traen «Ocupado», el admin solo permite compartir libre u ocupado y la ruta A no sirve para la UTM.

**Qué cubre A** (el backend, `backend/lib/`):
- **Recurrentes:**
  - Admite `FREQ` DAILY, WEEKLY, MONTHLY y YEARLY, con `INTERVAL`, `COUNT`, `UNTIL`, `BYDAY` (también con ordinal: `2TU`, `-1FR`), `BYMONTHDAY` (también negativo), `BYMONTH`, `BYSETPOS` y `WKST`. Es todo lo que genera la interfaz de Google Calendar.
  - `EXDATE` y `RDATE` (pueden ser varios y con listas). `RECURRENCE-ID` sustituye la instancia que modifica: hora, título o lugar movidos.
  - Las reglas que no admite (`BYHOUR`, `BYWEEKNO`, HOURLY…) dejan **solo la primera instancia** y suman un aviso en la respuesta. Nunca dan un error.
  - La expansión se hace en la hora local de la TZID del evento. Así una reunión semanal «9:00 New York» sigue a las 9:00 de New York cuando allí cambia el horario de verano, aunque en Guayaquil pase a ser otra hora.
  - Tope de 5 000 iteraciones por regla.
- **Todo el día:** `DTSTART;VALUE=DATE`. El fin es exclusivo, como en Google y en la app; sin `DTEND` vale 1 día. Los de varios días ocupan cada día.
- **Zona horaria:**
  - Se admiten `…Z` (UTC), `TZID=<IANA>` y la hora flotante, que se toma como `America/Guayaquil`.
  - Si la TZID no es IANA (las de Outlook, como «SA Pacific Standard Time») y su `VTIMEZONE` trae un único desfase fijo, se usa ese desfase. Si no, se usa Guayaquil y se suma un aviso.
  - La salida va siempre en la hora de Guayaquil (UTC−5, sin horario de verano).
- **Cancelados:** `STATUS:CANCELLED` en el evento base quita toda la serie; en una excepción, quita solo esa instancia.
- **Además:**
  - Se desdoblan las líneas plegadas y se interpretan los escapes `\n \, \; \\`.
  - `DURATION` en lugar de `DTEND`.
  - Las descripciones HTML pasan a texto plano.
  - Las invitaciones que Joel rechazó: el .ics no dice de forma fiable cuál es «yo». Siguen apareciendo, salvo que Joel ponga una variable opcional `CORREO_<CAL>`; entonces se ocultan las que tengan `PARTSTAT=DECLINED` para ese correo.

### 2. Backend en Vercel

Es una carpeta autocontenida, `backend/`, que es la raíz del proyecto de Vercel:
- **JS sin dependencias npm:** no hay `npm install` ni cadena de suministro.
- **Runtime:** Node.js, la opción por defecto de Vercel.
- **Imports:** ninguno de fuera de la carpeta, porque Vercel solo sube esa raíz.

```text
backend/
  api/calendario.js     GET /api/calendario?desde=AAAA-MM-DD&hasta=AAAA-MM-DD   (con clave)
  api/salud.js          GET /api/salud → {"ok":true}  (sin clave y sin datos: solo para probar TLS desde Safari)
  lib/ical.js           análisis del .ics (líneas plegadas, parámetros, escapes)
  lib/recurrencia.js    expansión RRULE / EXDATE / RDATE / RECURRENCE-ID
  lib/zonas.js          hora local en TZID → instante, vía Intl
  lib/normalizar.js     evento → JSON compacto (recorte, texto plano, id corto)
  lib/manejador.js      autenticación, validación del rango, caché y respuesta (sustituye a manejador.js)
  google.js             stub B (sin cambios)
  package.json          {"type":"module","private":true}, sin dependencias
  vercel.json           solo el límite de la función (maxDuration 10 s); sin rewrites
```

**Endpoint:**
- `GET /api/calendario?desde=2026-10-01&hasta=2027-01-01`. `hasta` es exclusivo y la ventana va de 1 a 120 días; la app pide el mes visible ± 1 mes (§3).
- Respuestas de error, todas con `Cache-Control: no-store` y sin detalles internos:
  - 400 fechas;
  - 401 clave;
  - 405 método;
  - 500 configuración;
  - 502 los tres calendarios fallaron.

**JSON compacto (contrato v2):**

```json
{ "version": 2, "zona": "America/Guayaquil", "desde": "2026-10-01", "hasta": "2027-01-01",
  "generado": "2026-11-11T09:41:00-05:00", "fallidos": [], "avisos": 0,
  "eventos": [
    { "id": "9f3c1a7be2d04c55", "calendario": "utm", "titulo": "Derecho Procesal Civil",
      "inicio": "2026-11-11T09:30:00-05:00", "fin": "2026-11-11T11:00:00-05:00", "todoElDia": false,
      "lugar": "Aula 204", "descripcion": "Unidad 3: recursos" },
    { "id": "0b77e1c9a4f2d318", "calendario": "personal", "titulo": "Feriado",
      "inicio": "2026-11-12", "fin": "2026-11-13", "todoElDia": true }
  ] }
```

- **Campos:**
  - `id`: 16 hexadecimales, de SHA-256(calendario + UID + instancia). Es estable entre peticiones y no revela el UID de Google.
  - `calendario`: `utm`, `despacho` o `personal`.
  - `inicio` y `fin`: si tiene hora, RFC 3339 con −05:00; si es de todo el día, `AAAA-MM-DD` con fin exclusivo.
  - `lugar` y `descripcion`: se omiten si están vacíos.
  - `descripcion`: texto plano de una línea, **≤ 200 caracteres** con «…».
- **Lo que sale del contrato v1:** se quitan `participantes` (correos y nombres de terceros) y `colorId`, por privacidad y tamaño. El detalle 4i ya oculta las filas vacías.
- **Tope:** 1 500 eventos, unos 300 KB, por debajo de los 512 KiB que acepta el host.
- **`fallidos`:** si un calendario falla, por ejemplo `["utm"]`, los otros dos llegan igual con 200. La app marca «UTM sin actualizar» en el pie.

**Autenticación del iPad:**
- La cabecera es `Authorization: Bearer <CLAVE_IPAD>`. La pone **el host** desde el archivo de configuración; ya está implementado y no va en la URL.
- `CLAVE_IPAD` es una variable *Sensitive* de Vercel de al menos 32 caracteres. Se compara en tiempo constante.
- Si la clave viene en la query, se responde 401 aunque sea correcta, para que nadie se acostumbre a ponerla en la URL.

**Secretos fuera de la vista:**
- Las URLs iCal y la clave solo viven en `process.env`.
- Nunca aparecen en respuestas, en mensajes de error ni en logs: el backend no llama a `console.log` con cabeceras, URLs ni cuerpos; solo registra códigos («utm: 404»).
- Una prueba busca patrones de URL iCal privada (`/calendar/ical/…/private-…`) y de claves en todo el repo y en el `.pocket`.

**Caché del backend:**
- En la memoria de la instancia caliente: el .ics ya analizado de cada calendario, durante **5 minutos**.
- Si Google falla dentro de la primera hora, se sirve la última copia buena de ese calendario y se marca en `fallidos`.
- No uso la caché CDN de Vercel (`s-maxage`), porque la respuesta depende de la clave y no quiero que un CDN la sirva sin comprobarla.
- Una instancia fría vuelve a descargar. Son unas 4 descargas por calendario y hora con un solo iPad.

**Despliegue: solo *preview*, y lo haces tú.**
- Yo no tengo cuenta de Vercel en esta sesión y no instalo herramientas globales.
- Tú ejecutas `npx vercel deploy` (nunca `--prod`) dentro de `backend/`.
- Dos detalles de Vercel que afectan al iPad:
  - **Protección de despliegue:** los *preview* llevan por defecto «Vercel Authentication». El iPad no puede iniciar sesión y recibiría 401 o una redirección, que el host no sigue. Hay dos salidas:
    - **(recomendada)** generar el secreto «Protection Bypass for Automation» en el proyecto. El host lo envía como cabecera `x-vercel-protection-bypass`, leído del mismo archivo de configuración (§3, cambio de host b). La protección de Vercel sigue activa.
    - Desactivar la protección de los *preview* de este proyecto. Entonces la única barrera es `CLAVE_IPAD`.
  - **URL cambiante:** cada `vercel deploy` crea una URL nueva. Para no reescribir el archivo del iPad en cada despliegue, usa un alias estable: `npx vercel alias set <url-del-preview> <nombre>.vercel.app`. Un alias no es un despliegue a producción.

**TLS desde iOS 9.3.5 (medido el 2026-11-11 desde el PC de Windows, con `openssl s_client` a un subdominio cualquiera de `vercel.app`; NO medido desde el iPad).**

Corrige lo que decía la primera versión de este esquema: el certificado **no es de Let's Encrypt**.

| Eslabón | Certificado | Emisor | Vence |
|---|---|---|---|
| 0 | `CN=*.vercel.app` (RSA 2048, sha256WithRSA) | Google Trust Services **WR1** | 2027-01-29 |
| 1 | WR1 | **GTS Root R1** | 2029-02-20 |
| 2 | GTS Root R1 (firma cruzada) | **GlobalSign Root CA** (raíz de 1998, presente en iOS 9) | **2028-01-28** |

- **TLS 1.2:** el servidor acepta `ECDHE-RSA-AES128-GCM-SHA256` y `ECDHE-RSA-AES256-GCM-SHA384`, con las curvas P-256 y P-384. Son cifrados que Secure Transport de iOS 9 ofrece y que ATS exige (forward secrecy). Rechaza los CBC y ECDSA, que no hacen falta. La verificación de la cadena es correcta (`Verify return code: 0`).
- **Conclusión:** iOS 9 **debería aceptar** el certificado, porque la cadena termina en GlobalSign Root CA. No pude probarlo en el iPad (no tengo acceso a él). La prueba definitiva, de 30 segundos y sin desplegar nada, la hace Joel (G4).
- **G4:** en Safari del iPad, abre `https://prueba-tls-cal-x7q2.vercel.app`.
  - Si sale la página **«404: NOT_FOUND»** de Vercel, el TLS fue aceptado: ese subdominio no existe, pero el certificado se validó antes.
  - Si sale «No se puede verificar la identidad del servidor» o «no puede establecer una conexión segura», el iPad lo rechaza.
- **Riesgos que quedan:**
  - **Cambio de emisor:** Vercel renueva el certificado cada unos 90 días y podría cambiar de emisor, por ejemplo a Let's Encrypt, cuya raíz ISRG Root X1 no está en iOS 9.
  - **Caducidad:** la firma cruzada de GlobalSign vence el **2028-01-28**.

  En cualquiera de los dos casos el síntoma sería `status 0` y «Sin conexión, datos de HH:MM». El status del host lo deja ver con `http=error` y `http_ultimo_status=0`.
- **Alternativas si llega a fallar:**
  - instalar la raíz correspondiente en el iPad como perfil (lo decide Joel);
  - anclaje en el host para el único origen (encargo aparte).

### 3. App

**Configuración** (fuera del código versionado): el **mismo archivo que ya lee el host**, `/var/mobile/Library/Preferences/dev.local.calendario-ipad2.backend.json`.
- Permisos 600, sin enlaces simbólicos, entre 2 B y 4 KiB, y fuera del bundle, del repo y del `.pocket`.
- Un campo nuevo opcional:

```json
{ "url": "https://<nombre>.vercel.app/api/calendario", "token": "<CLAVE_IPAD>", "intervaloMin": 15, "bypass": "<secreto de protección de Vercel, opcional>" }
```

- El guest nunca ve ni la clave ni `bypass`; el host pone las cabeceras.
- `.gitignore` añade `backend.json`, `*.ics` (salvo las fixtures ficticias de `tests/fixtures/`), `.vercel/` y `.env*`, que ya estaba.

**Un color por calendario.** Reutilizo tres paletas de la Fase 4h, que ya pasan la prueba de contraste:
- **UTM**: verde azulado (la de «clases»);
- **Despacho**: azul (la de «trabajo»);
- **Personal**: la de «personal».

Para los ficticios del modo de prueba, cada categoría se traduce a un calendario (clases → UTM; trabajo y audiencias → despacho; personal → personal), así que se ven igual que los reales. El detalle muestra el nombre del calendario en lugar de la categoría.

**Leyenda pequeña:**
- En el pie, en lugar de «Calendario UTM — solo lectura», va «Solo lectura · **UTM** · **Despacho** · **Personal**», con cada nombre en su color.
- Son 3 textos de color: sin cuadraditos, porque `■` no está en los glifos horneados.
- En modo ficticio se mantiene «DATOS FICTICIOS…».

**Sin conexión: caché en disco.** Necesita el **cambio de host a**.
- El runtime upstream no monta el módulo `fs` en nativo; lo comprobé en `upstream/`. El guest no tiene dónde escribir.
- El host añade `globalThis.cacheCalendario = { leer(), escribir(texto) }`, con la misma forma que el `almacen` que `crearFuente` ya acepta.
- Escribe en `/var/mobile/Library/Caches/dev.local.calendario-ipad2.eventos.json`:
  - permisos 600, `O_NOFOLLOW` y tope de 1 MiB;
  - escritura atómica: temporal + `rename`;
  - solo tras una sincronización correcta, es decir, como mucho cada 15 minutos.
- Al abrir la app sin red se ven los últimos datos, con la marca discreta **«Sin conexión, datos de HH:MM»** en el pie: punto gris y `text-sm`.
- Con otros fallos y caché, el texto es «Clave rechazada, datos de HH:MM» o «Error del servidor, datos de HH:MM».

**Cuándo refresca:**

| Momento | Cómo |
|---|---|
| Al abrir | Primer fotograma; ya existe. |
| Al volver a primer plano | El temporizador se pausa en segundo plano. El guest detecta un salto de más de 5 s entre fotogramas y fuerza la petición, sin cambiar el host. Esto también limpia el fallo artificial que deja la cancelación al salir. |
| Al cambiar de mes | `hojearMes` (« », deslizar) y Hoy llaman a `fuente.refrescar()`. |
| Cada 15 min con la app activa | `intervaloMin`; ya existe. |

- Todos respetan la separación mínima de 10 s y no apilan peticiones: nunca hay más de una en vuelo.
- Un refresco forzado ignora la espera creciente de los fallos.

**Ventana pedida:** el mes mostrado ± 1 mes, es decir, desde el día 1 del mes anterior hasta el final del siguiente, unos 92 días.
- Se le suman los 3 días centrales y hoy si caben en 120 días. Si no caben, prima el mes mostrado.
- Se mantiene el segundo nivel de caché, `anterior`, para que el panel de hoy siga con datos aunque la vista esté lejos.

**Si el backend falla, la UI no se rompe.** Una respuesta 401, 500 o 502, un timeout, un JSON roto o una versión distinta conservan los datos que había y solo cambian el pie.
- **Cambio de comportamiento:** con configuración presente, sin caché y con fallo, ahora la app **no** muestra ficticios. Muestra el calendario vacío con «Sin conexión, sin datos todavía», para que nunca se confundan eventos falsos con reales.
- Los ficticios quedan **solo** para el modo sin configuración (`http=sin-config`), tal como pide el encargo.

**Status del host:**
- `http=` pasa de `present` a **`pendiente|ok|error`**:
  - `ok` si la última petición terminada dio 200;
  - `error` si no.
- Siguen `absent`, `sin-config` y `config-invalida`.
- Campo nuevo **`http_ultima_sync=HH:MM`**: la hora local del iPad del último 200, vacía si aún no hay.
- Campos nuevos `cache_disco=sin-archivo|ok|error` y `cache_disco_bytes`.
- Ni URL, ni clave, ni cuerpo.

**Cambios de host.c, justificados** (encargo: «no tocar host.c salvo necesidad justificada»):
- **a) Caché en disco.** Necesaria: sin `fs` en el runtime, el guest no puede persistir nada.
- **b) Cabecera `x-vercel-protection-bypass` opcional.** Necesaria solo si mantienes la protección de los *preview*. Si prefieres desactivarla en Vercel, este punto no se hace.
- **c) `http=ok|error` y `http_ultima_sync`.** Los pide el encargo literalmente en el status, y el guest no escribe el status.

No cambian ni la firma, ni el empaquetado, ni `Info.plist`/ATS, ni `toolchain.json`, ni `runtime.c`. Por el cambio del host hay que **recompilar en el Mac**.

**Nodos:** la leyenda sustituye 1 texto por 3, así que son +2. El peor caso de la 4l estaba en 418 de 420. Si al medir pasa de 420, lo compenso en el propio pie (aviso y leyenda en un solo renglón) en lugar de subir el tope.

### 4. Pruebas que añadiré

Todas las fixtures son `.ics` **ficticios** escritos a mano, con dominio `.invalid`. No hay red, ni Google, ni eventos reales.

- **`tests/ical recurrentes.test.ts`:**
  - semanal con `BYDAY=MO,WE` y `COUNT`;
  - `UNTIL`;
  - mensual «segundo martes» y «último viernes»;
  - anual;
  - `EXDATE`;
  - `RDATE`;
  - excepción movida (`RECURRENCE-ID`);
  - excepción cancelada;
  - serie entera cancelada;
  - regla no admitida, que da solo la primera instancia y un aviso;
  - tope de iteraciones.
- **`tests/ical zonas y todo el dia.test.ts`:**
  - Guayaquil, UTC `Z`, hora flotante, y New York cruzando el cambio de horario de marzo y noviembre;
  - TZID de Outlook con `VTIMEZONE` fijo;
  - todo el día de 1 día y de varios días;
  - sin `DTEND`;
  - `DURATION`;
  - líneas plegadas y escapes;
  - HTML a texto;
  - recorte a 200 caracteres;
  - id estable.
- **`tests/backend calendarios.test.ts`:**
  - autenticación: sin cabecera, clave incorrecta, clave en la query y clave correcta; config < 32 → 500;
  - las respuestas y los logs no contienen ni la URL iCal ni la clave;
  - rango inválido → 400;
  - caché de 5 min: la segunda llamada no descarga, y pasado el TTL sí;
  - un calendario caído → `fallidos`, y copia de menos de 1 h;
  - los tres caídos → 502;
  - el JSON v2 cabe en 512 KiB con 1 500 eventos.
- **`tests/calendarios reales.test.ts`** (app y bundle e2e con el `http` simulado):
  - colores y leyenda por calendario;
  - ficticios solo sin configuración;
  - caché en disco: arranque sin red con datos y «Sin conexión, datos de HH:MM»;
  - caché dañada → se ignora;
  - fallo del backend (0, 401, 500, 502, timeout, JSON roto) con la UI intacta;
  - refresco al volver de segundo plano, al cambiar de mes y cada 15 min, sin ráfagas;
  - ventana del mes ± 1;
  - presupuesto de nodos.
- **Estructura de `host.c`:** caché atómica con 600 y tope; `bypass` solo como cabecera y nunca en el status; formato del status.
- **Se adaptan:** `fuente.test.ts`, `red-host.test.ts` y `cierre-n4g.test.ts`.
- Al final, la suite completa con `tools/validar.sh`, y su salida en `Comparacion\Pruebas calendarios reales Fase5.txt`.

**Git:**
- Trabajo en una rama local nueva, `fase5-calendarios`, creada desde `n4l`, con un commit por avance: esquema, backend, app, host, pruebas y cierre.
- Solo entran rutas de `Claude Code/`. Sin push y sin remotos.

### 5. Pasos manuales de Joel (yo no hago ninguno)

**En Google**, con cada una de las 3 cuentas:
- **G1.** Con la cuenta UTM, la comprobación de §1. Si falla, me avisas y pasamos al plan de reserva.
- **G2.** Con cada cuenta (UTM, despacho y personal), en Configuración → tu calendario → Integrar el calendario, copia la **«Dirección secreta en formato iCal»**. No la pegues en el chat, en archivos del repo ni en `Resultado.md`.
- **G3.** Si alguna vez se filtra, pulsa «Restablecer» en esa misma pantalla y actualiza la variable en Vercel.

**En Vercel**, con tu cuenta:
- **V1.** Crear el proyecto con la raíz `backend/`: `npx vercel link` dentro de la carpeta.
- **V2.** Variables de entorno, tipo *Sensitive*, solo en el entorno **Preview**:
  - `ICAL_UTM`, `ICAL_DESPACHO` y `ICAL_PERSONAL`;
  - `CLAVE_IPAD`, que puedes generar en el Mac con `openssl rand -base64 33`.
- **V3.** Deployment Protection: generar «Protection Bypass for Automation», la opción recomendada, o desactivar la protección de los *preview*.
- **V4.** `npx vercel deploy` (**sin** `--prod`) y `npx vercel alias set <url> <nombre>.vercel.app`.
- **G4.** La comprobación de TLS de §2, primero con `openssl` en el Mac y después con Safari en el iPad, y decidir la alternativa si falla.

**En el Mac y en el iPad:**
- **M1.** Recompilar el host y el `.pocket`, verificar e instalar.
- **M2.** Escribir el archivo de configuración con `url`, `token` = `CLAVE_IPAD` y `bypass`, copiarlo por SSH y aplicarle `chmod 600` (como en el contrato §5.1).
- **M3.** Comprobar en `pocketjs.status` que aparecen `http=ok`, `http_ultima_sync=HH:MM` y `cache_disco=ok`.
- **M4.** Modo avión y reabrir: deben verse los datos con «Sin conexión, datos de HH:MM».

### 6. Lo que necesito que decidas

1. **Ruta A** para los tres calendarios, con B solo como reserva de la UTM en un encargo aparte. ¿Aprobado?
2. **Cambios de host a y c**, más **b** solo si mantienes la protección de Vercel. ¿Mantienes la protección con bypass (recomendado) o la desactivas?
3. Con configuración, sin caché y con fallo, ¿calendario **vacío** en lugar de ficticios? Es mi recomendación.
4. Quitar `participantes` de los datos reales (privacidad y tamaño). ¿De acuerdo?

**Respuesta de Joel (2026-11-11):** «Apruebo la ruta A y los cambios en host.c. Antes de todo, haz una prueba mínima de conexión HTTPS desde el iPad a *.vercel.app…».
- Aprobados la ruta A y los cambios de host a, b y c; b mantiene la protección de Vercel.
- Los puntos 3 y 4 no tuvieron respuesta expresa: apliqué mi recomendación (calendario vacío en lugar de ficticios, sin participantes). Se puede revertir.
- La prueba HTTPS **desde el iPad** no la pude hacer, porque no tengo acceso al iPad. Medí la cadena y los cifrados desde este PC (§2, TLS) y dejé la prueba de 30 segundos con Safari (G4).

### Qué se aplicó (Fase 5 calendarios reales)

**Backend** (`backend/`, raíz del proyecto de Vercel, JS sin dependencias):
- `api/calendario.js` y `api/salud.js`;
- `lib/ical.js`, `lib/recurrencia.js`, `lib/zonas.js`, `lib/normalizar.js` y `lib/manejador.js`;
- `package.json`, `vercel.json` y `.vercelignore`.

Se borró el stub v1, `backend/manejador.js`; `google.js` queda como reserva B. Respecto al esquema, hay un añadido: un **presupuesto de 480 KiB** por respuesta. Una prueba mostró que 1 500 eventos con títulos, lugares y notas largas ocupaban unos 720 KB y el host habría cortado la respuesta (`status 0`). Ahora, si la respuesta no cabe, se quitan primero las notas, después los lugares y, por último, los eventos del final, y todo lo quitado cuenta en `avisos`.

**App:**
- `src/data/contrato.js`: contrato v2 y ventana del mes ± 1.
- `src/data/fuente.js`:
  - caché en disco y refrescos (al abrir, al volver de segundo plano, al cambiar de mes y cada 15 min);
  - sin ficticios cuando hay configuración;
  - nuevos textos del pie.
- `src/core/eventos.js`: `CALENDARIOS` y `calendarioDe`.
- `src/core/es.js`: textos nuevos.
- `src/ui/tema.ts`: `CALENDARIOS_TEMA` y `ORDEN_CALENDARIOS`.
- `src/ui/escritorio.js` y `.d.ts`: el color y el nombre del detalle son los del calendario.
- `app/calendario/app.tsx`: `detectarAlmacen()`, la ventana, el refresco al cambiar de mes y la leyenda UTM · Despacho · Personal.

**Host:**
- `nativo/ipad2-ios9/host.c`, cambios a, b y c, más su `host.c.patch` regenerado:
  - solo POSIX, sin clases ObjC nuevas;
  - el `record` del status pasa de 1536 a 2048 bytes;
  - SHA-256 de `host.c`: `0c5cf5704def385a…`.
- No cambian `Info.plist`, la firma, el empaquetado, `toolchain.json` ni `runtime.c`.
- **No está compilado:** aquí no hay clang.

**Otros:**
- `Claude Code/.gitignore`: `backend.json`, `*.ics`, `.vercel/` y `*.eventos.json`.
- `docs/CONTRATO_BACKEND_CALENDARIO.md`, reescrito para la v2.
- `docs/NATIVO_IPAD2_IOS9.md` §19.
- `nativo/TRANSFERENCIA.json`: coincide.

**Pruebas** (todas sin red, con `.ics` y valores ficticios):
- **Nuevas:**
  - `tests/ical recurrentes.test.ts` (11);
  - `tests/ical zonas y todo el dia.test.ts` (13);
  - `tests/backend calendarios.test.ts` (12): clave, caché, caídas, tamaño y secretos;
  - `tests/calendarios reales.test.ts` (12): bundle con caché en disco sin conexión, fallos del backend, leyenda y comprobaciones estáticas de host.c.
- **Reescrita:** `tests/fuente.test.ts`, para la v2 (18).
- **Adaptadas:** `red-host`, `desplazamiento`, `escritorio`, `dia actual y mes`, `cierre-n4g` y `nativo-ipad2-ios9`.
- **Arnés:** la caché en disco simulada (`cacheDisco` / `cacheEscrito`).
- **Fixtures:** las v1 pasan a v2: `respuesta-backend-v2.json` y `respuesta-muchos-v2.json`. Al evento largo le puse un lugar largo, para que la prueba del 4k siga desplazando el detalle sin participantes.

**Ejecutado en Windows:** `tools/validar.sh` → **TODO OK**, con 397 pass y 0 fail. La salida completa está en `Comparacion\Pruebas calendarios reales Fase5.txt`.
- Barrido: 0 discrepancias.
- Plist: 21 claves, 0 discrepancias.
- `toolchain.json` y `TRANSFERENCIA.json` coinciden.
- Alcance de `#ifdef`: 0 usos fuera de alcance.
- `.pocket` del iPad: `3972b47eedf5239c92be82447a676fae91951b698d44c282ed86a6b610c1decf`.

**Sin verificar:**
- la compilación de host.c en el Mac;
- el TLS desde el iPad;
- Google, Vercel y datos reales.

Los pasos manuales de Joel están en §5 y, con más detalle, en `docs/CONTRATO_BACKEND_CALENDARIO.md` §7.

### Ajuste tras las decisiones de Joel (2026-11-11)

Joel decidió: «La UTM usará su dirección iCal pública, que solo trae eventos "Ocupado" o "Busy": muéstralos como Ocupado. TLS en el iPad confirmado en Safari.»

- **UTM libre/ocupado** (`backend/lib/normalizar.js`):
  - Todo evento titulado «Busy» u «Ocupado», en cualquier calendario, sale como **«Ocupado»**, sin lugar ni notas aunque el feed los trajera.
  - En la UTM también sale así un evento **sin título**. En despacho y personal sigue siendo «(Sin título)».
  - Vale igual para los eventos de todo el día y para los recurrentes.
  - El color sigue siendo el de UTM. No hay cambio de contrato ni en la app ni en el host.
- **G1 resuelto:** la UTM usa la dirección **pública**. Solo funciona con el calendario «disponible públicamente — ver solo libre/ocupado». También va solo en Vercel, en `ICAL_UTM`.
- **G4 hecho:** TLS a `*.vercel.app` confirmado en Safari del iPad.
- **Pruebas:** +4: 3 en `tests/ical zonas y todo el dia.test.ts` y 1 en `tests/backend calendarios.test.ts`.
- **Validación:** `tools/validar.sh` → **TODO OK**, con 401 pass y 0 fail. La salida reemplaza a la anterior en `Comparacion\Pruebas calendarios reales Fase5.txt`.
- **Sin cambios:** el `.pocket` y `host.c`, porque el cambio es solo del backend.

## Día actual, mes deslizable y giro 180° Fase 4l, 2026-11-11 («Encargo dia actual y mes Fase4l.txt»): esquema APROBADO e implementado

Estado: Joel aprobó el esquema (2026-11-11): opción A para el giro, sin quitar los botones « ». Implementado; ver «Qué se aplicó (Fase 4l)» al final de esta sección.

### 1. Panel de hoy (sustituye a los 3 días siguientes)

Panel izquierdo: 328 × 656, con p-4 queda 296 × 624. El mes (292), la zona (15) y los huecos no cambian. El panel de hoy ocupa los mismos **298 px** que dejan los días siguientes:

| Parte | Alto | Contenido |
|---|---|---|
| Título | 22 | «Hoy, miércoles 11 de noviembre» (text-lg, negrita, terracota) |
| hueco | 4 | |
| Lista desplazable | **250** | filas de 33 px (hora + título en 1 línea, como las de 4k), paso 37: se ven 6 filas y media |
| hueco | 4 | |
| Pista | 18 | «Desliza: N más abajo» (text-sm), solo si N > 0 |

- **Qué día es «hoy»:** la fecha del dispositivo (`claveCivilDe(ms())`), sin importar a qué día haya navegado Joel con Anterior / Siguiente.
- **Desplazamiento:** el mismo componente `Desplazable` de la 4k (viewport `overflow-hidden` + lienzo con `translateY`, `createScroller` + `createGesture` `axis: "y"`, fling y rebote, pulgar de 4 px). El offset vuelve a 0 al cambiar de día (medianoche).
- **Sin eventos:** «Sin eventos hoy».
- **Toque:** abre el mismo detalle que en las columnas (`abrirEvento`).
- **Caso borde:** si Joel navega tan lejos que la ventana de consulta ya no incluye hoy (tope de 120 días), no se muestra un falso «Sin eventos hoy», sino «Toca Hoy para ver los eventos de hoy».
- **Se elimina:** `diasSiguientes`, `DiaSiguienteLista` y sus clases (`siguientes`, `diaSiguiente*`, `siguienteLista`). La prueba 4k «Jueves 05» se rehace sobre el panel de hoy.
- **Nodos:** se pasa de 3 listas (3 títulos y hasta 6 filas montadas) a 1 lista con hasta unas 8 filas montadas (250 + overscan 37). Queda parecido: base ≈ 400, tope 420.

### 2. Deslizar el mes en horizontal

- **Zona:** todo el bloque del mes (cabecera « Mes » y la cuadrícula, 296 × 292), con un `createGesture` de `axis: "x"` (el eje bloqueado rechaza el movimiento vertical).
- **Regla:** al soltar, si |dx| > **40 px** y |dx| > |dy|:
  - izquierda → mes siguiente;
  - derecha → mes anterior.

  Un arrastre cambia como máximo un mes.
- **Toque:** sin `onTap` (igual que en la 4k). Al pasar de 6 px el gesto reclama el contacto y el toque del día se cancela. Un toque sin arrastre sigue eligiendo el día como hoy.
- **Qué cambia:** usa el mismo `hojearMes(±1)` que los botones « »:
  - cambia solo el mes mostrado, con el nombre de mes y año actualizado;
  - no mueve los 3 días centrales;
  - respeta el límite `LIMITE_MESES`;
  - el cambio es directo, sin animación.
- **Botones:** se mantienen « » y Hoy. Hoy ya pone `dias = 0` y `desfase = 0`, así que vuelve al mes y al día actuales.
- **Dic → ene:** `moverMes` ya cruza de año. Se prueba nov → dic → ene 2027 → dic → nov.

### 3. Giro de 180° en horizontal

**Cómo está hoy** (revisado en el árbol):
- El `Info.plist` (generado por `perfiles/ipad2-ios9-dev/contrato.ts` y comprobado por `tools/verificar_plist.py`) declara solo `UIInterfaceOrientationPortrait`.
- En `host.c`, el controlador raíz devuelve la máscara Portrait y `shouldAutorotate = NO`. La vista GL se gira +90° a mano dentro de la ventana vertical de 768 × 1024, con el botón de inicio a la derecha (`UIDeviceOrientationLandscapeLeft`).
- **Resultado: la app NO gira hoy.** Si volteas el iPad (botón a la izquierda), todo queda cabeza abajo.

**Propuesta (A, recomendada): el host gira la vista él mismo.**
- El plist y el controlador quedan como están (vertical, sin autorrotación). Así UIKit no redimensiona nada y el framebuffer GL no se recrea.
- En `launch_application`, una llamada a `[[UIDevice currentDevice] beginGeneratingDeviceOrientationNotifications]`.
- En `pocket_tick`, cada 15 fotogramas se lee `[[UIDevice currentDevice] orientation]`:
  - **3 = LandscapeLeft** (botón a la derecha): transform +90°, el actual `{0, 1, −1, 0}`;
  - **4 = LandscapeRight** (botón a la izquierda): transform −90°, `{0, −1, 1, 0}`;
  - vertical, boca arriba, boca abajo o desconocida: se mantiene la última horizontal. **Nunca vertical.**
  - El cambio se aplica solo cuando no hay ningún dedo en pantalla, para no partir un arrastre.
- **Toques:** `visit_touches` usa `locationInView:` de la propia vista girada, y UIKit invierte su transform. Los toques llegan en coordenadas lógicas 1024 × 768 en ambas orientaciones; `logical_touch_point` y el invitado no cambian.
- **Invitado:** no se entera del giro; el `.pocket` no cambia por este punto.

**Por qué hay que tocar host.c:**
- El giro lo bloquean el propio host (máscara Portrait + `shouldAutorotate = NO`) y su transform fijo. El plist solo no basta.
- Declarar Landscape en el plist mientras el controlador devuelve Portrait hace que iOS lance `UIApplicationInvalidInterfaceOrientation` al arrancar.
- El cambio son unas 40 líneas en C puro con `objc_msgSend`, sin metadatos Objective-C (la regla del archivo). Se regenera `host.c.patch`.

**Alternativa B, descartada:** autorrotación de UIKit (plist con LandscapeLeft y LandscapeRight, controlador con máscara horizontal y `shouldAutorotate = YES`, sin transform manual). Exigiría:
- una imagen de arranque horizontal;
- cambiar `contrato.ts` y `verificar_plist.py`;
- que la `CAEAGLLayer` rehaga el renderbuffer en cada giro, con la semántica de bounds de la ventana de iOS 9.

Más piezas y más riesgo en el iPad 2.

**Consecuencias:**
- Hay que **recompilar el ejecutable en el Mac** (cambia el host, no solo el `.pocket`).
- No toco la firma, el empaquetado ni la red.
- En Windows solo puedo probar el texto de `host.c`: dos transforms, solo las orientaciones 3 y 4, máscara y plist sin cambios, `locationInView:` sobre la vista girada.
- **Lo que solo se verifica en el iPad:** que voltearlo gire la imagen, que los toques acierten en las dos posiciones y que la imagen de arranque no moleste.

### Pruebas que añadiré

- **Mes por arrastre:**
  - izquierda → mes siguiente, derecha → anterior;
  - 30 px o un arrastre vertical no cambian el mes;
  - un toque sigue eligiendo el día;
  - cruces nov → dic → ene 2027 y vuelta;
  - Hoy restablece el mes y el día actuales.
- **Panel de hoy:**
  - 0 eventos → «Sin eventos hoy»;
  - pocos eventos, sin pista;
  - 14 eventos: pista, arrastre que revela el último y su toque abre el detalle;
  - navegar con Siguiente no cambia el panel.
- **Host:** las comprobaciones estáticas del punto 3.
- **Ejecución:** `tools/validar.sh` completo, con la salida en `Comparacion\Pruebas dia actual y mes Fase4l.txt`.

### Qué se aplicó (Fase 4l)

Todo según el esquema, con dos ajustes y una corrección que se explican abajo. `tools/validar.sh` da **TODO OK**: 350 pass, 0 fail. La salida completa está en `Comparacion/Pruebas dia actual y mes Fase4l.txt`.

**1. Panel del día actual:**
- `escritorio.js`:
  - `panelHoy(eventos, hoy, cubierto)` y `tituloHoy`;
  - `modeloEscritorio(…, eventosHoy, hoyCubierto)` expone `hoyPanel`;
  - se eliminan `diasSiguientes` y `tituloDiaCorto`.
- `app.tsx`: el componente `PanelDelDia` (el `Desplazable` de la 4k) sustituye a `DiaSiguienteLista`.
- **Ajuste 1, de dónde salen los eventos de hoy:** la app pide hoy aparte (`listaHoy`) **desde ayer, 2 días**. Así sale también lo que empezó anoche y sigue hoy (p. ej. «… Película de trasnoche»).
- **Detalle:** busca el evento en la lista de la vista y, si no está, en la de hoy. Así una fila del panel abre aunque la vista esté en otro mes.
- **Ajuste 2, presupuesto de nodos:** el título y la pista son un solo nodo de texto cada uno, y el margen de montaje del panel es de 4 px en lugar de una fila entera. Con la primera versión, el peor caso medía 426 nodos, por encima del tope de 420.
- **Nodos medidos con el arnés:**

  | Caso | Vista base | Con detalle |
  |---|---|---|
  | Datos ficticios | 379 | 424 |
  | Día de 14 eventos en el panel y en la columna | **418** | 496 (con el detalle de notas largas) |

**2. Mes deslizable:**
- `deslizarMes(dx, dy)` es puro. `createGesture` usa `axis: "x"` sobre el bloque del mes, sin `onTap`.
- Los botones « » siguen. Hoy ya restablecía el mes y el día.

**Corrección de la 4k, encontrada al probar:**
- `scrollerDeLista` devolvía la lista arriba con CADA recálculo de la vista, aunque el día no cambiara: al pasar el minuto, al llegar una sincronización o al navegar.
- La clave ahora pasa por `createMemo` y solo un cambio real de día vuelve arriba.
- Lo cubre la prueba «muchos»: el panel conserva su posición tras Siguiente / Anterior.

**3. Giro de 180° (opción A):**
- **`host.c`:**
  - `apply_landscape_turn` y `follow_landscape_orientation`;
  - activación en `launch_application` y consulta en `pocket_tick`;
  - status con `orientation` y `orientation_turns`;
  - `host.c.patch` regenerado (+976/−28; `runtime.c.patch` idéntico).
- **`manifiesto.ts`:** `UIDevice` entra en el inventario de clases.
- **Sin cambios:** `Info.plist` y `contrato.ts` siguen solo Portrait, `verificar_plist` no cambia, y tampoco la firma, el empaquetado, `toolchain.json` ni la red.

**Pruebas:**
- **Nuevas:** `tests/dia actual y mes.test.ts` (14):
  - mes por arrastre: izquierda/derecha, bajo el umbral, vertical, diagonal dominada por y, un toque tras deslizar, Hoy, límites dic–ene con hoy = 30 dic;
  - panel de hoy con 0, pocos y muchos eventos;
  - 5 comprobaciones estáticas del host.
- **Adaptadas:** escritorio, desplazamiento, navegación, fuente y cierre N4g. Lo de los días siguientes pasa al panel de hoy.
- **Arnés:** `«↔etiqueta:dx[:dy]»` y `«~^etiqueta:dy»`.

**Hashes:**
- `.pocket` del iPad: `b20b14612a5df5b3eb244040c63b2111f4c3f6b9c046f301ed34e05ab310d754` (antes `b48c9a63…`).
- `host.c`: `eed2aeef…`.
- `nativo/TRANSFERENCIA.json`: regenerado y coincide.

**Pendiente de Joel en el Mac / iPad** (no compilé, no firmé ni instalé):
1. Recompilar el ejecutable (cambia `host.c`) y el `.pocket`.
2. Instalar tras verificar.
3. En el iPad, comprobar:
   - que al voltearlo (botón de inicio a la izquierda) la imagen gira 180° y `pocketjs.status` dice `orientation=4`;
   - que los toques aciertan en las dos posiciones;
   - que en vertical o plano no cambia nada;
   - la sensación del deslizamiento del mes y del panel.

## Scroll vertical Fase 4k, 2026-11-10 («Encargo scroll columnas Fase4k.txt»): esquema ANTES de implementar

**Contrato usado** (upstream fddc5f38, leído en el árbol):
- `framework/src/virtual-list.ts`: viewport `overflow-hidden` SIN transformar y, dentro, un lienzo absoluto con `translateY: -offset()` (solo pintura, sin relayout). Solo se montan las filas que cortan el viewport ± overscan.
- `@pocketjs/framework/kinetics` `createScroller`: arrastre, fling con el decaimiento iOS 0,998/ms y banda elástica en los extremos. `step()` se llama desde `onFrame`.
- `@pocketjs/framework/gesture` `createGesture` con `region: { node: viewport }` y `axis: "y"`.
  - Mi gesto NO define `onTap`. El toque en una tarjeta lo sigue resolviendo el reconocedor por defecto (`touch-activation.ts`: el de menor prioridad y el único con `onTap`) → `pressNode` → el mismo `onPress` que hoy.
  - Un arrastre que pasa de 6 px reclama el contacto y cancela el aspecto pulsado.

**No uso `VirtualList` tal cual** porque exige filas de alto uniforme y las tarjetas de columna miden 54 o 74 px. Escribo un componente pequeño, `Desplazable`, con el MISMO contrato de dos nodos y ventana de montaje, pero con alturas por ítem que calcula el modelo (`top`, `alto`). La matemática de ventana, pista y pulgar va en `src/ui/desplazamiento.js` (puro, con pruebas).

**Alturas** (líneas reales del atlas: text-xs 15, text-sm 18, text-base 20, text-lg 22, text-2xl 29):

| Lista | Viewport | Ítem | Paso | Overscan | Se ven sin desplazar |
|---|---|---|---|---|---|
| Columna central (232, px-2 → 216) | 216 × **560** = 656 − cabecera 60 − 8 − 8 − pista 20 | tarjeta 16 + 18 + 20·n (n = 1–2 líneas) = 54 / 74 | +8 | 60 px | 6–9 tarjetas |
| Día siguiente (296) | 296 × **70** = 94 − título 20 − 4 | fila 33 | 37 | 37 px (una fila) | 2 filas |
| Cuerpo del detalle (552) | 552 × **min(contenido, 520)** | renglón de 18–29 px | según el tipo | 60 px | ~20 renglones |

- **Columna:** la cabecera de 60 queda fija. El viewport mide 560 y debajo hay una tira de 20 px para la pista.
- **Día siguiente:** el título de 20 px queda fijo; el hueco total de 94 no cambia. El mes fijo no se toca.
- **Detalle:**
  - Alto máximo 48 (p-6) + cabecera fija 44 (muestra, categoría y ×) + 12 + cuerpo 520 = **624**.
  - Centrado en 768, ocupa de 72 a 696. «Toca fuera para cerrar» (velo, pb-6) queda en 724–744, siempre visible.
  - El × y el velo no se desplazan nunca.
- **Huecos para el pulgar:** el lienzo deja 8 px a la derecha en columnas y detalle, y 6 px en los días siguientes. Por eso la columna pasa a 20 car./línea y el día siguiente a 27; el detalle pasa a 48 car. (valores) y 41 (título).

**Qué se deja de recortar:**
- Las columnas y los días siguientes exponen TODOS los eventos (sin `slice` ni `maxItems*`).
- En el detalle, el título, las notas, los participantes y el lugar se envuelven completos, sin «…».
- Las tarjetas de columna siguen con un máximo de 2 líneas de título (el título completo está en el detalle). No se esconde ninguna fila.

**Cómo se indica que hay más** (sin opacity, animación ni sombras):
1. **Pulgar:** rectángulo de 4 px (3 px en los días siguientes), `#9A3412`, absoluto en el viewport, con alto = max(16, h²/contenido) y `translateY` proporcional al offset. Solo existe si el contenido supera el viewport.
2. **Texto:**
   - Columnas: «Desliza: N más abajo» en la tira de 20 px.
   - Días siguientes: «N más abajo» donde antes iba «+N más».
   - N = ítems cuyo pie queda por debajo del viewport, recalculado al desplazar. Con N = 0 no aparece.

**Nodos:** por lista, viewport + lienzo = 2 (6 listas → +12), más el pulgar y la pista solo cuando hace falta. Las tarjetas no llevan envoltorio: la propia tarjeta es el nodo absoluto (`style` con `posType/insetT/height`).
- Con los ficticios (≤ 5 eventos/día, todo cabe): vista base ≈ 377–388 + 12 ≈ **390–400** (tope 420).
- Un día de 9 eventos monta como mucho 8–9 tarjetas: ventana 560 + 2 × 60.
- Detalle con notas de 1000 caracteres: ~22 renglones montados en lugar de ~45.

**Persistencia del offset:** columnas y días siguientes usan `<Index>` (clave por posición). Así la actualización del minuto o de la sincronización no recrea la lista ni corta un arrastre. Al cambiar el día que muestra la lista, el offset vuelve a 0; si el contenido encoge, se acota al nuevo máximo.

**Presupuesto:** cierra en alto (656 y 94 sin cambios; detalle ≤ 624 < 768) y en nodos (≤ 420 en la vista base). Implemento en este mismo entregable.

### Qué se aplicó (Fase 4k)

El esquema cerraba en alto y en nodos, así que implementé en el mismo entregable. Solo cambió el invitado: no toqué host.c, firma.ts, empaquetar.ts, toolchain.json, fuente.js ni la red del host, y no instalé nada.

- **Archivos nuevos:**
  - `app/calendario/desplazable.tsx`: contrato de dos nodos + `createScroller` + `createGesture`, con ventana de montaje y pulgar.
  - `src/ui/desplazamiento.js` / `.d.ts`: `apilar`, `ventanaVisible`, `masAbajo` y `pulgar`, puros.
- **`src/ui/escritorio.js` / `.d.ts`:**
  - Sin `slice` ni `maxItems*`. Columnas y días siguientes llevan todos sus ítems con `top`/`alto`, más `total` y `contenido`.
  - El detalle no recorta y expone `renglones`, `contenido` y `altoCuerpo`.
  - Constantes nuevas: `LINEA` y `altoTarjeta`. `CAR` se ajusta por el hueco del pulgar.
- **`src/ui/tema.ts`:**
  - Clases nuevas: `columnaLista` (h-[560], overflow-hidden), `columnaPista`, `siguienteLista` (h-[70]), `detalleLista` y `pulgar`.
  - Las tarjetas de columna y las filas pierden `w-full`, porque las posiciona el estilo absoluto.
  - Fuera `columnaMas`.
- **`app/calendario/app.tsx`:**
  - Componentes `Columna` y `DiaSiguienteLista` dentro de `<Index>`.
  - El cuerpo del detalle es desplazable; la cabecera con × y el velo quedan fijos.
  - El scroller del detalle se crea una vez por apertura.
- **Pruebas:**
  - `tests/desplazamiento.test.ts` (14 pruebas) y la fixture `tests/fixtures/respuesta-muchos-v1.json`, ficticia.
  - El arnés gana el arrastre `«~etiqueta:dy»`.
  - Se adaptaron 5 expectativas de escritorio y fuente, que esperaban recorte.
- **Docs:** NATIVO §17 y recuento. TRANSFERENCIA regenerado.

**Validación:** `PYTHONPATH=.herramientas/py bash tools/validar.sh` da **TODO OK**.
- 335 pass, 0 fail en 15 archivos.
- Barrido civil y plist sin discrepancias.
- toolchain y TRANSFERENCIA coinciden; alcance 0.

**Paquetes:** `dist/ipad2-ios9-dev/calendario.pocket` → `b48c9a633f4747690d047459e3869d80fa2c6b83f8586456c74dddf57a194717` (antes `ac29c298…`); `dist/web-app` → `72232565…`.

**Nodos** (arnés):
- Ficticios: base 399 y detalle 444.
- Días de 14 y 5 eventos: base 408 y detalle 439.
- Tope de la vista base: 420.

**Hallazgo de las pruebas:** el primer arrastre simulado «rebotaba» al soltar. La causa era del arnés, no de la app: el dedo terminaba en y = −100 y la coordenada se envolvía en el empaquetado sin signo. Ahora el arnés mantiene el dedo dentro de 0–767.

**Pendiente en el iPad** (Joel, tras compilar en el Mac sin cambios de host e instalar con «verifica»):
1. Que el arrastre y la inercia se sientan bien.
2. Que el recorte de `overflow-hidden` sea limpio en las columnas con borde.
3. Fps con un día lleno y con el detalle largo.
4. Que el pulgar se vea a distancia.

## Nuevo diseño Fase 4j, 2026-11-09 («Encargo nuevo diseño Fase4j.txt»): esquema ANTES de implementar

Medidas a densidad 1. Altos de línea de Inter estimados (ascender + descender ≈ 1,21 em, `bake-font.ts`): text-5xl 54 → 65 px, text-4xl 36 → 44, text-xl 20 → 24, text-base 16 → 19, text-sm 14 → 17, text-xs 12 → 15. No existe text-3xl en el subset.

> **Corrección tras compilar:** las celdas reales del atlas que imprime `pocket compile` son text-5xl bold 66, text-4xl bold 44, text-xl bold 24, text-base 20, text-sm 18 y text-xs 15. Con ellas el presupuesto sigue cerrando:
> - cabecera: 44 + 20 = 64 ≤ 80, y la hora 66 ≤ 80;
> - celda del mes: número 20 dentro del círculo de 28;
> - filas: 18 dentro de 33;
> - título del día: 18 dentro de 20;
> - panel: 621 ≤ 624.
>
> `tests/escritorio.test.ts` lo comprueba con estas cifras.

```text
┌──────────────────────────────────────── 1024 ─────────────────────────────────────────┐
│ CABECERA h=80 (antes 64) · degradado terracota · px-4 → 992 útiles · gap-4            │
│ ┌ bloque mes  flex-1 = 992−304−160−32 = 496 ┐ ┌ píldoras 304 ┐ ┌ reloj w=160 ┐        │
│ │ «Noviembre 2026»   text-4xl  (44)         │ │ 3×96 + 2×8    │ │  10:15      │        │
│ │ «9–11 de noviembre» text-base bold ·      │ │ h=44 (antes 40)│ │  text-5xl   │        │
│ │ «Semana 46 · Estos 3 días» text-sm (19)   │ │ ‹Ant  Hoy Sig›│ │  (65)       │        │
│ └ alto 44+19 = 63 ≤ 80 ───────────────────────┘ └───────────────┘ └─────────────┘        │
├──────────── 328 ────────────┬──────────────────────── 696 ─────────────────────────────┤
│ PANEL h=656 · p-4 → 296×624 │ VISTA DE 3 DÍAS (sin cambios): 3 columnas × 232, h=656   │
│ ┌ MES FIJO ───── 292 ─────┐ │                                                          │
│ │ «  Noviembre 2026  » 44 │ │   D            D+1           D+2                         │
│ │ L M X J V S D        20 │ │                                                          │
│ │ 6 filas × 38 (celdas    │ │                                                          │
│ │   42×38) = 228          │ │                                                          │
│ └─────────────────────────┘ │                                                          │
│ gap 8                       │                                                          │
│ ┌ 3 DÍAS SIGUIENTES ─ 298 ┐ │                                                          │
│ │ D+3 h=94: título 20 +   │ │                                                          │
│ │   2 filas 33 (+gap 4×2) │ │                                                          │
│ │ gap 8                   │ │                                                          │
│ │ D+4 h=94                │ │                                                          │
│ │ gap 8                   │ │                                                          │
│ │ D+5 h=94                │ │                                                          │
│ └─────────────────────────┘ │                                                          │
│ gap 8 · zona text-xs 15     │                                                          │
├─────────────────────────────┴──────────────────────────────────────────────────────────┤
│ PIE h=32 (sin cambios)                                                                  │
└─────────────────────────────────────────────────────────────────────────────────────────┘
```

**Sumas:**
- Ancho: 328 + 3 × 232 = 1024. Alto: 80 + 656 + 32 = 768 (cuerpo antes 672).
- Panel izquierdo, alto útil 656 − 2 × 16 = 624: mes 292 (cabecera 44 + iniciales 20 + 6 × 38) + 8 + días siguientes 298 (3 × 94 + 2 × 8) + 8 + zona 15 = **621 ≤ 624** (3 px de holgura).
- Panel izquierdo, ancho útil 328 − 32 = 296: 7 celdas × 42 = 294.
- Celda del mes 42 × 38: círculo 28 + gap 4 + punto 6 = 38.
- Día siguiente 94: título 20 + 4 + fila 33 + 4 + fila 33.
- Fila de evento (296): px-2 16 + barra 4 + gap 8 + hora w=44 + gap 8 → título 216 px a text-sm = 28 caracteres, una línea. Las de todo el día, sin hora: 268 px = 34 caracteres.
- Cabecera, peor caso de la línea 2: «31 dic 2026 – 2 ene 2027» (24 car. a text-base bold ≈ 211 px) + 8 + «Semana 53 · Desde hace 3650 días» (32 car. a text-sm ≈ 246 px) = 465 ≤ 496. «Septiembre 2026» a text-4xl ≈ 300 ≤ 496.
- Hora «23:59» a text-5xl bold ≈ 150 ≤ 160.
- Título del mes «Septiembre 2026» a text-xl bold ≈ 173 ≤ 296 − 2 × 44 − 16 = 192.

**Toque:**
- Píldoras y botones del mes (« ») miden 44 de alto.
- Las celdas del mes miden 42 × 38: algo menos de 44, como permite el encargo.
- Las filas de los días siguientes miden 296 × 33: anchas y bajas. Son tarjetas, no controles de navegación.

**Decisiones:**
1. **La hora va a la derecha de la cabecera.** Así el orden de documento sigue siendo mes/año, rango y relativa, y las cabeceras de los arneses no cambian.
2. **La fecha completa de hoy (día de la semana y «9 de noviembre de 2026») ya no se muestra.** Junto a la hora no cabe sin quitar ancho a la línea 2 de la cabecera, que necesita 465 de 496 px en el peor caso.
   - Hoy sigue marcado en las columnas y en el mes.
   - Cuando la vista sale de hoy, la píldora «Hoy» se pone amarilla.
   - Si Joel la quiere, la alternativa es una cabecera de 96 px, con lo que las filas de los días siguientes bajan a ~28 px.
3. **Desaparece el panel de HOY y su línea «ahora».** El encargo los sustituye por los 3 días siguientes.
4. **Mes mostrado = mes del primer día visible + un desfase de meses.**
   - « » cambian solo el desfase.
   - Anterior, Hoy, Siguiente y elegir un día lo ponen a 0: el mes sigue al primer día visible, también al cruzar la medianoche.
5. **Datos:**
   - Una sola lista de la fuente cubre los 6 días (3 visibles + 3 siguientes). La cuadrícula del mes pide la suya, como hacía el selector.
   - `ventanaConsulta` cubre siempre los 6 días y la cuadrícula del mes mostrado.
   - Nunca se mezclan remotos y ficticios.
6. **Se borran** el botón «Mes», el flotante `mes`, `abrirMes`/`cerrarMes`/`moverSelector`, `C.pildoraMes`/`iconoMes*`/`C.mes`, `ACCIONES_PANEL.mesAbrir`/`mesCerrar` y el reloj del panel (`relojCaja`/`relojDia`/`relojFecha`).
   - Se mantienen `calendario.elegir`, `calendario.mes_anterior` y `calendario.mes_siguiente`.

### Qué se aplicó (Fase 4j)

El esquema cerraba, así que implementé sin esperar revisión, como permite el encargo. No toqué host.c, firma.ts, empaquetar.ts, toolchain.json, Info.plist ni la red del host. Nada se instaló en el iPad.

- **`src/ui/escritorio.js` / `.d.ts`:**
  - `modeloEscritorio(ms, eventos, dias)` recibe ahora UNA lista que cubre 6 días.
  - Da `hora` y `siguientes` en lugar de `reloj` y `panel`.
  - Funciones nuevas: `diasSiguientes`, `tituloDiaCorto` y `mesMostrado`.
  - `DISENO_ESCRITORIO`: cabecera 80, cuerpo 656, celdas del mes de 42 × 38 y 2 filas por día siguiente.
  - `CAR`: siguiente 28 y siguienteTodoDia 34.
- **`src/ui/navegacion.js` / `.d.ts`:** fuera `mesAbrir` y `mesCerrar`. Nuevo `LIMITE_MESES = 120`.
- **`src/data/contrato.js` / `.d.ts`:** `DIAS_CONSULTA = 6`. `ventanaConsulta` cubre los 6 días.
- **`src/ui/tema.ts`:**
  - Cabecera de 80 con `cabeceraBloque`, `cabeceraLinea` y `cabeceraHora`; píldoras de 44.
  - Mes fijo (`mesPanel`, `mesBoton` y celdas de 42 × 38) y días siguientes (`siguientes`, `diaSiguiente*`).
  - Por categoría: `fila`, `filaTodoDia`, `filaBarra`, `filaHora` y `filaTexto`. Los pares de contraste nuevos cumplen AA.
  - Borradas: `pildoraMes`, `iconoMes*`, `reloj*`, `panelEtiqueta`, `panelVacio`, `panelMas`, `ahora*`, `mes` y `mesAyuda`.
- **`app/calendario/app.tsx`:**
  - La hora va en la cabecera. El panel tiene el mes fijo, los días siguientes (filas pulsables al mismo detalle) y la zona.
  - La señal `desfaseMes` la ponen a 0 Anterior, Hoy, Siguiente y elegir día.
  - Sin `abrirMes`, `cerrarMes`, `moverSelector` ni el flotante del mes.
  - `ventana()` pasa siempre la cuadrícula del mes mostrado.
- **Pruebas:**
  - `escritorio`: 28 pruebas, 6 de ellas e2e.
  - Adaptadas: `navegacion`, `tema`, `fuente`, `red-host` (URL con la ventana nueva) y las 3 e2e de `cierre-n4g`, que ahora estresan el mes fijo y el detalle.
  - La fixture del backend no cambia. Solo una prueba responde con el `hasta` que pide la ventana de 6 días, porque el backend devuelve la ventana pedida.
- **Docs:** NATIVO §16 (y nota en §14) y CONTRATO, ventana y caché. `TRANSFERENCIA.json` regenerado.

**Validación:** `PYTHONPATH=.herramientas/py bash tools/validar.sh` da **TODO OK**.
- 321 pass, 0 fail en 14 archivos.
- Barrido civil sin discrepancias y plist con 0 discrepancias.
- toolchain y TRANSFERENCIA coinciden; alcance 0.

**Paquetes:**
- `dist/ipad2-ios9-dev/calendario.pocket` → `ac29c29896a08f6dc644b47651b69441c881a1d127976e4f9eb9747337fe596a` (antes `9e3bbc4a…`). El pak baja a 1 751 360 bytes.
- `dist/web-app/calendario.pocket` → `88b09f89…`.

**Riesgo a mirar en el iPad:** los nodos montados suben.
- La vista base tiene 377–388 nodos (en la 4i, 175).
- Con el detalle abierto llega a 440, el pico más alto hasta ahora; el de la 4i era el selector abierto, con ~388, que ya corrió en el iPad.
- Si bajaran los fps con el detalle abierto, la palanca es desmontar el mes mientras el detalle está abierto.

**Pendiente (Joel):**
1. Revisar el diseño.
2. Compilar en el Mac sin cambios de host.
3. Instalar después de «verifica».
4. Mirar en el iPad la legibilidad de la hora, las celdas de 42 × 38 y las filas de 33 px, y los fps con el detalle abierto.

## Red host Fase 5, 2026-11-09 («Encargo red host Fase5.txt»): explicación ANTES de aplicar

### Diseño

- **Cómo llega la red al guest, sin tocar el upstream:**
  - El upstream ya tiene una **extensión nativa** opcional, `PocketNativeExtensionV1` (`programs/native/runtime/include/pocket_native_extension.h`). Su `boot(JSContext*, …)` se llama en cada arranque, después de instalar `ui.__reportAppAction`.
  - `host.c` define `pocket_native_extension_v1()` y en ese `boot` instala `globalThis.http` y `globalThis.__CALENDARIO_BACKEND` en el realm QuickJS.
  - Requiere dos banderas del plan de compilación del Mac (`nativo/herramientas/ipad2-ios9.ts`; no son firma ni toolchain):
    - `pocket_qjs_program.c` con `-DPOCKET_RUNTIME_EXTENSION`;
    - el núcleo Rust sin la feature `standalone-extension-provider`, que es la que define el proveedor nulo. Lo indica el propio upstream.

    El paso `runtime` gana `-isystem` hacia `quickjs.h`.
- **Petición:** `NSURLSession` con configuración **efímera**:
  - sin cookies, sin caché y sin credenciales persistentes;
  - `TLSMinimumSupportedProtocol = TLS 1.2`;
  - `timeoutIntervalForRequest = 30 s`, igual que `TIEMPO_ESPERA_MS` de `fuente.js`; el de recurso es de 35 s;
  - como mucho 2 conexiones.
- **Hilo:** el delegado se ejecuta en `[NSOperationQueue mainQueue]`.
  - Los datos llegan al hilo principal entre fotogramas: no se bloquea ni el render ni el tick, y no hace falta ningún cerrojo.
  - El guest recoge el resultado con `poll()` en su tick, el mismo patrón de sondeo por fotograma.
- **Solo GET y un único origen permitido:**
  - La URL base sale del archivo de configuración: `https://`, sin `@`, sin `?` ni `#`, como mucho 512 caracteres.
  - `get(url)` solo se acepta si `url` es **exactamente** la base o la base seguida de `?` y una query con caracteres `[A-Za-z0-9-_.=&%]`, de 1024 caracteres como máximo. Es justo lo que arma `urlConsulta()`.
  - Lo demás se rechaza con `0` y suma uno a `http_rechazadas`. No hay POST, PUT ni DELETE: el método es fijo.
- **Redirecciones:** se bloquean. El delegado de redirección responde `nil` y el 3xx llega tal cual al guest, que muestra «Error HTTP 302».
- **Sin texto claro:** no hay excepción ATS, así que `Info.plist` no cambia. ATS de iOS 9 ya exige TLS 1.2 y forward secrecy, que Vercel cumple. El stub LAN por HTTP queda **fuera de este build** (§ riesgos).
- **Tamaño máximo:** el cuerpo puede ocupar como mucho **512 KiB**, en un búfer reservado al iniciar la petición. Si se pasa, se cancela la tarea y se entrega `status 0` con el cuerpo vacío, nunca un cuerpo parcial.
- **Cabeceras:** el host **ignora** las del guest y pone las suyas: `Accept: application/json` y `Authorization: Bearer <token>`.
- **Token:**
  - Se lee del archivo `/var/mobile/Library/Preferences/dev.local.calendario-ipad2.backend.json`, que está fuera del bundle y del repo:

    ```json
    { "url": "https://…/api/calendario", "token": "<≥32 caracteres>", "intervaloMin": 15 }
    ```

  - Comprobaciones al abrirlo:
    - se abre con `O_NOFOLLOW`, así que un enlace simbólico se rechaza;
    - debe ser un archivo regular, del usuario del proceso;
    - permisos **sin bits de grupo ni de otros** (600 o 400);
    - entre 2 B y 4 KiB.
  - Se analiza con `JS_ParseJSON`. El búfer se pone a cero después.
  - El guest **no recibe el token real**: `__CALENDARIO_BACKEND = { url, token: "gestionado-por-el-host", intervaloMin }`. Es un marcador que satisface `leerConfig()`, y el host pone el Bearer verdadero.
  - El token no se registra en ningún log ni en el status.
- **Segundo plano (N4h):**
  - `set_foreground(0)` cancela las peticiones en curso y las deja como fallidas (`status 0`).
  - Mientras `!g_foreground`, `get()` devuelve 0.
  - Al volver no se dispara nada: el guest reintenta según su espera creciente.
  - No cambian `g_foreground`, `setPaused:` ni `glFinish`.
- **Status:**
  - Campos nuevos: `http=absent|sin-config|config-invalida|present`, `http_ok`, `http_fallos`, `http_rechazadas`, `http_ultimo_status`, `http_ultimo_bytes`, `http_ultimo_intento` y `http_ultimo_exito` (en segundos epoch).
  - No incluye ni el cuerpo, ni la URL, ni el token.
  - **Sigue `svc=absent`.** El encargo pedía `svc=present`, pero `svc` es el estado de *svcwire* USB (`POCKET_SVC_STATE_NAME`). Ponerlo a `present` mentiría sobre ese transporte, así que el puente HTTP tiene su propio campo `http=`.

### Superficie que ve el guest

Es exactamente la que espera `src/data/fuente.js`:

```text
http.get(url, cabeceras) -> handle > 0 | 0      (0: sin config, URL fuera de la base, 2 en vuelo, en segundo plano)
http.poll(handle)        -> null (pendiente) | { status, body }   (status 0 = red/TLS/timeout/tamaño/cancelada; handle desconocido → {0,""})
http.cancel(handle)      -> undefined
__CALENDARIO_BACKEND     = { url, token: "gestionado-por-el-host", intervaloMin }   (solo si la config es válida)
```

Sin archivo de configuración, `http` existe pero `__CALENDARIO_BACKEND` no. La app muestra «Sin backend» con ficticios, y el status dice `http=sin-config`.

### Riesgos

- **No hay compilador aquí.** El código usa la API C de QuickJS (`JS_NewCFunction`, `JS_ParseJSON`, `JS_ToCStringLen`…) y `objc_msgSend` con firmas `double`/`int`. Lo compila de verdad `runtime-sintaxis` con `-Werror` en el Mac: si falla, se detiene en segundos, antes de enlazar.
- **Cambio en el enlace.** Quitar `standalone-extension-provider` hace que `pocket_native_extension_v1` lo exporte `host.c`. Si el Rust lo definiera también, el enlace fallaría por un símbolo duplicado, y eso se ve en `nm-definidos`.
- **El token pasa un instante por el heap de QuickJS.** Al analizar el JSON, el token vive en una cadena de QuickJS hasta el siguiente GC. Se libera el objeto, pero QuickJS no garantiza que la memoria quede a cero. Riesgo bajo, dentro del propio proceso.
- **Permisos del archivo.** Depende de que la app corra como `mobile` sin sandbox, igual que hoy en `/Applications`. Si cambiara a sandbox, la lectura fallaría y el status diría `http=config-invalida`, no un crash.
- **LAN por HTTP.** En iOS 9 las excepciones ATS por **dirección IP** no son fiables y `NSAllowsLocalNetworking` llegó en iOS 10. Para el stub del ASUS haría falta HTTPS o un `NSAllowsArbitraryLoads` global, y el encargo lo prohíbe. Por eso no cambio `Info.plist`, y la primera prueba real debería hacerse con Vercel.
- **Volver del segundo plano.** Una petición cancelada al salir hace que el pie muestre «Sin red · copia HH:MM» hasta el siguiente reintento del guest, a los 60 s.

### Qué se aplicó, después de la explicación

**`nativo/ipad2-ios9/host.c`** (y `host.c.patch`, regenerado con `generar_parches.sh`):
- **Puente:** el bloque «FORK ipad2-ios9 (Fase 5)» con `http_load_config`, `http_create_session`, el delegado `PocketJSHttpDelegate` (datos, fin y redirección), `http.get/poll/cancel`, `http_suspend` y el proveedor `pocket_native_extension_v1`.
- **Segundo plano:** `set_foreground(0)` llama a `http_suspend()`; lo demás de N4h queda igual.
- **Status:** nuevos campos `http*`. El número de formatos y de argumentos sigue cuadrando, y se comprueba.
- **Includes:** `<sys/stat.h>`, `quickjs.h` y `pocket_native_extension.h`.

**`nativo/herramientas/ipad2-ios9.ts`**, el plan del Mac:
- Rust con `--features gles1` y sin `standalone-extension-provider`.
- `qjs-program` con `-DPOCKET_RUNTIME_EXTENSION`.
- `runtime` y `runtime-sintaxis` con `-isystem $QUICKJS/…/quickjs`.

**Sin cambios:** `firma.ts`, `empaquetar.ts`, `toolchain.json`, `Info.plist`/ATS, `runtime.c` y `arranque.h`.

**Otros archivos:**
- `perfiles/ipad2-ios9-dev/manifiesto.ts` inventaría las clases `NSURLSessionConfiguration`, `NSURLSession`, `NSOperationQueue`, `NSURL` y `NSMutableURLRequest`.
- `src/data/fuente.js`: solo cambia el comentario de cabecera.
- `docs/CONTRATO_BACKEND_CALENDARIO.md` §5, con la colocación del archivo de configuración (§5.1) y el stub LAN (§5.2, que necesita HTTPS).

**Pruebas:**
- `tests/red-host.test.ts` es nuevo, con 20 pruebas:
  - estructura del host: tabla V1 en el orden del encabezado, plan del Mac, TLS y timeouts, solo GET, lista permitida, redirecciones, 512 KiB, poll, token, segundo plano y status;
  - coherencia: toda URL de `urlConsulta` cabe en la lista permitida del C;
  - el guest frente a `status 0`, 401, 502, 302 y 200;
  - una prueba e2e con el bundle compilado.
- `tests/nativo-ipad2-ios9.test.ts` (clase propia `PocketJSHttpDelegate`) y `tests/cierre-n4g.test.ts` (orden del status) llevan ajustes mínimos.

**Ejecutado en Windows:**
- `tools/validar.sh` → **TODO OK**, 315 pass y 0 fail. El compilador de PocketJS vuelve a cargar: el bloqueo del Control de aplicaciones ya no aparece.
- `TRANSFERENCIA.json` coincide.
- El `.pocket` no cambia (`9e3bbc4a…`): la app es la misma.
- **NO está compilado `host.c`:** aquí no hay clang. El primer paso en el Mac es `runtime-sintaxis`, con `-Werror`.

**Pendiente de Joel, en este orden:**
1. Revisión humana.
2. Plan en el Mac: compilar y comprobar en `nm-definidos` que `pocket_native_extension_v1` aparece una sola vez.
3. Instalar, tras «verifica».
4. Colocar el archivo de configuración (`docs/CONTRATO_BACKEND_CALENDARIO.md` §5.1). Hace falta un backend HTTPS desplegado, y eso queda fuera de este encargo.
5. Comprobar en `pocketjs.status`: `http=present`, `http_ok` y `http_ultimo_status=200`.
6. Pulsar Inicio y volver: no debe aparecer ningún `.ips` y `lifecycle_pauses` debe subir.

## Cierre inesperado N4g: parche de HOST aplicado (autorizado por Joel, 2026-11-09)

**Qué cambia en `nativo/ipad2-ios9/host.c`** (y en `host.c.patch`, regenerado con `generar_parches.sh`), que es el parche propuesto abajo:
- **Nuevos eventos de ciclo de vida.** El delegado registra `applicationWillResignActive:` y `applicationDidEnterBackground:`, que pausan, y `applicationDidBecomeActive:`, que reanuda, todos con la firma `v@:@`. `methods_added` exige los cinco registros.
- **Qué hace `set_foreground(int)`:**
  - Es idempotente, porque resign y background llegan seguidos.
  - Llama a `setPaused:` del CADisplayLink.
  - Al pausar, suma uno a `lifecycle_pauses` y hace `glFinish` con nuestro `EAGLContext` como contexto actual.
  - Si el estado es running, escribe el status.
- **Guarda en `pocket_tick`.** `if (!g_foreground) return;` va antes del arranque, del avance del guest y de `present_gl`, así que no hay GL fuera del primer plano aunque el display link dispare.
- **Status.** Añade `lifecycle=active|paused` y `lifecycle_pauses=N`.
- **Sin cambios:** `runtime.c`, `arranque.h`, firma, empaquetado, toolchain, la app y el `.pocket`. No hay `#ifdef` nuevos.

**Prueba:** `tests/cierre-n4g.test.ts` comprueba el parche por su estructura, porque aquí no hay compilador C:
- registro de los 5 métodos;
- pausa, `glFinish` y reanudación;
- orden de la guarda en `pocket_tick`;
- que el formato del status y sus argumentos coincidan (36 = 36);
- que el parche esté regenerado.

La compilación real con `-Werror` es el paso `runtime-sintaxis` del plan en el Mac.

**Validación en Windows: INCOMPLETA por un bloqueo del sistema que no he eludido.**
- **Qué está bloqueado.** Desde esta tarde, el Control de aplicaciones de Windows bloquea el módulo nativo del compilador de PocketJS: «LoadLibrary failed: Una directiva de Control de aplicaciones bloqueó este archivo», en `node_modules/@vue-jsx-vapor/compiler-rs-win32-x64-msvc`. Una hora antes compilaba sin problema.
- **Qué deja de funcionar.** Fallan `pocket compile` y, por tanto, todas las pruebas e2e del arnés, que compilan el bundle. Los fallos se deben al bloqueo, no al parche.
- **Qué sí pasa.** Las 8 pruebas no e2e de `tests/cierre-n4g.test.ts`, incluidas las 5 del parche.
- **La suite completa no llegó al final.** Claude Code la detuvo porque el sistema se quedó sin memoria.
- **Para validar:** rehabilitar el módulo (decisión de Joel) y volver a lanzar `tools/validar.sh`.
- `TRANSFERENCIA.json` está regenerado con `host.c`, `host.c.patch` y las pruebas.

**Verificación en el dispositivo (pendiente, la hace Joel):**
1. Recompilar en el Mac e instalar tras la revisión.
2. Abrir la app, pulsar Inicio y volver; luego bloquear y desbloquear.
3. Comprobar dos cosas:
   - no aparece ningún `.ips` nuevo;
   - el status muestra `lifecycle=active` y `lifecycle_pauses` ≥ 2.

## Cierre inesperado N4g, 2026-11-09 («Encargo cierre inesperado N4g.txt»): diagnóstico

**Conclusión:** la causa está en `host.c`, no en la app. Cerrar el selector «Mes» coincidió en el tiempo, pero no es el disparador. No cambié `host.c`: abajo propongo un parche y espera la autorización de Joel. No toqué la firma, el toolchain, el iPad ni el Mac.

**Evidencia** (fijada en `tests/cierre-n4g.test.ts`):
1. **Dónde falla.** Los dos crashes tienen la misma pila en el hilo 0. Va de QuartzCore (el despacho del CADisplayLink, marcos 16–17) al tick del host, de ahí al render GL de PocketJS y de ahí a GLEngine → IMGSGX543GLDriver → libGPUSupportMercury, en +4834 y +7622. Ningún marco de la pila es un toque de UIKit.
2. **La firma del fallo.** El fallo es una escritura en `0x00000001` con `r0=0x1` y `r1=0xdeadbeef` dentro de libGPUSupportMercury. Es la firma conocida con la que iOS **mata a una app que envía trabajo OpenGL ES estando en segundo plano** (`gpus_ReturnNotPermittedKillClient`).
   - No es un puntero de nuestro código.
   - El nombre del símbolo de sistema no está verificado: hace falta simbolizarlo en el Mac con los símbolos de iOS 9.3.5.
3. **El crash de las 06:31 descarta la acción de cerrar el calendario.** Lo tuvo el proceso **945**, que es el de N4e2: `pocketjs.status.0536` dice `pid=945`, `js_bytes=199495` y `action_sequence=0`. Esa app no tenía selector «Mes» ni ningún `onPress`. Los desplazamientos dentro de PocketJSiPad2 son idénticos en los dos crashes: el código nativo es el mismo y solo cambia la app embebida.
4. **El fallo del host.** `host.c` solo registra `application:didFinishLaunchingWithOptions:` y `applicationWillTerminate:`. No registra `applicationWillResignActive:`, `applicationDidEnterBackground:` ni `applicationDidBecomeActive:`, y nunca pausa el CADisplayLink. Al pulsar Inicio, bloquear el iPad o cerrar la funda, el display link puede seguir llamando a `pocket_tick` y a GL justo cuando la app pasa a segundo plano, e iOS la mata.
5. **Coherencia con el status.** El de las 12:23:27 está sano: `state=running`, sin error, ~60 fps, última acción `calendario.cerrar`. Dos segundos después llega el crash. Encaja con «cerrar el panel y salir de la app o bloquear el iPad». La secuencia exacta de botones físicos no consta en la evidencia.

**Secuencia mínima propuesta para confirmar en el dispositivo** (necesita tu permiso; no reinstala nada): abrir la app N4g instalada y pulsar Inicio, o el botón de reposo. Si aparece un `.ips` con `KERN_INVALID_ADDRESS at 0x00000001` en libGPUSupportMercury, el diagnóstico queda confirmado sin tocar el calendario.

**Simbolización pendiente en el Mac:**
- `atos -o build/ipad2-ios9/paquete/PocketJSiPad2.app/PocketJSiPad2 -arch armv7 -l 0xc8000 0xde690 0xd23f4 0xe18a4 0xf7ce0 0xf7580 0xfd660 0xd1fb0 0xd534c 0xe4840 0xe46c8 0xccd2a 0xca93c`
- Se espera esta correspondencia:
  - `0xca93c` → `pocket_tick`
  - `0xccd2a` → `present_gl`
  - `0xe46c8`/`0xe4840` → `pocket_qjs_program_gl_render`
  - `0xde690` → el render GLES (`glDrawArrays`/`glBufferData`)
- Los marcos 0–1 de libGPUSupportMercury necesitan los símbolos de dispositivo de iOS 9.3.5.

**Por qué no basta con un arreglo en la app:** el guest no se entera de que la app pasa a segundo plano y no controla cuándo el host llama a GL.

**Lo que sí comprobé en el guest:** abrir y cerrar los paneles flotantes es estable, en 3 pruebas e2e con el bundle compilado en el arnés:
- 10 ciclos del selector «Mes» cerrando con × y con el velo;
- 10 ciclos del detalle de evento;
- paneles alternados.

Cada cierre vuelve exactamente al número base de nodos y nunca hay dos paneles a la vez.

**Parche de HOST propuesto (NO aplicado; solo con tu autorización).** Cambia solo `nativo/ipad2-ios9/host.c` y `host.c.patch`. No toca la firma ni el toolchain.

```c
static int g_foreground = 1;            /* FORK N4g: sin GL fuera del primer plano */
static unsigned long g_lifecycle_pauses; /* para el status */

static void set_foreground(int active) {
  g_foreground = active;
  if (g_timer != NULL) send_void_bool(g_timer, "setPaused:", active ? NO : YES);
  if (!active) {
    g_lifecycle_pauses += 1;
    if (g_gl_ready) {                     /* Apple: terminar el trabajo GL antes de salir */
      Class eagl = objc_getClass("EAGLContext");
      if (eagl != NULL && send_bool_class_object(eagl, "setCurrentContext:", g_gl_context)) glFinish();
    }
  }
  write_acceptance_record();              /* añade lifecycle=active|paused y lifecycle_pauses=N */
}
static void pocket_will_resign_active(id s, SEL c, id a) { (void)s; (void)c; (void)a; set_foreground(0); }
static void pocket_did_enter_background(id s, SEL c, id a) { (void)s; (void)c; (void)a; set_foreground(0); }
static void pocket_did_become_active(id s, SEL c, id a) { (void)s; (void)c; (void)a; set_foreground(1); }
/* register_delegate_class: class_addMethod de applicationWillResignActive:, applicationDidEnterBackground:
 * y applicationDidBecomeActive: con tipo "v@:@".
 * pocket_tick: al principio, `if (!g_foreground) return;` — defensa aunque el display link dispare. */
```

**Cuando lo apliques:**
- Las 3 expectativas `not.toContain` de `tests/cierre-n4g.test.ts` pasan a `toContain` y el `test.todo` pasa a ser una prueba real.
- Hay que recompilar en el Mac y verificar en el iPad: pulsar Inicio, volver y comprobar que no hay `.ips` y que `lifecycle_pauses` sube.

**Ejecutado en Windows:**
- `tools/validar.sh` → **TODO OK**, 291 pass, 1 todo y 0 fail.
- `tests/cierre-n4g.test.ts` es nuevo, con 7 pruebas y 1 todo.
- `TRANSFERENCIA.json` está regenerado.
- El `.pocket` no cambia, porque no cambia ni app ni host.
- Esta corrección es del binario N4g/4i y no se mezcla con el despliegue de la Fase 5.

## Fase 5, 2026-11-09 («Encargo Google Calendar UTM Fase5.txt»): fuente remota de solo lectura

Detalle: [docs/CONTRATO_BACKEND_CALENDARIO.md](docs/CONTRATO_BACKEND_CALENDARIO.md) y [docs/NATIVO_IPAD2_IOS9.md §15](docs/NATIVO_IPAD2_IOS9.md).
- **Sin servicios externos:** sin OAuth, sin Google, sin Vercel, sin red, sin secretos.
- **Sin tocar:** host, `runtime.c`, firma, empaquetado, toolchain, iPad ni Mac.

**Qué hay:**
- **Contrato JSON v1:** `GET /api/calendario?desde&hasta`, con `hasta` exclusivo y como máximo 120 días, y `Authorization: Bearer <token iPad→backend>`.
  - Los eventos van con los campos del modelo 4i.
  - Está documentado con un OpenAPI y una tabla de mapeo desde Google.
  - Las fixtures son ficticias.
- **Backend stub** (`backend/`): mapeo de Google `events.list` al contrato y manejador del endpoint.
  - Tiene token de tiempo constante y códigos 400, 401, 405, 500 y 502.
  - `listarEventos` y el token se inyectan.
  - No envía correos completos ni salas.
- **Fuente de la app** (`src/data/fuente.js`): usa la fuente remota, luego la caché y luego los ficticios.
  - Pide una ventana de 7 días antes a 30 días después de lo visible.
  - Refresca cada 15 min (configurable), con reintento creciente y 30 s de timeout.
  - Nunca mezcla eventos ficticios con remotos.
  - Admite un almacén persistente opcional.
- **Indicador en el pie:** muestra «Sin red», «Sincronizando…», «Sync HH:MM» o «… · copia HH:MM». Con datos remotos, el aviso pasa a «Calendario UTM — solo lectura».

**En el iPad hoy:** el host no tiene red (`svc=absent`, sin NSURLSession), así que la app funciona igual que en la 4i: ficticios y «Sin red». **Hace falta un encargo HOST aparte:**
- `http.get/poll/cancel` sobre NSURLSession;
- la configuración del backend fuera del bundle;
- campos `http_*` en el status;
- excepción ATS solo si se usa HTTP en la LAN.

**Recomendación de backend:** Vercel con HTTPS (TLS 1.2). La Mac (192.168.10.x) y el iPad (192.168.100.x) están en subredes distintas. El stub LAN en el ASUS queda como opción de desarrollo.

**Ejecutado en Windows:** `tools/validar.sh` → **TODO OK**, 284 pass y 0 fail.
- `tests/fuente.test.ts` es nuevo, con 19 pruebas; 3 son e2e del bundle con un host `http` simulado.
- Ninguna prueba anterior cambió.
- Nodos montados en la vista principal: 168 (tope 200).
- Pak: 1 845 808 bytes. JS: 276 412 bytes.
- `calendario.pocket` pasa a sha256 `9e3bbc4a6bffa03be0f0e7453a7858eb69f428139a3becc4b5a0e5d74bafe1bd`.
- `TRANSFERENCIA.json` coincide.

**Archivos nuevos o cambiados:**
- **Nuevos:**
  - `src/data/contrato.js` y `.d.ts`
  - `src/data/fuente.js` y `.d.ts`
  - `backend/google.js` y `backend/manejador.js`
  - `tests/fuente.test.ts`
  - `tests/fixtures/google-events-ficticio.json` y `tests/fixtures/respuesta-backend-v1.json`
  - `docs/CONTRATO_BACKEND_CALENDARIO.md`
- **Cambiados:**
  - `src/core/eventos.js` y `src/core/es.js`
  - `src/ui/tema.ts`
  - `app/calendario/app.tsx`
  - `tests/ayudas/arnes.ts` y `tests/ayudas/arnes-toques.ts`
  - `docs/NATIVO_IPAD2_IOS9.md`
  - `nativo/herramientas/lista_transferencia.ts` (incluye `backend/` y el documento del contrato)
  - `nativo/TRANSFERENCIA.json`
  - `dist/ipad2-ios9-dev/calendario.pocket`

**Pendiente de Joel:**
1. Crear el cliente OAuth con `calendar.readonly` y autorizar la cuenta UTM.
2. Generar `IPAD_API_TOKEN` (al menos 32 caracteres).
3. Decidir entre Vercel y el stub LAN.
4. Autorizar el encargo HOST de red.

## Fase 4i, 2026-11-09 («Encargo detalle evento Fase4i.txt»): escritorio

Detalle: [docs/NATIVO_IPAD2_IOS9.md §14](docs/NATIVO_IPAD2_IOS9.md). Solo cambian app, datos ficticios, pruebas y documentación. No toqué host, `runtime.c`, `arranque.h`, firma, empaquetado, toolchain, iPad, Mac ni la red.

**Qué cambia:**
- **Vista de 3 días:** hoy y los 2 días siguientes en columnas de 232 px. « Anterior / Siguiente » mueven ±3 días y «Hoy» vuelve a hoy. Las acciones son `dias.anterior`, `dias.siguiente` y `dias.hoy`.
- **Reloj de escritorio:** `HH:MM` a `text-5xl` (54 px) sobre terracota suave, con «Lunes» y «9 de noviembre de 2026» debajo. Sustituye al chip «Ahora».
- **Detalle de evento:** toda tarjeta, del panel o de una columna, es pulsable y tiene estado `active:`. Abre un panel flotante centrado con categoría, título completo, fecha, horas, duración, lugar, notas, participantes y calendario. Se cierra con × o tocando fuera.
- **Selector mensual:** la píldora «Mes» abre una cuadrícula L–D con flechas de mes, hoy en un círculo terracota y un punto por día con eventos (categoría dominante, o neutro si hay empate). Tocar un día hace que la vista empiece en él.
- **Paneles flotantes:** usan `absolute inset-0 z-50` y un velo de color sólido opaco, sin `opacity-*`. Solo puede haber uno abierto a la vez.
- **Modelo para la Fase 5:** campos opcionales `calendarId`, `ubicacion`, `descripcion`, `participantes` y `colorId`, validados sin exigirlos. Varios ficticios los llevan, todos inventados.

**Ejecutado en Windows:** `tools/validar.sh` → **TODO OK**, 265 pass y 0 fail.
- `tests/escritorio.test.ts` es nuevo, con 22 pruebas; 4 son e2e con el bundle compilado y toques simulados.
- `tests/navegacion.test.ts` se reescribió para días, porque ya no hay semanas.
- En `tests/tema.test.ts` se actualizaron 2 expectativas: el círculo de hoy pasa a 40 px y la píldora «Hoy» depende de `dias`.
- Nodos montados: 175 en la vista principal (tope 200), 231 con el detalle abierto (tope 260) y unos 388 con el selector mensual abierto (tope 420).
- El pak sube a 1 845 696 bytes por la ranura de 54 px, que ocupa 709 426 bytes. Es del orden del pak de N4e2 (1 799 152 bytes), que ya iba a ~60 fps en el iPad.
- No hay captura: no hay wasm ni Rust aquí.

**Pantalla encendida:** sigue cubierta por `-DPOCKET_KEEP_AWAKE` → `setIdleTimerDisabled:`, sin cambios. El status del dispositivo no tiene ningún campo de idle, así que desde la evidencia no se puede verificar. Si la pantalla se apagara en el iPad, habría que anotarlo como hallazgo.

**Sin cambios:** `host.c`, `firma.ts`, empaquetado, `toolchain.json`, hashes del SDK, `revisadoPor = null` y el aviso Rust 10.0.
`calendario.pocket` pasa a sha256 `c5441b2a649ebd460f8f7f459270a4cd2f43da8554e6aa88c62dcedf956a1189`.

**Archivos a copiar al Mac (después de la revisión humana):**
- `app/calendario/app.tsx`
- `src/ui/escritorio.js` y `src/ui/escritorio.d.ts` (nuevos)
- `src/ui/navegacion.js`, `navegacion.d.ts`, `src/ui/modelo.js` y `src/ui/tema.ts`
- `src/core/es.js`, `src/core/eventos.js`, `src/data/ficticios.js` y `ficticios.d.ts`
- `dist/ipad2-ios9-dev/calendario.pocket`
- `tests/escritorio.test.ts` y `tests/ayudas/arnes.ts` (nuevos), `tests/navegacion.test.ts`, `tests/tema.test.ts` y `tests/ayudas/arnes-toques.ts`
- `docs/NATIVO_IPAD2_IOS9.md` y `nativo/TRANSFERENCIA.json`

## Fase 4h, 2026-11-09 («Encargo diseño vivo Fase4h.txt»): tema cálido

Detalle: [docs/NATIVO_IPAD2_IOS9.md §13](docs/NATIVO_IPAD2_IOS9.md). Solo cambia la app; no toqué host, firma, toolchain, iPad ni Mac.

**Qué cambia:**
- **Paleta:** clara y cálida, con fondo papel, acento terracota y cabecera con degradado cardinal.
- **Cabecera:** mes y año grandes, rango compacto, «Semana N · Esta semana» y píldoras `rounded-full` con `active:`.
- **Hoy:** círculo terracota en su columna, y en el panel un chip «Ahora» y una línea «ahora» entre los eventos.
- **Tarjetas:** `rounded-lg`, con barra lateral según la categoría (trabajo azul, clases verde azulado, audiencias ciruela, personal oliva) y leyenda en el pie.
- **Datos:** campo `categoria` en los eventos ficticios, más 4 eventos ficticios con `[F]`.

**Hallazgo:** el compilador solo recoge clases de módulos `.ts`/`.tsx`. Por eso el tema está en `src/ui/tema.ts`, y una prueba exige que sus 93 literales estén compilados.

**Ejecutado en Windows:** `tools/validar.sh` → **TODO OK**, 243 pass y 0 fail: las 228 anteriores más 15 de tema.
- Las 3 pruebas de toque se adaptaron a los textos nuevos de la cabecera; comprueban la misma lógica.
- Hay 288 nodos montados, con un presupuesto de 320.
- No hay captura: el simulador necesita un wasm que aquí no se puede compilar porque no hay Rust.

**Sin cambios:** `host.c`, `firma.ts`, empaquetado, `toolchain.json`, hashes del SDK, `revisadoPor = null` y el aviso Rust 10.0.
`calendario.pocket` pasa a sha256 `2f75c335…`.

**Archivos a copiar al Mac (después de la revisión humana):**
- `app/calendario/app.tsx`
- `src/ui/tema.ts` (nuevo)
- `src/ui/modelo.js`, `src/ui/modelo.d.ts`
- `src/core/es.js`, `src/core/eventos.js`, `src/data/ficticios.js`
- `dist/ipad2-ios9-dev/calendario.pocket`
- `tests/tema.test.ts` (nuevo), `tests/navegacion.test.ts`, `tests/ayudas/arnes-toques.ts`
- `docs/NATIVO_IPAD2_IOS9.md`, `nativo/TRANSFERENCIA.json`

## Fase 4g, 2026-11-09 («Encargo toques sin efecto.txt»): la UI no tenía ninguna acción táctil

Detalle: [docs/NATIVO_IPAD2_IOS9.md §12](docs/NATIVO_IPAD2_IOS9.md). Evidencia: `Evidencia toques sin efecto/`. No toqué iPad ni Mac.

**Causa:** los toques llegaban (status 05:36: 19 secuencias completas, `last_touch_hit=147`), pero `app.tsx` no
tenía ningún `onPress`, así que `action_sequence=0` y nada cambiaba. No era un fallo del pipeline nativo.

**Cambio (solo la app):**
- Cabecera con tres botones `View focusable onPress`: `« Anterior`, `Hoy` y `Siguiente »`. Cambian la semana
  visible; debajo del título se lee «Esta semana», «Semana próxima», «Hace 2 semanas»…
- El panel izquierdo sigue siendo HOY por el reloj de pared, y la columna del día real sigue marcada.
- Cada pulsación llama a `reportAppAction` (API de upstream). En el iPad aparecerá en `pocketjs.status` como
  `action_name=semana.siguiente`, `action_value=1`, `action_sequence=1`, 2…
- Lógica en `src/ui/navegacion.js` (nuevo) y `modeloVista` con un parámetro opcional de semanas.

**Pruebas:** 11 nuevas en `tests/navegacion.test.ts`. La principal compila la app de verdad y ejecuta el bundle
con un `ui` simulado al que entrega toques por `globalThis.frame`, como el host: cuatro toques cambian el
título en pantalla y producen cuatro acciones. Tocar texto que no es botón no hace nada. El arnés no tiene el
núcleo Rust, así que el mapeo de coordenadas a nodo no está probado aquí; el iPad ya demostró que funciona.

**Ejecutado en Windows:** `tools/validar.sh` → **TODO OK**, 228 pass y 0 fail (217 anteriores y 11 nuevas).
`dist/ipad2-ios9-dev/calendario.pocket` cambia a sha256 `5fb3daaf…`.

**Sin cambios:** host nativo, firma de bundle (sin `--deep`), empaquetado, toolchain, hashes del SDK,
`revisadoPor = null` y el aviso Rust 10.0.

**Archivos a copiar al Mac:**
- `app/calendario/app.tsx`
- `src/ui/navegacion.js` y `navegacion.d.ts` (nuevos), `src/ui/modelo.js` y `modelo.d.ts`
- `dist/ipad2-ios9-dev/calendario.pocket`
- `tests/navegacion.test.ts` y `tests/ayudas/arnes-toques.ts` (nuevos)
- `nativo/herramientas/lista_transferencia.ts`, `docs/NATIVO_IPAD2_IOS9.md`
- `Evidencia toques sin efecto/pocketjs.status.0536.txt` (la lee una prueba)
- `nativo/TRANSFERENCIA.json`

## Fase 4f, 2026-11-08 («Encargo fallo compilacion N4e.txt»): `g_package_error` fuera de su `#ifdef`

Detalle: [docs/NATIVO_IPAD2_IOS9.md §11](docs/NATIVO_IPAD2_IOS9.md). Evidencia: `Evidencia fallo N4e/`. No toqué iPad ni Mac.

**Causa:**
- `show_error_view()`, que añadí en N4d, usaba `g_package_error`, que solo se declara bajo `#ifdef POCKET_PACKAGE_RUNTIME`.
- El build del iPad no define esa macro, y clang `-Werror` para armv7 lo paró en `host.c:1302`.
- Fue el **único** error de la unidad: el resto del C de N4d pasó ese compilador.

**Corrección:** la consulta va ahora dentro de su `#ifdef`, y `host.c.patch` está regenerado.

**Comprobación nueva en dos sitios:**
- **Windows/CI** (`validar.sh`): `alcance_c.ts` analiza el alcance de `#ifdef`. No es una compilación, porque aquí no hay compilador C.
  Sobre el `host.c` de N4e señala justo esa línea, y sobre el corregido y el del iPod, nada.
- **Mac:** el primer paso del plan es `runtime-sintaxis`, el comando exacto de `runtime` con `-fsyntax-only` y `-Werror`.
  Falla en segundos, antes de QuickJS y Rust.

**Ejecutado en Windows:** `tools/validar.sh` → **TODO OK**, 217 pass y 0 fail (211 anteriores y 6 nuevas).

**Sin cambios:** firma de bundle, empaquetado, `macho.ts`/`firma.ts`, `toolchain.json`, hashes del SDK, `revisadoPor = null` y el aviso Rust 10.0.

**Archivos a copiar al Mac:**
- `nativo/ipad2-ios9/host.c` y `host.c.patch`
- `nativo/herramientas/alcance_c.ts` (nuevo)
- `nativo/herramientas/ipad2-ios9.ts`
- `nativo/herramientas/lista_transferencia.ts`
- `tools/validar.sh`
- `tests/nativo-ipad2-ios9.test.ts`
- `docs/NATIVO_IPAD2_IOS9.md`
- `nativo/TRANSFERENCIA.json`

## Fase 4e, 2026-11-08 («Encargo arranque iPad negro.txt»): el host leía el guest sin el desplazamiento ASLR

Detalle: [docs/NATIVO_IPAD2_IOS9.md §10](docs/NATIVO_IPAD2_IOS9.md). Evidencia: `Evidencia arranque iPad N4d/`. No accedí al iPad ni al Mac; no compilé ni instalé.

**Causa (deducida del código y de las direcciones reales del binario; falta confirmarla en el iPad):**
- El host lee `__pocket_js` y `__pocket_pak` con `getsectdata()`, que da la dirección del archivo **sin
  desplazamiento ASLR**.
- El iPod enlaza sin PIE y no le afecta. Este fork enlaza **con PIE** (decisión mía) y no adapté la lectura.
- En el iPad esa dirección cae dentro de la propia imagen: se leen otros bytes, sin crash. Rust los rechaza sin dar causa:
  «program allocation or configuration failed».
- La pantalla quedaba negra porque el mensaje se dibujaba en una vista GL.

**Corrección:**
- `arranque.h` localiza las secciones desde `_mh_execute_header` con el desplazamiento, sin símbolos nuevos del SDK.
- Una comprobación previa en C, antes de Rust, da la causa concreta: NUL en el JS, ABI, perfil o viewport.
- Etapas con nombre: `sections`, `preflight.*`, `rust.create`, `gl.*`, `running`.
- `pocketjs.status` schema 3, con etapa, desplazamiento y tamaños.
- Una vista de error con CALayer encima de la GL, para que el error se vea.
- En el Mac, `prueba-arranque` ejecuta la misma función sobre el binario armv7 real y debe recuperar `app.js.bin` y `app.pak` byte a byte.
- Si Rust aún fallara, el mensaje dirá `rust.create` con todas las medidas. Parchear el upstream para obtener su
  causa interna queda como opción para Joel.

**Ejecutado en Windows:** 211 pass y 0 fail (201 anteriores y 10 nuevas), con `tools/validar.sh` TODO OK.
- Aquí no hay compilador C: el código C nuevo **no se ha compilado ni ejecutado**.
- Siguen igual: la firma del bundle (sin `--deep`), los hashes del SDK, `revisadoPor = null` y el aviso Rust 10.0.

**Archivos a copiar al Mac (después de la revisión humana):**
- `nativo/ipad2-ios9/host.c` y `host.c.patch`
- `nativo/ipad2-ios9/arranque.h` (nuevo)
- `nativo/ipad2-ios9/pruebas/prueba_arranque.c` (nuevo)
- `nativo/herramientas/ipad2-ios9.ts`
- `nativo/herramientas/lista_transferencia.ts`
- `perfiles/ipad2-ios9-dev/manifiesto.ts`
- `tests/nativo-ipad2-ios9.test.ts`
- `docs/NATIVO_IPAD2_IOS9.md`
- `nativo/TRANSFERENCIA.json`

## Fase 4d, 2026-11-08 («Encargo firma recursos IPA.txt»): el .app no se firmaba como bundle

Detalle: [docs/NATIVO_IPAD2_IOS9.md §9](docs/NATIVO_IPAD2_IOS9.md). Evidencia: `Evidencia firma recursos N4c/`. No accedí al Mac ni lancé ningún build.

**Causa:**
- Solo se firmaba el ejecutable suelto, sin Info.plist alrededor.
- `empaquetar()` lo copiaba a un `.app` sin `_CodeSignature/CodeResources` y armaba el `.ipa`.
- Nadie firmaba el bundle. Por eso `codesign --verify --strict` del `.app` fallaba con «code has no resources…», con
  Info.plist sin ligar, sin recursos sellados e identificador derivado.

**Corrección:**
- Se conserva la firma del ejecutable, con todos sus controles.
- Se añade la firma del **bundle**: `codesign --force --sign - --timestamp=none <app>`, sin `--deep`, después de escribir el `.app`.
- Luego se verifica:
  - `codesign --verify --strict` y `codesign -d` del `.app`: bundle, Info.plist ligado, recursos sellados v2, identificador = bundle id;
  - una comprobación propia de los bytes (`firma.ts`): páginas de código, Info.plist en el slot 1, CodeResources en el slot 3 y el
    sha256 de cada recurso en CodeResources;
  - que la firma del bundle no tocó el código.
- Solo entonces se arma el `.ipa` con el `.app` firmado tal cual. Se relee y comprueba, se extrae con `ditto` y se vuelve a pasar
  `codesign --verify --strict`.
- Siguen igual: hashes del SDK, `revisadoPor = null` y el aviso Rust 10.0 frente a 9.3.5 (no demostrado).

**Ejecutado en Windows:** `tools/validar.sh` → **TODO OK**, 201 pass y 0 fail (185 anteriores y 16 nuevas).
- Las pruebas usan las salidas reales de codesign de N4c y una firma **simulada** que solo existe en las pruebas.
- Que la comprobación propia acepte la firma **real** de Apple solo se sabrá al recompilar en el Mac.

**Archivos a copiar al Mac:**
- `nativo/herramientas/firma.ts` (nuevo)
- `nativo/herramientas/empaquetar.ts`
- `nativo/herramientas/ipad2-ios9.ts`
- `nativo/herramientas/lista_transferencia.ts`
- `perfiles/ipad2-ios9-dev/contrato.ts`
- `tests/nativo-ipad2-ios9.test.ts`
- `tests/perfil-ipad2-ios9.test.ts`
- `tests/ayudas/firma-sintetica.ts` (nuevo)
- `docs/NATIVO_IPAD2_IOS9.md`
- `nativo/TRANSFERENCIA.json`

Sigue sin haber instalación ni ejecución en el iPad.

## Fase 4c, 2026-11-08 («Encargo verificar firma iOS 9.txt»): el control de firma miraba un otool de antes de firmar

Detalle: [docs/NATIVO_IPAD2_IOS9.md §8](docs/NATIVO_IPAD2_IOS9.md). Evidencia: `Evidencia firma N4b/`. No accedí al Mac ni lancé ningún build.

**Causa:**
- El enlace usa `-no_adhoc_codesign`, así que el binario sale de ld sin firmar.
- Mi plan ejecutaba `otool` **antes** de `firma`, y al final exigía `LC_CODE_SIGNATURE` en esa salida.
- La firma estaba bien: la relectura del coordinador ve `LC_CODE_SIGNATURE`, y `codesign --verify` sale con 0.
- La reproducción exacta con la salida real de otool es ahora una prueba.

**Corrección (sin quitar controles):**
- **Antes de firmar:** se exige que el binario cumpla el contrato y que **no** esté firmado.
- **Después de firmar:**
  - `codesign --verify --strict`;
  - `codesign -d`: thin armv7, ad hoc, VersionMin 9.0 y VersionSDK 9.3;
  - `otool-firmado`: exactamente un `LC_CODE_SIGNATURE`, el último;
  - la firma, en los bytes, apunta a un SuperBlob `0xfade0cc0`;
  - la firma no cambió ni un byte de código o datos, ni los flags, las dylibs o las versiones.
- otool se lee por comandos, ya no por subcadenas, y se contrasta con los bytes del mismo archivo.
- Siguen igual: hashes del SDK, rutas de enlace, imports, `revisadoPor = null` y el aviso Rust 10.0 (pendiente, sin disfrazar).

**Ejecutado en Windows:** `tools/validar.sh` → **TODO OK**, 185 pass y 0 fail (174 anteriores y 11 nuevas).
- 6 de las pruebas nuevas usan las salidas reales de otool y codesign de N4b.
- Las de bytes usan Mach-O sintéticos. Su «firma» es un SuperBlob vacío, solo con la forma.

**Archivos a copiar al Mac:**
- `nativo/herramientas/macho.ts`
- `nativo/herramientas/ipad2-ios9.ts`
- `nativo/herramientas/lista_transferencia.ts`
- `tests/nativo-ipad2-ios9.test.ts`
- `tests/ayudas/macho-sintetico.ts`
- `docs/NATIVO_IPAD2_IOS9.md`
- `nativo/TRANSFERENCIA.json`

Sigue sin haber IPA, instalación ni ejecución en el iPad.

## Fase 4b, 2026-11-08 («Encargo corregir enlace iOS 9.txt»): corrección tras el fallo de compilación en el Mac

Detalle: [docs/NATIVO_IPAD2_IOS9.md §7](docs/NATIVO_IPAD2_IOS9.md). Evidencia: `Evidencia fallo enlace minima/`. Yo no accedí al Mac ni lancé ningún build.

**Causa demostrada:** `/usr/lib/libSystem.B.dylib: exports para armv7k, que no está en archs` es un error de **mi**
lector TBD (`nativo/herramientas/tbd.ts`), no de ld. El lector se ejecutaba justo antes del paso de enlace y
cortó el build: **ld-classic nunca se ejecutó**, así que no hay ningún resultado de enlace que interpretar.
El `libSystem` del SDK 9.3 tiene una sección `exports` que nombra armv7k aunque `archs:` no lo declare; ld64
la ignora y el lector ahora también, sin asignarla a armv7. Además, `compilar` lee los TBD al principio.

**Rutas del Mac (hipótesis del coordinador):**
- No causaron este fallo, pero el riesgo era real y se elimina.
- El enlace ya no lleva `-L/usr/lib -F/System/Library/Frameworks`, que venían heredados del upstream. Usa
  `-Z -syslibroot $SDK -L$SDK/usr/lib -F$SDK/System/Library/Frameworks`.
- Con `-v -t`, `compilar` demuestra con la salida real de ld que solo buscó y cargó dentro del SDK, o se detiene.

**Rust:**
- rustc no baja de iOS 10.0, así que los objetos Rust llevan 10.0 aunque se pida 9.0. El aviso queda visible.
- El binario y el Info.plist siguen en 9.0. No se cambiaron APIs.
- `toolchain.json` registra el hecho (`compiler.rustDeploymentTarget`), y el recibo marca la compatibilidad
  con 9.3.5 como **no demostrada**.
- El siguiente build medirá:
  - la versión de los objetos, con `otool-rust`;
  - las funciones que pide Rust frente al SDK 9.3, en `informe-rust.json`.

  Eso prueba que esas funciones existen en 9.3. No prueba que el código generado para 10.0 funcione en 9.3.5:
  eso solo se sabe en el iPad.

**Ejecutado en Windows:** `tools/validar.sh` → **TODO OK**.
- 174 pass y 0 fail: 160 anteriores y 14 nuevas. Las salidas de ld y otool de las pruebas son sintéticas.
- `toolchain.json` coincide con la evidencia.
- Plan de 20 pasos, **no ejecutados**.
- Los `.pocket` no cambian (`9ebeb13e…`, `f49d44ed…`).
- Upstream limpio en `fddc5f3`.

**Archivos a copiar al Mac (parche pequeño):**
- `nativo/herramientas/tbd.ts`
- `nativo/herramientas/ipad2-ios9.ts`
- `nativo/herramientas/empaquetar.ts`
- `nativo/herramientas/generar_toolchain.ts`
- `nativo/herramientas/lista_transferencia.ts`
- `perfiles/ipad2-ios9-dev/toolchain.json`
- `tests/nativo-ipad2-ios9.test.ts`
- `docs/NATIVO_IPAD2_IOS9.md`
- `nativo/TRANSFERENCIA.json` (57 archivos con SHA-256)

Sin cambios en `host.c`, `runtime.c`, los parches, el contrato ni el upstream. Siguen sin existir binario,
IPA e instalación.

## Fase 4, 2026-11-08 («Encargo SDK iOS 9.3.txt»): adaptación nativa `ipad2-ios9` con el SDK 9.3 real

**Informe de esta fase:** [docs/NATIVO_IPAD2_IOS9.md](docs/NATIVO_IPAD2_IOS9.md), con los cambios del host, las
decisiones de enlace, los comandos del Mac y los pendientes. Viabilidad anterior: [docs/INFORME_IOS9.md](docs/INFORME_IOS9.md),
que ahora lleva una nota de actualización al principio.

### Qué se demostró y qué no
| Nivel | Estado |
|---|---|
| N0. Contrato y plan | **Sí.** Además, las entradas reales del `.pocket` (plan, JS, PAK y cabecera del perfil) se preparan con el código del upstream, de forma determinista. |
| Host nativo como código | **Sí:** `nativo/ipad2-ios9/host.c` + `runtime.c`. `git apply` del parche sobre el blob de `fddc5f3` reproduce byte a byte el fork (probado). |
| N1. Objetos ARMv7 de PocketJS | **No ejecutado.** Aquí no hay clang ni Rust; lo hará el coordinador en el Mac. |
| N2. Enlace UIKit del host completo | **No ejecutado.** Solo existe el diagnóstico de 3 líneas del coordinador (`minimo.m`), que **no es PocketJS**. |
| N3. Mach-O revisado y empaquetado | **Preparado, no ejecutado:** el comprobador y el empaquetador están probados con cabeceras **sintéticas**. No hay binario ni IPA reales. |
| N4. iPad | **No.** La instalación sigue no soportada; no se afirma runtime, render ni compatibilidad. |

### Insumo usado (medido por el coordinador; yo no accedí al Mac ni al SDK)
- `Xcode_7.3.1.dmg`:
  - 5 050 193 754 bytes, SHA-256 `cef9a845…0d39d0354`;
  - `hdiutil verify` exit 0;
  - el DMG no tiene firma; la de Xcode.app es válida (cadena Apple Root CA);
  - **no se ha contrastado con un digest oficial**.
- SDK `iphoneos9.3`: Version 9.3, MaximumDeploymentTarget 9.3.99. **No es el firmware 9.3.5.**
- Los 7 TBD y `SDKSettings.plist` del SDK, con los hashes de `Evidencia SDK/Hashes stubs SDK.json`. Todos declaran armv7.
  Están en formato TBD histórico v1, y el fork los lee tal cual con `nativo/herramientas/tbd.ts`, sin normalizarlos.

### Ejecutado realmente (Windows, `PYTHONPATH=.herramientas/py bash tools/validar.sh` → **TODO OK**)
| # | Paso | Resultado |
|---|---|---|
| 1 | `pocket check` contra `ipodtouch4-dev` | rechazo esperado |
| 2 | `pocket compile --target perfiles/ipad2-ios9-dev/pocket.host.json` | `.pocket` `9ebeb13e9c0ddacb5bcd3c10a081431595f0c93b3abd42db1f10f3cefd22805a`, igual que en la fase 3 |
| 3 | `pocket compile --target web-app` | `f49d44ed96d7736471484c7d51c4aeb423ec15b5f00111159cc01e90f622b4cd`, sin cambios |
| 4 | `bun test --no-env-file ./tests` | **160 pass, 0 fail**: las 99 anteriores y 61 nuevas del fork. **Ninguna compila ni ejecuta el host** |
| 5–7 | Oráculo, barrido tzdata, plistlib | 38/38; 330 960 muestras, 0 discrepancias; 21 claves, 0 discrepancias |
| 8 | `generar_toolchain.ts --check`, `ipad2-ios9.ts plan`, `lista_transferencia.ts --check` | coincide; plan de 17 pasos **no ejecutados**; lista coincide |

Entradas reales preparadas por `ipad2-ios9.ts plan`:
- plan `e7d3ff92…6eb0`, `app.js.bin` `7443ecd7…25af8`, `app.pak` `cebba024…0fca4f`;
- cabecera del perfil `226c9e26…983d13`, `profileHash sha256:490f3833…ce33`, `hostAbi` 12;
- viewport 1024x768 @1 native.

Hashes de esta entrega:
- `nativo/ipad2-ios9/host.c` `d726d170…ffe9`
- `host.c.patch` `095bbcc4…ab8a`
- `runtime.c` `0761c011…fe74`
- `perfiles/ipad2-ios9-dev/toolchain.json` `1fce5f9f…c6b61`
- `nativo/TRANSFERENCIA.json` `517ef906…20c4`: 55 archivos, 2 303 963 bytes

Al terminar, `upstream/pocketjs` sigue limpio en `fddc5f38696bfc835ec75f6a4d151d5dcf97783e`, con el remoto sin cambios.

### Permisos
No hizo falta ninguno nuevo y no se reintentó nada denegado. Se usaron Bun 1.4.2 local (`--no-env-file`, sin
instalar ni ejecutar scripts de ciclo de vida), git en solo lectura sobre el upstream, `git apply` en directorios
temporales y Python local. No hubo red, clones, instalaciones, ni acceso al Mac o al iPad.

### Diferencias con la fase 3 (nada se borró)
**Nuevo**
- `nativo/ipad2-ios9/{host.c,runtime.c,host.c.patch,runtime.c.patch}`: el fork y su diferencia exacta.
- `nativo/herramientas/`:
  - `ipad2-ios9.ts`: build `plan`/`compilar`;
  - `tbd.ts`, `macho.ts`, `empaquetar.ts`;
  - `generar_toolchain.ts`, `generar_parches.sh`, `lista_transferencia.ts`.
- `perfiles/ipad2-ios9-dev/toolchain.json`: manifiesto v2 real, revisión humana pendiente.
- `nativo/TRANSFERENCIA.json` y `docs/NATIVO_IPAD2_IOS9.md`.
- `tests/nativo-ipad2-ios9.test.ts` (61 pruebas) y `tests/ayudas/macho-sintetico.ts` (fixture sintético).

**Modificado, y por qué**
- `perfiles/ipad2-ios9-dev/manifiesto.ts`:
  - nuevo `validarManifiestoSdk` (v2, con errores, pendientes y `aprobado`); `validarManifiesto` (v1) no cambia;
  - `SIMBOLOS_HOST.clasesObjC` añade `UIViewController` y `NSAutoreleasePool`, que el host ya usaba y faltaba
    inventariar; el test nuevo lo detecta;
  - el comentario de CGContext cita ahora la evidencia.
- `perfiles/ipad2-ios9-dev/contrato.ts`: `MinimumOSVersion` pasa de **9.3 a 9.0**, igual que el `LC_VERSION_MIN 9.0`
  decidido. El comentario de la barra de estado menciona el controlador raíz.
- `tests/perfil-ipad2-ios9.test.ts` (1 expectativa) y `tools/verificar_plist.py` (1 valor), por el cambio
  anterior. El número de pruebas antiguas sigue siendo 99.
- `tools/validar.sh`: añade el paso 8 (fork nativo) y `--no-env-file`.
- `README.md`: nota de la fase 4, tablas y pasos de validación. Las cifras antiguas se corrigen.
- `docs/INFORME_IOS9.md`: nota al principio. Corrige el supuesto **XIP → DMG** y la suposición de que con
  SDK 6.0 no hacía falta `rootViewController`.

**Sin tocar:** `toolchain-requisitos.json` (histórico), la app y su lógica, los `.pocket`, `ipad2/` y el upstream.

### Correcciones de supuestos anteriores
1. Xcode 7.3.1 viene en **DMG**, no en XIP. El validador v2 rechaza cualquier campo `*xip*`.
2. El binario declara **sdk 9.3**, así que iOS 9 exige `rootViewController`. El fork lo añade.
3. El generador `generarTbd` (v4) no se usa para los TBD de Apple: `tbd.ts` lee v1–v4 y falla con número de
   línea ante lo que no reconoce.

### Pendientes exactos (detalle en docs/NATIVO_IPAD2_IOS9.md §6)
1. Revisión humana de `toolchain.json` y, si existe, contraste del SHA del DMG con un digest oficial.
2. Transferencia sancionada según `nativo/TRANSFERENCIA.json` y `compilar` en el Mac. Revisar
   `informe-simbolos.json`, `otool.txt` y los avisos de ld.
3. Decidir `crt_globals` y `libgcc_s` con el informe de símbolos real.
4. N4 solo en una fase autorizada por Joel, con un camino de instalación para iOS 9.3.5 que hoy no existe.

---

## Fase 3, 2026-11-08 (continuación de «Encargo PocketJS iOS 9 1506.txt»): solo PocketJS nativo, perfil `ipad2-ios9-dev`

**Informe iOS 9:** [docs/INFORME_IOS9.md](docs/INFORME_IOS9.md)

### Qué se demostró y qué no
| | Estado |
|---|---|
| N0. Contrato y plan | **Sí.** El perfil independiente `perfiles/ipad2-ios9-dev/pocket.host.json` (1024x768 @1, panel 768x1024) pasa el esquema y el `pocket check`/`compile` del upstream, que acepta contratos externos con `--target <ruta>` sin modificarlo. |
| N1. Objetos ARMv7 | **No ejecutado.** Necesita el Mac. |
| N2. Enlace UIKit | **Bloqueado:** no hay insumo iOS 9 (ni SDK oficial ni cache propio del iPad). |
| N3/N4. Binario y ejecución en el iPad | **No.** No hay binario, IPA ni prueba en el dispositivo. No se declara compatibilidad ni instalabilidad. |

### Permisos (solicitados en esta ventana y decididos por Joel)
| Pregunta | Decisión |
|---|---|
| WebFetch a páginas públicas de Apple, API/raw de GitHub de `apple-oss-distributions/dyld` y `Csu` (solo lectura, sin login ni clones) | Aprobadas las tres |

No hubo clones nuevos, login, descarga de SDK, acceso al Mac o al iPad, instalaciones nuevas ni push. Se usaron
Bun 1.4.2 y `tzdata`, ya presentes desde la fase 2. Al terminar, `upstream/pocketjs` sigue limpio en `fddc5f3`.

### Ejecutado realmente (Windows, `PYTHONPATH=.herramientas/py bash tools/validar.sh`)
| # | Paso | Resultado |
|---|---|---|
| 1 | `pocket check` contra `ipodtouch4-dev` | rechazo esperado `viewport.logicalUnsupported … 1024x768` |
| 2 | `pocket compile --target perfiles/ipad2-ios9-dev/pocket.host.json` | plan `sha256:652f9b148e5e27e063ab0e8a103c66e5564ab3b67253ca6f67e3a224e79a9b13`. `.pocket` `9ebeb13e9c0ddacb5bcd3c10a081431595f0c93b3abd42db1f10f3cefd22805a`, igual en 2 compilaciones |
| 3 | `pocket compile --target web-app` (conservado como contraejemplo) | `f49d44ed…b4cd`, igual que en la fase 2 |
| 4 | `bun test ./tests` | **99 pass, 0 fail** (antes 69; se añaden 30 del contrato `ipad2-ios9-dev`) |
| 5 | Oráculo Python con tzdata | 38/38 |
| 6 | Barrido `civil.js` frente a tzdata | 330 960 muestras y 47 481 inicios de día, 0 discrepancias |
| 7 | Info.plist leído con `plistlib` | 21 claves, 0 discrepancias |

Las 30 pruebas nuevas son de **contrato**, no de runtime nativo. Cubren:
- esquema del upstream;
- admisión del `.pocket` real con `selectVariant` y rechazo por el host iPod;
- `admitirPlan` con planes reales y sintéticos;
- drawable y rotación;
- Info.plist (UIDeviceFamily solo 2, orientación, barra de estado, iconos y arranque de iPad);
- lista del IPA, con rechazo del `installer` y del `Default@2x` del iPod;
- instalación marcada como no soportada;
- validador del manifiesto: rechaza el archivo de requisitos, placeholders, el SHA de un archivo vacío y los 7 hashes
  iOS 6 copiados. Hay un fixture sintético rotulado que solo prueba la lógica;
- formato TBD determinista.

**Error corregido durante la fase:** una prueba esperaba que el perfil iPad rechazara el `.pocket` `web-app`. El
upstream lo **admite**, porque admite por hechos y no por id de target. La prueba ahora documenta ese comportamiento, y
la exigencia de target exacto queda en `admitirPlan` (ver informe §6).

### Fuentes externas consultadas (lectura)
- https://developer.apple.com/xcode/resources/: «older versions of Xcode… sign in to your Apple Account. Apple Developer Program membership isn't required.»
- https://developer.apple.com/support/xcode/: la tabla empieza en Xcode 14, así que **no** confirma qué SDK trae Xcode 7.x.
- Guía archivada de OpenGL ES (actualizada 2018-06-04): «OpenGL ES was deprecated in iOS 12.»
- API de GitHub de `apple-oss-distributions/dyld`: `dyld-210.2.3 = cdf4fbef…` (coincide con el manifiesto iOS 6 del upstream) y `dyld-360.22 = 880808ed2e950921bbd6a81bdb5a44ff5c850a99`, más el `dyld_cache_format.h` y `dsc_extractor.cpp` de ambos.
- API de GitHub de `apple-oss-distributions/Csu`: `Csu-76 = a02bd583…` (coincide con el upstream) y `start.s`, cuya entrada ARM llama a `_main` y `_exit`.
- La página de compatibilidad GLES de dispositivos del archivo de Apple devolvió 404 y no se usó.

### Cambios respecto a la fase 2
**Archivos nuevos:**
- `perfiles/ipad2-ios9-dev/{pocket.host.json,contrato.ts,manifiesto.ts,toolchain-requisitos.json}`
- `tests/perfil-ipad2-ios9.test.ts`
- `tools/{emitir_plist.ts,verificar_plist.py}`
- `docs/INFORME_IOS9.md`
- `ipad2/LEEME.md`
- `dist/ipad2-ios9-dev/` y `.pocket-build/ipad2-ios9-dev/` (generados)

**Archivos modificados:**
- `tools/validar.sh`: ahora compila antes de los tests, añade el perfil iPad y la comprobación con plistlib, y dice
  explícitamente que no valida el runtime.
- `README.md` y `docs/ADAPTACION_IPAD2.md`: solo notas añadidas al principio y filas nuevas en la tabla.
- `Resultado.md`: se añade esta sección. **Lo de la fase 2 sigue debajo sin cambios.**

**Sin tocar:** el código de la app, el núcleo, los tests anteriores, `ipad2/pocket.host.json`, `demo/` y `upstream/`.

### Supuestos (sin verificar)
- Xcode 7.3.1 contiene `iPhoneOS9.3.sdk` con `.tbd`.
- iOS 9 carga el binario con Csu y `-no_pie`, o hace falta pasar a PIE/`LC_MAIN`.
- `CGContextSelectFont`/`ShowTextAtPoint` siguen exportadas en 9.3.
- `LC_VERSION_MIN 6.0` evita la exigencia de `rootViewController` de iOS 9.
- El cache iOS 9 cumple la forma de 3 mappings que espera la función de identidad.

### Pendientes exactos
Ver [INFORME_IOS9.md §8](docs/INFORME_IOS9.md). Lo primero es que Joel elija y aporte el insumo: ruta A, Xcode 7.3.1
descargado con su Apple Account, o ruta B, su copia del cache, SystemVersion.plist y ProductType.

---

# Fase 2: segunda ejecución, 2026-11-08 (Windows 11, Claude Code interactivo)

La primera ejecución terminó bloqueada: sin red, sin `git` y sin ningún intérprete ejecutable. Su trabajo
(núcleo, pruebas, demo y documentos) **se conservó**, y en esta segunda ejecución se ejecutó y se amplió. Antes de
reintentar cada acción que había sido denegada, se pidió permiso a Joel en la ventana.

## Resumen por criterio
| Criterio | Estado |
|---|---|
| Evidencia de compatibilidad iOS 9.3.5 / iPad 2 | **No demostrada.** Hay evidencia de **incompatibilidad del host actual**: `ipodtouch4-dev` rechaza 1024x768. Los cambios necesarios están identificados con `archivo:línea` del upstream, pero no se han implementado ni probado en el iPad. |
| Código PocketJS real | **Sí.** App Solid en `app/calendario/`, compilada sin errores por el compilador del upstream (`fddc5f3`) para `web-app` 1024x768 @1. |
| Pruebas repetibles | **Sí, ejecutadas.** 69 pruebas pasan con `bun test`, el oráculo Python da 38/38 y el barrido contra tzdata da 0 discrepancias. |
| Demo / datos / prueba nativa | Separados. La demo web está rotulada como no nativa. La app PocketJS se compiló pero no se ha ejecutado en ningún runtime. No hay prueba nativa. Todos los datos son ficticios. |
| Instalabilidad reproducible | **No.** No hay IPA: falta el host iPad, la compilación de iOS necesita el Mac y la instalación queda fuera del encargo. El `.pocket` para `web-app` sí sale reproducible (mismo SHA-256 en 3 compilaciones). |
| Seguridad | Sin push, cuentas, credenciales, deploy ni acciones en el Mac o el iPad. Upstream instalado con `--ignore-scripts`. Herramientas solo locales. Nada de software Apple. |

## Permisos: lo que pedí y lo que decidió Joel
| Pregunta (AskUserQuestion) | Decisión de Joel |
|---|---|
| WebFetch a GitHub, `git clone` en la carpeta, `bun` si estaba instalado, Python local | Aprobados los cuatro |
| Bun 1.4.2 portable, `bun install` del upstream, `tzdata` local | Aprobados los tres |

No se usaron el bypass de permisos ni la aprobación universal. No hubo push ni cambios de remotos:
al terminar, `git -C upstream/pocketjs status --short` sale vacío, `origin` sigue siendo el original y HEAD es `fddc5f3`.

## Upstream verificado
- Clon: `git clone --depth 50 --no-recurse-submodules https://github.com/pocket-nexus/pocketjs upstream/pocketjs`, con hooks desactivados.
- **Commit `fddc5f38696bfc835ec75f6a4d151d5dcf97783e`** (2026-11-08T20:54:01+08:00, «fix(vita): … (#684)»).
- Leído: `README.md`, `docs/IPODTOUCH4.md`, `docs/IPODTOUCH.md`, `docs/DETERMINISM.md`, `docs/DEVICE_BUILDS.md`,
  `docs/TEXT_RESOURCES.md`, `site/content/docs/{styling,components}.md`, `hosts/*/pocket.host.json`,
  `programs/ipodtouch4/{host.c,Info.plist,pocket.host.config.ts}`, `tools/build/toolchains/ios6/manifest.json`,
  `tools/repack/ipod.ts`, `tools/ios6-setup.ts`, `tools/pocket.ts`, `framework/src/clock.ts` y `framework/compiler/font-config.ts`.
- Lo que se dice en el encargo sobre la base iPod touch 4 **coincide** con el upstream: iOS 6.1.6 `10B500`, UIKit, GLES 1.1,
  sysroot TAPI de 7 `.tbd` con SHA-256 fijados, identidad del shared cache fijada y 320x480/480x320 @2.
  También se confirmó que el **iPod Nano** (`hosts/ipodnano`) es un port distinto y no se usó.
- Lo que hay que adaptar está en `docs/ADAPTACION_IPAD2.md` §1-2. Lo principal: un host nuevo con densidad 1,
  `UIDeviceFamily = [2]`, iconos e imagen de arranque de iPad, y que la admisión de `host.c:726-735` acepte 1024x768.

## Pruebas ejecutadas (salida real)
Comando: `PYTHONPATH="$PWD/.herramientas/py" bash tools/validar.sh`

| # | Prueba | Resultado |
|---|---|---|
| 1 | `bun test ./tests` (Bun 1.4.2): `fechas`, `semana`, `cambio-dia`, `eventos`, `escena` y `modelo` | **69 pass, 0 fail, 989 expect()** |
| 2 | `tools/verificar_vectores.py` (oráculo con datetime y tzdata 2026.6): días de la semana, semanas ISO, el algoritmo JS de `diaSemanaDeNumero` en 1970-2199 y de `semanaISO` en 1971-2189, offsets, la trampa UTC y las transiciones 1992-93 | **38 pasan, 0 fallan, 0 omitidas** |
| 3 | `tools/barrido_js.mjs` + `tools/comparar_barrido.py`: `civil.js` frente a zoneinfo `America/Guayaquil` | **330 960 muestras y 47 481 inicios de día, 0 discrepancias** |
| 4 | `pocket check` contra `ipodtouch4-dev` | **Rechazo esperado**: `viewport.logicalUnsupported … target does not support logical viewport 1024x768` |
| 5 | `pocket compile --target web-app` | ✓ manifiesto v2, ✓ capacidades, ✓ TypeScript (65 módulos), plan `sha256:69a562aa…c920`. 40 registros de estilo, 10 ranuras de fuente con 195 glifos cada una. `.pocket` de 2 000 824 bytes |
| 6 | Las 33 clases de `app.tsx` están en la tabla compilada | 33/33 |

Historial honesto: en la primera ejecución del oráculo, 2 comprobaciones fallaron por **constantes mal puestas en el
propio oráculo** (escribí 20400 días cuando son 20765). Se cambiaron por comprobaciones calculadas. Ninguna prueba JS
dependía de esa constante. Sin `tzdata`, el grupo de zona salía «OMITIDA», no como aprobado.

## Archivos producidos
| Archivo | SHA-256 / nota |
|---|---|
| `dist/web-app/calendario.pocket` | `f49d44ed96d7736471484c7d51c4aeb423ec15b5f00111159cc01e90f622b4cd` (idéntico en 3 compilaciones) |
| `.pocket-build/web-app/calendario-ipad2-main.js` | `aea07077bca7a4e57e81ea02968d97bc30f9706e26898673ac2fa9290ad2d297` |
| `.pocket-build/web-app/calendario-ipad2-main.pak` | `cebba02490ac0c32a3b28aa4b817da7bdba3bdf56966b4b8aa3dd41a1f0fca4f` |
| `.herramientas/descargas/bun-windows-x64.zip` | `ce4c1749…6405`, igual al de `SHASUMS256.txt` de la release oficial bun-v1.4.2 |

Fuentes nuevas en esta ejecución:
- `app/calendario/{app.tsx,main.tsx,pocket.app.json,fonts.json}`
- `src/ui/modelo.js` y `.d.ts`, `src/core/{civil,reloj}.d.ts`, `src/data/ficticios.d.ts`
- `tests/modelo.test.js`, `tools/{validar.sh,verificar_vectores.py,barrido_js.mjs,comparar_barrido.py}`
- `ipad2/pocket.host.json`, `tsconfig.json`

Se reescribieron `docs/ADAPTACION_IPAD2.md`, `src/pocketjs/PENDIENTE.md` (ahora marcado como sustituido), `README.md`,
`Resultado.md` y `package.json`. Los demás archivos de la primera ejecución siguen sin cambios.

## Supuestos
- `Date.now()` de QuickJS devuelve la hora de pared en el iPad (el host ya usa `gettimeofday`). **No verificado en el dispositivo.**
- El sysroot iOS 6.1.6 con deployment target 6.0 produce un binario que iOS 9.3.5 carga. Pendientes: `-no_pie`, Csu y GLES1.
- La rotación manual de la vista en una interfaz vertical evita las diferencias de `bounds` de iOS 8+.
- La estimación de ancho de texto de 0,55 em es suficiente para Inter. Comprobar con una captura real.
- `MobileInstallationInstall` no existe en iOS 9, así que hará falta otro camino de instalación.

## Pendientes, por orden
1. En el Mac, repetir `tools/validar.sh` y, si Joel lo aprueba (instalar Rust 1.98.1 y wasm32), renderizar con el núcleo
   PocketJS en WASM (`pocket build --target web-app`). Sería la primera imagen hecha por PocketJS, todavía como demo.
2. Crear el fork local `programs/ipad2` + `hosts/ipad2-dev` (docs §2) y añadir pruebas de admisión como las de `tests/ipodtouch4-native.test.ts`.
3. Hacer el build en el Mac con el sysroot 6.1.6 sin tocar hashes y las comprobaciones estáticas con otool/lipo/codesign/plutil.
4. Con autorización expresa de Joel: instalar en el iPad y hacer la prueba nativa de docs §4. Solo entonces se podrá
   hablar de compatibilidad.

## Bloqueos y límites que quedan
- **Sin host iPad en el upstream.** No se puede generar el `.pocket` para iPad ni el IPA sin el fork.
- **Sin Rust en Windows** (no aprobado): no hay render con el núcleo real ni compilación nativa.
- **Instalación:** el upstream exige AppSync, SSH y un iPod4,1, y el encargo prohíbe tocar AppSync, SSH y el dispositivo.
- **Sysroot:** solo valen la copia existente de Joel o el iPod. No se lee del iPad, no se redistribuye y los hashes no se relajan.

## Enlaces
- Upstream: https://github.com/pocket-nexus/pocketjs, commit fddc5f38696bfc835ec75f6a4d151d5dcf97783e
- Documento del iPod touch 4: https://github.com/pocket-nexus/pocketjs/blob/fddc5f38696bfc835ec75f6a4d151d5dcf97783e/docs/IPODTOUCH4.md
- Bun 1.4.2: https://github.com/oven-sh/bun/releases/tag/bun-v1.4.2
- tzdata (PyPI) 2026.6: https://pypi.org/project/tzdata/
