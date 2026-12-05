import { GlassProvider } from "@adamexu/glass";
import type { CSSProperties, ReactNode } from "react";
import { Backdrop } from "./Backdrop";

/** Scenes are laid out on a 1920-wide canvas; `u` turns its px into the viewport's (1 at 1920x1080, 0.25 at 480x270). */
export const u = (px: number) => px * (window.innerWidth / 1920);

/**
 * Enlarges a control by `scale` on the 1920 canvas. At the scene's magnification it is native (zoom 1); otherwise CSS zoom,
 * which suits only controls that read no geometry (the Switch's taps): the Slider mixes getBoundingClientRect's zoomed px
 * with its own and misses the touch. Never opacity, filter, mask or clip-path here: any of them is a backdrop root and the
 * glass would read nothing.
 */
export function Scaled({ scale, children, style }: { scale: number; children: ReactNode; style?: CSSProperties }) {
  const k = u(scale);
  return <div style={{ ...(Math.abs(k - 1) < 1e-6 ? {} : { zoom: k }), ...style }}>{children}</div>;
}

export function Stage({ children, scheme = "dark", seed }: { children: ReactNode; scheme?: "light" | "dark"; seed?: number }) {
  return (
    <GlassProvider scheme={scheme} idiom="phone">
      <main style={{ position: "fixed", inset: 0, overflow: "hidden", colorScheme: scheme }}>
        <Backdrop seed={seed} />
        <div style={{ position: "absolute", inset: 0 }}>{children}</div>
      </main>
    </GlassProvider>
  );
}
