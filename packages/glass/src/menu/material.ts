import { type GlassScheme, type Material } from "../material";
import { presentationMaterial } from "../presentation/material";

/**
 * A menu's glass: the presentation glass. In dark its chroma once needed cutting to 0.8 (over middling colours the sim kept the small
 * channels up); that was chroma's gain falling with luma, which the dark material now carries itself (tools/tone).
 */
export const menuMaterial = (scheme: GlassScheme): Material => presentationMaterial(scheme);
