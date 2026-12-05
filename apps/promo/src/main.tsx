import type { ComponentType } from "react";
import { createRoot } from "react-dom/client";
import type { Scene } from "./timeline";
import { scene as switchSlider, SwitchSlider } from "./scenes/switch-slider";

const scenes: Record<string, { component: ComponentType; scene: Scene }> = {
  "switch-slider": { component: SwitchSlider, scene: switchSlider },
};

const name = new URLSearchParams(location.search).get("scene") ?? "switch-slider";
const entry = scenes[name];
if (!entry) throw new Error(`promo: no scene "${name}" (${Object.keys(scenes).join(", ")})`);
window.__promoScene = entry.scene;
const Component = entry.component;
createRoot(document.getElementById("root")!).render(<Component />);
