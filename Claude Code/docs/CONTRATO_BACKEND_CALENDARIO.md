# Contrato backend ↔ iPad, v2: tres calendarios de Google en solo lectura (Fase 5 «calendarios reales», 2026-11-11)

Estado: **implementado y probado sin red** (ruta A, dirección secreta iCal, aprobada por Joel el 2026-11-11). No hay despliegue ni secretos reales: el despliegue *preview* en Vercel y las direcciones iCal los pone Joel (§7). La v1 (2026-11-09, un solo calendario por OAuth) queda sustituida; el adaptador OAuth (`backend/google.js`) se conserva como reserva (ruta B).

## 1. Reglas

- **Solo lectura.** No se crea, edita ni borra nada.
- **Calendarios:** `utm` (cuenta Workspace de la universidad), `despacho` (López y Socios) y `personal`.
- **Secretos** (solo en las variables de entorno de Vercel, tipo *Sensitive*, entorno **Preview**):
  - `ICAL_UTM`, `ICAL_DESPACHO` y `ICAL_PERSONAL`: las direcciones secretas iCal;
  - `CLAVE_IPAD`: la clave del iPad, de al menos 32 caracteres.

  Nunca van en el repo, en el `.pocket`, en `Resultado.md`, en las respuestas ni en los registros. Hay pruebas que lo comprueban: `tests/fuente.test.ts` («sin secretos») y `tests/backend calendarios.test.ts`.
- **El iPad nunca habla con Google.** Solo llama a `GET /api/calendario`. La cabecera `Authorization: Bearer <CLAVE_IPAD>` (y, si hace falta, `x-vercel-protection-bypass`) **la pone el host** desde el archivo de configuración (§5). El guest solo ve un marcador.
- **Zona y días.** La zona es `America/Guayaquil` (UTC−5 fijo) y los días son civiles.
- **Sin configuración**, la app muestra los ficticios: es el modo de prueba. **Con configuración, nunca hay ficticios.**

## 2. Endpoint

```text
GET /api/calendario?desde=AAAA-MM-DD&hasta=AAAA-MM-DD      (hasta EXCLUSIVO; 1 ≤ hasta − desde ≤ 120 días)
Authorization: Bearer <CLAVE_IPAD>
→ 200 application/json; Cache-Control: no-store

400 {"error":"fechas"|"ventana"}   401 {"error":"clave"} (también si hay un parámetro clave/token/key/auth/bypass en la URL)
405 {"error":"metodo"}             500 {"error":"configuracion"}   502 {"error":"calendarios","fallidos":[…]} (los tres caídos)

GET /api/salud → {"ok":true}  (sin clave, sin datos: para comprobar el TLS desde Safari del iPad)
```

### Respuesta v2

```json
{ "version": 2, "zona": "America/Guayaquil", "desde": "2026-10-01", "hasta": "2027-01-01",
  "generado": "2026-11-11T09:41:00-05:00", "fallidos": [], "avisos": 0,
  "eventos": [
    { "id": "9f3c1a7be2d04c55", "calendario": "utm", "titulo": "Derecho Procesal Civil",
      "inicio": "2026-11-11T09:30:00-05:00", "fin": "2026-11-11T11:00:00-05:00", "todoElDia": false,
      "lugar": "Aula 204", "descripcion": "Unidad 3: recursos" },
    { "id": "0b77e1c9a4f2d318", "calendario": "personal", "titulo": "Feriado",
      "inicio": "2026-11-12", "fin": "2026-11-13", "todoElDia": true } ] }
```

| Campo | Qué es |
|---|---|
| `id` | 16 hexadecimales de SHA-256(calendario, UID, instancia). Es estable y no revela el UID de Google. Una excepción movida conserva el id de la instancia original. |
| `calendario` | `utm`, `despacho` o `personal`. Decide el color en el iPad. |
| `inicio`, `fin` | Con hora: RFC 3339 en −05:00. Todo el día: `AAAA-MM-DD`, con `fin` **exclusivo** (como `DTEND;VALUE=DATE` y la app). |
| `lugar`, `descripcion` | Texto plano de una línea, de 200 caracteres como máximo, con «…». Si están vacíos, se omiten. |
| `fallidos` | Calendarios que no se pudieron actualizar. Si hay una copia buena de menos de 1 h, sus eventos salen igual. El iPad muestra «Sync HH:MM · UTM sin actualizar». |
| `avisos` | Cuenta lo que no se pudo representar entero: reglas RRULE no admitidas (solo sale la 1.ª instancia), TZID desconocidas (se toma Guayaquil) y recortes por tamaño. |

