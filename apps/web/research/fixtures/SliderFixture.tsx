"use client";

import { Volume, Volume2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { GlassProvider } from "@adamexu/glass";
import { Slider } from "@adamexu/glass";

/**
 * Web side of GlassDemo's slider fixture (SliderFixture.swift): the same JSON scene, from `?scene=` (URL-encoded JSON), or later
 * `window.__setSliderScene(scene)`. Sliders are centered on (x, y) as SwiftUI lays them out, snapped to the device's pixels.
 */
const ICONS = { volume: Volume, "volume-2": Volume2 };
const icon = (name: string) => {
  const Icon = ICONS[name as keyof typeof ICONS];
  return <Icon size={22} className="glass-slider__icon" />;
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
  enabledLow?: number;
  enabledHigh?: number;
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

declare global {
  interface Window {
    __setSliderScene?: (scene: Scene) => void;
    __sliderLog?: unknown[];
  }
}

export function SliderFixture() {
  const params = useSearchParams();
  const [scene, setScene] = useState<Scene>(() => JSON.parse(params.get("scene") ?? '{"items":[]}'));
  const [version, setVersion] = useState(0);
  useEffect(() => {
    window.__setSliderScene = (next) => {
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
          const width = item.width ?? 300;
          return (
            <Slider
              key={`${version}-${item.id}`}
              id={item.id}
              defaultValue={item.value ?? 0.5}
              in={[item.min ?? 0, item.max ?? 1]}
              step={item.step}
              ticks={item.ticks}
              neutralValue={item.neutral}
              enabledBounds={item.enabledLow !== undefined && item.enabledHigh !== undefined ? [item.enabledLow, item.enabledHigh] : undefined}
              tint={item.tint}
              disabled={!!Number(item.disabled ?? 0)}
              thumbHidden={!!Number(item.thumbHidden ?? 0)}
              minimumValueLabel={item.minIcon ? icon(item.minIcon) : item.minLabel}
              maximumValueLabel={item.maxIcon ? icon(item.maxIcon) : item.maxLabel}
              label={item.label}
              currentValueLabel={item.current}
              onEditingChanged={(editing) => (window.__sliderLog ??= []).push(["editing", item.id, editing, performance.now()])}
              onChange={(value) => (window.__sliderLog ??= []).push(["value", item.id, value, performance.now()])}
              aria-label={item.label ?? item.id}
              style={{ position: "absolute", left: Math.round((item.x - width / 2) * 3) / 3, top: Math.round((item.y - 15.5) * 3) / 3, width }}
            />
          );
        })}
        {scene.hideTrack ? <style>{".glass-slider__track, .glass-slider__ticks { visibility: hidden; }"}</style> : null}
      </div>
    </GlassProvider>
  );
}
