import type { GlassScheme, Material } from "../material";
import { presentationMaterial } from "../presentation/material";

export const menuMaterial = (scheme: GlassScheme): Material => presentationMaterial(scheme);