**Privacidad:** no salen asistentes, organizador ni correos.

**Topes:**
- 1 500 eventos y **480 KiB** de respuesta, porque el host corta a 512 KiB.
- Si se pasa, se quitan primero las descripciones, después los lugares y, por último, los eventos del final.

## 3. Ruta A: del .ics al JSON (`backend/lib/`)

| Caso | Tratamiento |
|---|---|
| Recurrentes | `FREQ` DAILY, WEEKLY, MONTHLY o YEARLY; `INTERVAL`, `COUNT`, `UNTIL` (UTC, local o fecha), `BYDAY` (con ordinal: `2TU`, `-1FR`), `BYMONTHDAY` (también negativo), `BYMONTH`, `BYSETPOS` y `WKST`. La primera instancia es siempre el DTSTART. Sin `COUNT`, salta directo a la ventana. Tope: 10 000 periodos (si se alcanza, suma un aviso). |
| No admitidas | `BYHOUR`, `BYMINUTE`, `BYWEEKNO`, `BYYEARDAY`, HOURLY…: solo la primera instancia y un aviso. |
| `EXDATE` / `RDATE` | Pueden ser varias y con listas. Una EXDATE de solo fecha sobre una serie con hora quita ese día local. |
| `RECURRENCE-ID` | Sustituye la instancia, con hora, título y lugar nuevos. Una excepción sin maestro sale como evento suelto. |
| Cancelados | `STATUS:CANCELLED` en el maestro quita la serie entera (con sus excepciones). En una excepción, quita esa instancia. |
| Zonas | TZID IANA (vía `Intl`), `…Z` y hora flotante (se toma Guayaquil). Para una TZID no IANA (Outlook), el `VTIMEZONE` de un solo desfase. Las recurrencias se expanden en la hora local de la TZID, así que una reunión de las 9:00 de New York sigue a las 9:00 de New York cuando allí cambia el horario. |
| Todo el día | `VALUE=DATE`, con fin exclusivo. Sin `DTEND` dura 1 día; `DURATION` en días. |
| Texto | Se desdoblan las líneas plegadas, se interpretan los escapes `\n \, \; \\` y el HTML pasa a texto. Si falta el título, sale «(Sin título)». `VALARM` se ignora. |
| UTM libre/ocupado | Decisión de Joel (2026-11-11): la UTM usa su dirección iCal **pública**, que solo trae «Busy»/«Ocupado». Todo evento con ese título (en cualquier calendario), y todo evento **sin título** de la UTM, sale como **«Ocupado»**, sin lugar ni notas. En despacho y personal, un evento sin título sigue siendo «(Sin título)». |
| Rechazadas | Si existe `CORREO_<CAL>` (opcional), se ocultan las invitaciones con `PARTSTAT=DECLINED` para ese correo. |

**Caché del backend:**
- Guarda el .ics ya analizado de cada calendario durante **5 minutos**, en la memoria de la instancia caliente.
- No se usa la caché CDN de Vercel, porque la respuesta depende de la clave.

## 4. Comportamiento de la app (`src/data/fuente.js`, `src/data/contrato.js`)

- **Ventana pedida:** el mes mostrado ± 1 mes, del día 1 del mes anterior al último día del siguiente.
  - Se le suman los 3 días centrales y hoy si caben en 120 días.
  - Si no caben, se prueba con el mes ± 1 y los días centrales, después con la cuadrícula del mes y los días centrales, y por último solo con la cuadrícula.
- **Refresco:**
  - al abrir, siempre, aunque la caché en disco esté al día;
  - al volver a primer plano: el temporizador del host se pausa, así que un salto de más de 5 s entre fotogramas lo delata. Lo que el host canceló al salir se descarta sin contarlo como fallo;
  - al cambiar de mes: « », deslizar, Hoy o días que cruzan de mes (`refrescar()`);
  - cada `intervaloMin` (15) con la app activa.

  Siempre una sola petición en vuelo y al menos 10 s entre dos. Tras un fallo, espera creciente (60 s, 120 s…), salvo que haya un refresco forzado.
