"use client";

import { Moon, Star, Sun } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { GlassProvider } from "@adamexu/glass";
import { SegmentedPicker } from "@adamexu/glass";

/**
 * Web side of GlassDemo's segmented fixture (SegmentedFixture.swift): the same JSON scene, from `?scene=` (URL-encoded JSON), or later
 * `window.__setSegmentedScene(scene)`. Controls are centered on (x, y) as SwiftUI lays them out, snapped to the device's pixels.
 */
const ICONS = { sun: Sun, moon: Moon, star: Star };

type Item = { id: string; x: number; y: number; width?: number; fixed?: number | boolean; labels?: string[]; icons?: string[]; iconSize?: number; selection?: number; tint?: string; disabled?: number | boolean; off?: number[]; size?: "mini" | "small" | "regular" | "large" | "extraLarge" };
type Scene = { scheme?: "light" | "dark"; backdrop?: string; items: Item[]; hideChrome?: boolean };

declare global {
  interface Window {
    __setSegmentedScene?: (scene: Scene) => void;
    __segmentedLog?: unknown[];
  }
}

export function SegmentedFixture() {
  const params = useSearchParams();
  const [scene, setScene] = useState<Scene>(() => JSON.parse(params.get("scene") ?? '{"items":[]}'));
  const [version, setVersion] = useState(0);
  useEffect(() => {
    window.__setSegmentedScene = (next) => {
      setScene(next);
      setVersion((v) => v + 1);
    };
  }, []);
  const backdrop = scene.backdrop ?? "#FFFFFF";
  const scheme = scene.scheme ?? "light";
  return (
    <GlassProvider scheme={scheme}>
      <div
        style={{
          position: "fixed",
          inset: 0,
          overflow: "hidden",
          fontFamily: "Inter, sans-serif",
          background: backdrop.startsWith("#") ? backdrop : `url(/backdrops/${backdrop}.png) 0 0 / ${backdrop.endsWith("-wide") ? "1032px 1376px" : "402px 874px"} no-repeat`,
        }}
      >
        {scene.items.map((item) => {
          const count = Math.max(item.labels?.length ?? 0, item.icons?.length ?? 0) || 3;
          const fixed = !!Number(item.fixed ?? 0);
          const width = item.width ?? 354;
          const height = item.size === "large" || item.size === "extraLarge" ? 49 : 32;
          const segments = Array.from({ length: count }, (_, i) => {
            const Icon = ICONS[item.icons?.[i] as keyof typeof ICONS];
            return { value: i, label: item.labels?.[i] || undefined, icon: Icon ? <Icon size={item.iconSize ?? 17} className="glass-segmented__icon" /> : undefined, disabled: item.off?.includes(i), "aria-label": item.labels?.[i] || item.icons?.[i] };
          });
          return (
            <SegmentedPicker
              key={`${version}-${item.id}`}
              id={item.id}
              segments={segments}
              defaultSelection={item.selection ?? 0}
              tint={item.tint}
              disabled={!!Number(item.disabled ?? 0)}
              fixed={!!Number(item.fixed ?? 0)}
              controlSize={item.size}
              onChange={(value) => (window.__segmentedLog ??= []).push(["value", item.id, value, performance.now()])}
              aria-label={item.id}
              style={fixed ? { position: "absolute", left: item.x, top: Math.round((item.y - (height - 1) / 2) * 3) / 3, transform: "translateX(-50%)" } : { position: "absolute", left: Math.round((item.x - width / 2) * 3) / 3, top: Math.round((item.y - (height - 1) / 2) * 3) / 3, width }}
            />
          );
        })}
        {scene.hideChrome ? <style>{".glass-segmented__track, .glass-segmented__labels, .glass-segmented__copy, .glass-segmented__fill { visibility: hidden; }"}</style> : null}
      </div>
    </GlassProvider>
  );
}
