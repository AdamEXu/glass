"use client";

import { GlassProvider, Slider } from "@adamexu/glass";
import { Volume, Volume2 } from "lucide-react";
import type { ReactNode } from "react";
import { log, useScene } from "./controlScene";

const ICONS = { volume: Volume, "volume-2": Volume2 };
const icon = (name: string) => {
  const Icon = ICONS[name as keyof typeof ICONS];
  return <Icon size={22} style={{ display: "block", flex: "none" }} />;
};

type Item = {
  id: string;
  x: number;
  y: number;
  width?: number;
  value?: number;
  min?: number;
  max?: number;
  step?: number;
  ticks?: number[];
  neutral?: number;
  tint?: string;
  disabled?: number | boolean;
  thumbHidden?: number | boolean;
  minLabel?: string;
  maxLabel?: string;
  minIcon?: string;
  maxIcon?: string;
  label?: string;
  current?: string;
};
type Scene = { scheme?: "light" | "dark"; backdrop?: string; items: Item[]; hideTrack?: boolean };

export function SliderFixture() {
  const [scene, version] = useScene<Scene>("__setSliderScene");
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
          const width = item.width ?? 300;
          const min: ReactNode = item.minIcon ? icon(item.minIcon) : item.minLabel;
          const max: ReactNode = item.maxIcon ? icon(item.maxIcon) : item.maxLabel;
          return (
            <div
              key={`${version}-${item.id}`}
              style={{ position: "absolute", left: Math.round((item.x - width / 2) * 3) / 3, top: Math.round((item.y - 15.5) * 3) / 3, width, display: "flex", alignItems: "center", gap: 8, fontFamily: "Inter, system-ui, sans-serif", fontSize: 17, lineHeight: "21px", color: scheme === "dark" ? "#fff" : "#000", userSelect: "none" }}
            >
              {min != null ? <span>{min}</span> : null}
              <Slider
                id={item.id}
                defaultValue={item.value ?? 0.5}
                min={item.min ?? 0}
                max={item.max ?? 1}
                step={item.step}
                ticks={item.ticks}
                neutralValue={item.neutral}
                tint={item.tint}
                disabled={!!Number(item.disabled ?? 0)}
                thumbHidden={!!Number(item.thumbHidden ?? 0)}
                aria-label={item.label ?? item.id}
                aria-valuetext={item.current}
                onValueCommit={(value) => log("__sliderLog", ["commit", item.id, value, performance.now()])}
                onValueChange={(value) => log("__sliderLog", ["value", item.id, value, performance.now()])}
                style={{ flex: "1 1 0", minWidth: 37 }}
              />
              {max != null ? <span>{max}</span> : null}
            </div>
          );
        })}
        {scene.hideTrack ? <style>{".glass-slider__track, .glass-slider__ticks { visibility: hidden; }"}</style> : null}
      </div>
    </GlassProvider>
  );
}