- **Caché en disco:** `globalThis.cacheCalendario` (host, §5) guarda la última sincronización. Al abrir sin conexión se ve lo guardado. Una caché dañada, o con ficticios, se ignora.
- **Pie:**

| Situación | Texto | Aviso de la izquierda |
|---|---|---|
| Sin `http` o sin configuración | «Sin red» / «Sin backend» | DATOS FICTICIOS… (modo de prueba) |
| Primera petición | «Sincronizando…» | «Calendarios reales — solo lectura» |
| Al día | «Sync 10:15» (o «Sync 8 nov»), más « · UTM sin actualizar» si hay `fallidos` | ídem |
| Fallo con caché | «Sin conexión, datos de 10:15», «Clave rechazada, datos de …», «Error del servidor, datos de …», «Sin respuesta, …», «Respuesta inválida, …» | ídem |
| Fallo sin caché | «Sin conexión, sin datos todavía» (calendario vacío, **sin ficticios**) | ídem |

- **Colores:** un color por calendario, con tres paletas de la 4h: UTM verde azulado, Despacho azul, Personal la de «personal». La leyenda está en el pie.
- **Ficticios:** en el modo de prueba, el calendario de cada ficticio se deduce de su categoría (clases → UTM; trabajo y audiencias → despacho; personal → personal).

## 5. Host (`nativo/ipad2-ios9/host.c`)

Ya existía (Fase 5 «red host»):
- `http.get/poll/cancel`, solo GET HTTPS a la URL base del archivo, TLS ≥ 1.2, sin redirecciones y con 512 KiB como máximo;
- `__CALENDARIO_BACKEND`, con el marcador en lugar de la clave.

Nuevo (Fase 5 «calendarios reales»):
- **a)** `globalThis.cacheCalendario = { leer() → texto|null, escribir(texto) → bool }`, en `/var/mobile/Library/Caches/dev.local.calendario-ipad2.eventos.json`. Archivo 600, `O_NOFOLLOW`, de 1 MiB como máximo, con escritura atómica (temporal y `rename`). Solo existe con configuración válida.
- **b)** Cabecera `x-vercel-protection-bypass` con el campo opcional `bypass` del archivo. Nunca llega al guest ni al status.
- **c)** Status: `http=absent|sin-config|config-invalida|pendiente|ok|error`, `http_ultima_sync=HH:MM` (hora local del iPad), `cache_disco=sin-archivo|ok|error` y `cache_disco_bytes`. Sin URL, clave, bypass ni cuerpo.

### 5.1 Archivo de configuración en el iPad (Joel)

`/var/mobile/Library/Preferences/dev.local.calendario-ipad2.backend.json`: fuera del bundle, del repo y del `.pocket`. Debe ser un archivo regular, del usuario `mobile`, con permisos **600** y de 4 KiB como máximo.

```json
{ "url": "https://<nombre>.vercel.app/api/calendario", "token": "<CLAVE_IPAD>", "intervaloMin": 15, "bypass": "<secreto «Protection Bypass for Automation», opcional>" }
```

```sh
scp backend.json mobile@<ipad>:/var/mobile/Library/Preferences/dev.local.calendario-ipad2.backend.json
ssh mobile@<ipad> 'chmod 600 /var/mobile/Library/Preferences/dev.local.calendario-ipad2.backend.json'
```

- El archivo se lee al arrancar la app: después de cambiarlo, hay que cerrarla y volver a abrirla.
- `backend.json` está en `.gitignore`.
- Para comprobarlo, en `pocketjs.status` deben aparecer `http=ok`, `http_ultima_sync=HH:MM` y `cache_disco=ok`.

## 6. TLS desde iOS 9.3.5 (medido el 2026-11-11 desde Windows, no desde el iPad)

| Eslabón | Certificado | Emisor | Vence |
|---|---|---|---|
| 0 | `CN=*.vercel.app` (RSA 2048) | Google Trust Services WR1 | 2027-01-29 |
| 1 | WR1 | GTS Root R1 | 2029-02-20 |
| 2 | GTS Root R1 (firma cruzada) | **GlobalSign Root CA**, en el almacén de iOS 9 | **2028-01-28** |

