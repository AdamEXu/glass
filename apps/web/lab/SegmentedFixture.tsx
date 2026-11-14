"use client";

import { GlassProvider, SegmentedControl } from "@adamexu/glass";
import { Moon, Star, Sun } from "lucide-react";
import { log, useScene } from "./controlScene";
import "./fonts-woff2.css";

const ICONS = { sun: Sun, moon: Moon, star: Star };

type Item = { id: string; x: number; y: number; width?: number; fixed?: number | boolean; labels?: string[]; icons?: string[]; iconSize?: number; selection?: number; tint?: string; disabled?: number | boolean; off?: number[]; size?: "mini" | "small" | "regular" | "large" | "extraLarge" };
type Scene = { scheme?: "light" | "dark"; backdrop?: string; items: Item[]; hideChrome?: boolean };

export function SegmentedFixture() {
  const [scene, version] = useScene<Scene>("__setSegmentedScene");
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
          const items = Array.from({ length: count }, (_, i) => {
            const Icon = ICONS[item.icons?.[i] as keyof typeof ICONS];
            return { value: String(i), label: item.labels?.[i] || undefined, icon: Icon ? <Icon size={item.iconSize ?? 17} /> : undefined, disabled: item.off?.includes(i), "aria-label": item.labels?.[i] || item.icons?.[i] };
          });
          return (
            <SegmentedControl
              key={`${version}-${item.id}`}
              id={item.id}
              items={items}
              defaultValue={String(item.selection ?? 0)}
              disabled={!!Number(item.disabled ?? 0)}
              hug={fixed}
              size={item.size}
              onValueChange={(value) => log("__segmentedLog", ["value", item.id, Number(value), performance.now()])}
              aria-label={item.id}
              style={
                fixed
                  ? { position: "absolute", left: item.x, top: Math.round((item.y - (height - 1) / 2) * 3) / 3, transform: "translateX(-50%)" }
                  : { position: "absolute", left: Math.round((item.x - width / 2) * 3) / 3, top: Math.round((item.y - (height - 1) / 2) * 3) / 3, width }
              }
            />
          );
        })}
        {scene.hideChrome ? <style>{".glass-segmented__track, .glass-segmented__labels, .glass-segmented__copy, .glass-segmented__fill { visibility: hidden; }"}</style> : null}
      </div>
    </GlassProvider>
  );
}
