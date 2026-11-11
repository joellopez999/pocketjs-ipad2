# (Sustituido) Propuesta `ipad2-dev`

`pocket.host.json` en esta carpeta es la propuesta de la segunda ejecución y se conserva sin cambios como histórico.
La sustituye el perfil independiente **`perfiles/ipad2-ios9-dev/`**. Diferencias:

- El id pasa de `ipad2-dev` a `ipad2-ios9-dev`, con iOS 9.3.5 explícito.
- Las capacidades, el viewport `[1024,768]` @1 y el panel `[768,1024]` son iguales.
- El perfil nuevo trae el contrato ejecutable (`contrato.ts`), los requisitos de toolchain sin hashes inventados
  (`toolchain-requisitos.json`), su validador (`manifiesto.ts`) y pruebas (`tests/perfil-ipad2-ios9.test.ts`).