- **TLS 1.2:** acepta `ECDHE-RSA-AES128-GCM-SHA256` y `ECDHE-RSA-AES256-GCM-SHA384`, con curvas P-256 y P-384, que es lo que ofrece iOS 9.
- **Conclusión:** iOS 9 acepta el certificado. **Joel lo CONFIRMÓ en Safari del iPad el 2026-11-11 (G4).**
- **Riesgos:**
  - Vercel cambia de emisor al renovar, por ejemplo a Let's Encrypt, cuya raíz ISRG Root X1 no está en iOS 9;
  - la firma cruzada de GlobalSign caduca en 2028.

  Síntoma: `http=error`, `http_ultimo_status=0` y «Sin conexión, datos de HH:MM».
- **Alternativas:**
  - Joel instala la raíz correspondiente en el iPad como perfil;
  - anclaje en el host para el único origen (encargo aparte).

## 7. Qué hace Joel (Claude no hace ninguno de estos pasos)

**Google:**
- **G1 (resuelto, 2026-11-11).** La UTM usará su **dirección pública en formato iCal**: Configuración → tu calendario → «Integrar el calendario» → «Dirección pública en formato iCal». Solo funciona si el calendario está «disponible públicamente» con «Ver solo información de libre/ocupado». Trae solo «Busy»/«Ocupado», y la app lo muestra como «Ocupado».
- **G2.** Copiar la dirección **pública** de la UTM y la **secreta** del despacho y de la personal. Aunque la de la UTM es pública, también va solo en Vercel (`ICAL_UTM`). No pegarlas en el chat, en el repo ni en documentos.
- **G3.** Si una dirección se filtra, pulsar «Restablecer» en esa misma pantalla y actualizar la variable en Vercel.

**Vercel** (cuenta de Joel; solo *preview*, nunca `--prod` sin aprobación expresa):
- **V1.** `cd backend && npx vercel link`, para crear o elegir el proyecto con la raíz `backend/`.
- **V2.** En Settings → Environment Variables, tipo *Sensitive* y **solo Preview**:
  - `ICAL_UTM`, `ICAL_DESPACHO` y `ICAL_PERSONAL`;
  - `CLAVE_IPAD`, generada con `openssl rand -base64 33`;
  - opcionalmente, `CORREO_UTM`, `CORREO_DESPACHO` y `CORREO_PERSONAL`.
- **V3.** En Settings → Deployment Protection, generar «Protection Bypass for Automation» y ponerlo como `bypass` en el archivo del iPad.
- **V4.** `npx vercel deploy`, **sin** `--prod`. Después, `npx vercel alias set <url-del-preview> <nombre>.vercel.app` para tener una URL estable.
- **G4 (hecho, 2026-11-11).** TLS confirmado en Safari del iPad.

**Mac e iPad:**
- **M1.** Recompilar el host y el `.pocket` (cambió `host.c`), verificar e instalar.
- **M2.** Escribir el archivo de §5.1 y copiarlo con permisos 600.
- **M3.** Comprobar el status: `http=ok`, `http_ultima_sync` y `cache_disco=ok`.
- **M4.** Modo avión y volver a abrir: deben verse los datos con «Sin conexión, datos de HH:MM».

## 8. Archivos

- **Backend:**
  - `backend/api/calendario.js` y `backend/api/salud.js`;
  - `backend/lib/{ical,recurrencia,zonas,normalizar,manejador}.js`;
  - `backend/package.json`, `backend/vercel.json` y `backend/.vercelignore`;
  - `backend/google.js` (ruta B, en reserva).
- **App:**
  - `src/data/contrato.js` y `src/data/fuente.js`;
  - `src/core/eventos.js` (`calendarioDe`) y `src/core/es.js`;
  - `src/ui/tema.ts` (`CALENDARIOS_TEMA`) y `src/ui/escritorio.js`;
  - `app/calendario/app.tsx`.
- **Host:** `nativo/ipad2-ios9/host.c` y `host.c.patch`.
- **Pruebas:**
  - `tests/ical recurrentes.test.ts`, `tests/ical zonas y todo el dia.test.ts`;
  - `tests/backend calendarios.test.ts`, `tests/calendarios reales.test.ts`, `tests/fuente.test.ts`;
  - las fixtures v2 de `tests/fixtures/`.
