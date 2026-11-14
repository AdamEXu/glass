"use client";

import { Bell, Heart, House, type LucideIcon, Search, Star } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { GlassEffect, type GlassShape } from "@adamexu/glass";
import { type GlassAnimation, GlassEffectContainer, type GlassTransition } from "@adamexu/glass";
import { GlassProvider } from "@adamexu/glass";
import "@adamexu/glass/tabview/tabview.css";

/**
 * Web side of GlassDemo's container fixture (ContainerFixture.swift): the
 * same JSON scene, from `?scene=` (URL-encoded JSON), or set later with
 * `window.__setScene(scene)` (with `animate`, a morph).
 */
type Item = {
  id: string;
  shape?: "capsule" | "circle" | "rect";
  radius?: number;
  x: number;
  y: number;
  w: number;
  h: number;
  variant?: "regular" | "clear" | "identity";
  tint?: string;
  interactive?: number | boolean;
  union?: string;
  transition?: GlassTransition;
  label?: string;
  icon?: string;
  fg?: string;
};

type Scene = {
  scheme?: "light" | "dark";
  backdrop?: string;
  container?: boolean;
  spacing?: number;
  animate?: { spring?: [number, number]; named?: "smooth" | "bouncy" | "snappy" | "default"; linear?: number };
  tintAmount?: number;
  /** GlassEffectContainer's `draggable` (web only). */
  draggable?: boolean;
  items: Item[];
};

const ICONS: Record<string, LucideIcon> = { house: House, star: Star, heart: Heart, search: Search, bell: Bell };

declare global {
  interface Window {
    __setScene?: (scene: Scene) => void;
  }
}

function animationOf(scene: Scene): GlassAnimation | null {
  const a = scene.animate;
  if (!a) return null;
  if (a.spring) return { response: a.spring[0], dampingFraction: a.spring[1] };
  if (a.linear !== undefined) return { linear: a.linear };
  return a.named ?? "default";
}

export function ContainerFixture() {
  const params = useSearchParams();
  const [scene, setScene] = useState<Scene>(() => JSON.parse(params.get("scene") ?? '{"items":[]}'));
  useEffect(() => {
    window.__setScene = setScene;
    return () => void delete window.__setScene;
  }, []);
  const scheme = scene.scheme ?? "light";
  const backdrop = scene.backdrop ?? "stripes";
  const isColor = backdrop.startsWith("#");
  const items = scene.items.map((item) => {
    const shape: GlassShape =
      item.shape === "circle" ? { type: "circle" } : item.shape === "rect" ? { type: "rect", cornerRadius: item.radius ?? 16 } : { type: "capsule" };
    const Icon = item.icon ? ICONS[item.icon] : null;
    return (
      <GlassEffect
        key={item.id}
        id={item.id}
        union={item.union}
        transition={item.transition}
        glass={{ variant: item.variant, tint: item.tint, interactive: !!item.interactive }}
        shape={shape}
        width={item.w}
        height={item.h}
        style={{ position: "absolute", left: item.x, top: item.y }}
      >
        <span style={{ display: "flex", alignItems: "center", gap: 6, color: item.fg, fontFamily: "Inter", fontWeight: 600, fontSize: 17 }}>
          {Icon ? <Icon size={24} strokeWidth={2} /> : null}
          {item.label ? <span>{item.label}</span> : null}
        </span>
      </GlassEffect>
    );
  });
  return (
    <main style={{ position: "fixed", inset: 0, overflow: "hidden", background: isColor ? backdrop : "red", colorScheme: scheme }}>
      {isColor ? null : (
        // eslint-disable-next-line @next/next/no-img-element -- drawn 1:1, never resized
        <img alt="" src={`/backdrops/${backdrop}.png`} width={402} height={874} style={{ position: "absolute", left: 0, top: 0 }} />
      )}
      <GlassProvider scheme={scheme} tintAmount={scene.tintAmount}>
        {scene.container === false ? (
          <div style={{ position: "absolute", inset: 0 }}>{items}</div>
        ) : (
          <GlassEffectContainer draggable={scene.draggable} spacing={scene.spacing} animation={animationOf(scene)} style={{ position: "absolute", inset: 0 }}>
            {items}
          </GlassEffectContainer>
        )}
      </GlassProvider>
    </main>
  );
}
