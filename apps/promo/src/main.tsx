import type { ComponentType } from "react";
import { createRoot } from "react-dom/client";
import type { Scene } from "./timeline";
import { scene as switchSlider, SwitchSlider } from "./scenes/switch-slider";
import { scene as s01, ColdOpen } from "./scenes/s01-cold-open";
import { scene as s04, SliderMacro } from "./scenes/s04-slider-macro";
import { scene as s05, ColorPickerShot } from "./scenes/s05-colorpicker";
import { scene as s08, DuoFold } from "./scenes/s08-duo-fold";

const scenes: Record<string, { component: ComponentType; scene: Scene }> = {
  "switch-slider": { component: SwitchSlider, scene: switchSlider },
  "s01-cold-open": { component: ColdOpen, scene: s01 },
  "s04-slider-macro": { component: SliderMacro, scene: s04 },
  "s05-colorpicker": { component: ColorPickerShot, scene: s05 },
  "s08-duo-fold": { component: DuoFold, scene: s08 },
};

const name = new URLSearchParams(location.search).get("scene") ?? "switch-slider";
const entry = scenes[name];
if (!entry) throw new Error(`promo: no scene "${name}" (${Object.keys(scenes).join(", ")})`);
window.__promoScene = entry.scene;
const Component = entry.component;
createRoot(document.getElementById("root")!).render(<Component />);
