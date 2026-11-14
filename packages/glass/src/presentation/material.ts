import { DEFAULT_TINT_AMOUNT, type GlassScheme, type Material, materialFor } from "../material";
import { panelGlass } from "../material/panel";

/** The glass alerts, dialogs and popovers are drawn in: Tint Amount 50% whatever the setting, as a panel. The 50% tables are always loaded. */
export const presentationMaterial = (scheme: GlassScheme): Material => panelGlass(materialFor("regular", scheme, DEFAULT_TINT_AMOUNT)!, scheme === "dark" ? 0 : 1.5 / 255);
