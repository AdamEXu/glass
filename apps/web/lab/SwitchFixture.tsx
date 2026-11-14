"use client";

import { GlassProvider, Switch } from "@adamexu/glass";
import { useScene } from "./controlScene";

type Item = { id: string; x: number; y: number; on?: number | boolean; disabled?: number | boolean; tint?: string; label?: string; width?: number };
type Scene = { scheme?: "light" | "dark"; backdrop?: string; items: Item[]; hideTrack?: boolean };

export function SwitchFixture() {
  const [scene, version] = useScene<Scene>("__setSwitchScene");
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
        {scene.items.map((item) => (
          <Switch
            key={`${version}-${item.id}`}
            id={item.id}
            defaultChecked={!!Number(item.on ?? 0)}
            tint={item.tint}
            disabled={!!Number(item.disabled ?? 0)}
            style={{ position: "absolute", left: Math.round((item.x - 61 / 2) * 3) / 3, top: Math.round((item.y - 14) * 3) / 3 }}
            aria-label={item.label ?? item.id}
          />
        ))}
        {scene.hideTrack ? <style>{".glass-switch__track { visibility: hidden; }"}</style> : null}
      </div>
    </GlassProvider>
  );
}
