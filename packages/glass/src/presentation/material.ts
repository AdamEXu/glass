import { DEFAULT_TINT_AMOUNT, type GlassScheme, type Material, materialFor } from "../material";
import { panelGlass } from "../material/panel";

/** The glass alerts, dialogs and popovers are drawn in: Tint Amount 50%, iOS's default, as a panel. */
export const presentationMaterial = (scheme: GlassScheme): Material => panelGlass(materialFor("regular", scheme, DEFAULT_TINT_AMOUNT), scheme === "dark" ? 0 : 1.5 / 255);
