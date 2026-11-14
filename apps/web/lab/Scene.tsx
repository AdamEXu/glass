import type { CSSProperties, ReactNode } from "react";

const PALETTE = {
  light: { page: "#f4f1ea", ink: "#141414", shapes: ["#ff4f1f", "#1e5bff", "#ffc21a", "#13a36b"] },
  dark: { page: "#121214", ink: "#f4f1ea", shapes: ["#ff5b2e", "#3d73ff", "#f5b400", "#1fbf7f"] },
};

/** Oversized type and hard-edged colour, so refraction, frost and tint all show. */
export function Scene({ scheme, width = 402, height = 520, children, style }: { scheme: "light" | "dark"; width?: number; height?: number; children?: ReactNode; style?: CSSProperties }) {
  const p = PALETTE[scheme];
  return (
    <section data-scheme={scheme} style={{ position: "relative", width, height, overflow: "hidden", background: p.page, color: p.ink, colorScheme: scheme, flex: "none", ...style }}>
      <div aria-hidden="true" style={{ position: "absolute", inset: 0 }}>
        <div style={{ position: "absolute", left: -20, top: 40, width: 180, height: 180, borderRadius: "50%", background: p.shapes[0] }} />
        <div style={{ position: "absolute", right: -30, top: 150, width: 220, height: 90, background: p.shapes[1] }} />
        <div style={{ position: "absolute", left: 120, top: 300, width: 140, height: 140, background: p.shapes[2], transform: "rotate(18deg)" }} />
        <div style={{ position: "absolute", left: 0, right: 0, top: 455, height: 26, background: `repeating-linear-gradient(90deg, ${p.shapes[3]} 0 14px, transparent 14px 28px)` }} />
        <p style={{ position: "absolute", left: 12, top: 180, font: "800 92px/0.9 Inter, system-ui, sans-serif", letterSpacing: -4 }}>Read it through</p>
      </div>
      {children}
    </section>
  );
}
