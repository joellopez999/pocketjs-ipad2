import { defineHostConfig } from "../../upstream-pocketjs/framework/src/host-config.ts";
import hostContract from "../../hosts/ipad2-ios9-dev/pocket.host.json" with { type: "json" };

/**
 * Configuración de host para el perfil independiente `ipad2-ios9-dev`
 * (Apple iPad 2 ARMv7 32-bit, iOS 9.3.5 Build 13G36, 1024x768 @ densidad 1).
 *
 *Sigue la firma real de `defineHostConfig` de `upstream-pocketjs/framework/src/host-config.ts`
 * verificada frente a `upstream-pocketjs/programs/ipodtouch4/pocket.host.config.ts`.
 */
export const IPAD2_HOST_CONTRACT = hostContract;

export default defineHostConfig({
  host: "../../hosts/ipad2-ios9-dev/pocket.host.json"
});
