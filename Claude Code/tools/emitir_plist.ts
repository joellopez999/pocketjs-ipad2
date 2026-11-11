// Escribe el Info.plist del perfil ipad2-ios9-dev para validarlo con un parser independiente.
import { infoPlist } from "../perfiles/ipad2-ios9-dev/contrato.ts";
await Bun.write(process.argv[2]!, infoPlist({ id: "dev.local.calendario-ipad2", titulo: "Calendario (ficticio) · Año", version: "0.1.0", ejecutable: "PocketJSiPad2" }));
