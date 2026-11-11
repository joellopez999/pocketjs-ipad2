# (Sustituido) Adaptador PocketJS

En la primera ejecución este archivo explicaba por qué no había código PocketJS: el upstream no se podía leer.
En la segunda, Joel aprobó WebFetch, `git clone`, Bun portable y `bun install`, y el adaptador ya existe:

- App Solid: [`app/calendario/app.tsx`](../../app/calendario/app.tsx), [`main.tsx`](../../app/calendario/main.tsx),
  [`pocket.app.json`](../../app/calendario/pocket.app.json) y [`fonts.json`](../../app/calendario/fonts.json).
- El compilador real del upstream (commit `fddc5f3`) lo compila para `web-app`. Ver `Resultado.md`.
- Sigue pendiente el **host iPad** (`ipad2-dev`). Ver `docs/ADAPTACION_IPAD2.md` §2.

La escena con primitivas (`src/ui/escena.js`) ya solo la usa la demo web de `demo/index.html`. La app PocketJS
usa `src/ui/modelo.js`.
