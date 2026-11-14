"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { GlassProvider } from "@adamexu/glass";
import { Toggle } from "@adamexu/glass";

/**
 * Web side of GlassDemo's switch fixture (SwitchFixture.swift): the same JSON scene, from `?scene=` (URL-encoded JSON),
 * or later `window.__setSwitchScene(scene)`. Toggles are centered on (x, y) as SwiftUI lays them out, 61 pt wide.
 */
type Item = { id: string; x: number; y: number; on?: number | boolean; disabled?: number | boolean; tint?: string; label?: string; width?: number };
type Scene = { scheme?: "light" | "dark"; backdrop?: string; items: Item[]; hideTrack?: boolean };

declare global {
  interface Window {
    __setSwitchScene?: (scene: Scene) => void;
  }
}

export function SwitchFixture() {
  const params = useSearchParams();
  const [scene, setScene] = useState<Scene>(() => JSON.parse(params.get("scene") ?? '{"items":[]}'));
  const [version, setVersion] = useState(0);
  useEffect(() => {
    window.__setSwitchScene = (next) => {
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
          background: backdrop.startsWith("#") ? backdrop : `url(/backdrops/${backdrop}.png) 0 0 / 402px 874px no-repeat`,
        }}
      >
        {scene.items.map((item) => {
          const width = item.width ?? 61;
          return (
            <Toggle
              key={`${version}-${item.id}`}
              id={item.id}
              defaultOn={!!Number(item.on ?? 0)}
              tint={item.tint}
              disabled={!!Number(item.disabled ?? 0)}
              style={{ position: "absolute", left: Math.round((item.x - width / 2) * 3) / 3, top: Math.round((item.y - 14) * 3) / 3, width: item.width }}
              aria-label={item.label ?? item.id}
            >
              {item.label}
            </Toggle>
          );
        })}
        {scene.hideTrack ? <style>{".glass-switch__track { visibility: hidden; }"}</style> : null}
      </div>
    </GlassProvider>
  );
}
