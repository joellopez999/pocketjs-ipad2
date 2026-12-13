# Calendario iPad 2 (PocketJS, iOS 9.3.5)

Calendario personal de solo lectura para un iPad 2 con jailbreak (iOS 9.3.5, ARMv7), hecho con PocketJS como app nativa, más un backend pequeño en Vercel que lee los calendarios por iCal.

Estado: versión N6c (3 columnas 30/40/30, cabecera N5 de 80 px con la fecha de hoy, paleta sobria con acento azul #2563EB, batería real). Rama de entrega: n6c-calendario.

## Qué hay en este repositorio

- Antigravity/: código de la app N6c. app/calendario (interfaz), src (modelo, datos, UI), nativo (host y runtime para iOS 9), perfiles, tests y herramientas de validación.
- Claude Code/: versión N4l a N5 de la app, más el backend calendario-ipad en Claude Code/backend (api/calendario.js, api/salud.js, lib/). Es un paquete Node sin dependencias, listo para Vercel.
- Comparacion/: evidencias, informes, pruebas y entregas por fase (N4b a N5), útiles para auditar cómo se llegó a cada versión.

## Cómo funciona

1. El backend (Vercel) descarga los calendarios iCal configurados, los normaliza (zonas horarias, recurrencias, todo el día) y responde un JSON de solo lectura. Los eventos de la UTM salen como "Ocupado".
2. El iPad llama al backend por HTTPS con una clave propia en la cabecera Authorization. La clave y la configuración viven en un archivo con permisos 600 en el iPad, fuera del paquete de la app.
3. Si no hay red, la app usa la copia en disco y, si no hay copia, datos ficticios.

## Variables de entorno del backend (solo nombres, nunca valores)

CLAVE_IPAD, ICAL_UTM, ICAL_DESPACHO, ICAL_PERSONAL. Se definen en el proyecto de Vercel, no en este repositorio.

## Seguridad: qué NO está aquí

No se versionan claves, direcciones iCal privadas, contraseñas de SSH del iPad, archivos .env, certificados ni llaves. Tampoco binarios (.ipa, .app, .tar, .zip), herramientas empaquetadas, copias de PocketJS ni respaldos; el .gitignore los excluye. Si encuentras un secreto en el historial, avisa y se rota.

## Compilar

La app nativa se compila en una Mac con el SDK de iOS 9.3 y se instala por SSH en el iPad con jailbreak. Los detalles y requisitos están en Claude Code/README.md, Antigravity/README.md y en Comparacion/Requisitos de compilacion Mac.txt.

## Relación con PocketJS

La app usa PocketJS (https://github.com/pocket-nexus/pocketjs). El aporte para soportar iPad 2 con iOS 9.3.5 se mantiene aparte y no forma parte de este repositorio.
