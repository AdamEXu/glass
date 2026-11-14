"use client";

import { ArrowRight, Check, Download, Heart, type LucideIcon, Plus, Send, Share, Star, Trash2, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, type BorderShape, type ButtonRole, type ButtonStyleName, type ControlSize } from "@adamexu/glass";
import { GlassEffect } from "@adamexu/glass";
import { GlassProvider } from "@adamexu/glass";
import { flatBackdrop } from "./params";
import "@adamexu/glass/tabview/tabview.css";

/**
 * Web side of GlassDemo's buttons fixture (ButtonFixture.swift): the same JSON
 * scene, from `?scene=` (URL-encoded JSON), or later `window.__setButtonScene(scene)`.
 * Items are centered on (x, y). An item with `labelW` / `labelH` is a large
 * glass button with a fixed label frame (iOS) — here its glass, interactive.
 */
type Item = {
  id: string;
  x: number;
  y: number;
  style?: ButtonStyleName | "glassClear";
  size?: ControlSize;
  shape?: "automatic" | "capsule" | "circle" | "roundedRectangle" | "rect";
  radius?: number;
  label?: string;
  icon?: string;
  iconOnly?: number | boolean;
  role?: ButtonRole;
  disabled?: number | boolean;
  tint?: string;
  labelW?: number;
  labelH?: number;
};

type Scene = { scheme?: "light" | "dark"; backdrop?: string; tintAmount?: number; items: Item[] };

const ICONS: Record<string, LucideIcon> = {
  plus: Plus,
  "trash-2": Trash2,
  x: X,
  check: Check,
  share: Share,
  "arrow-right": ArrowRight,
  download: Download,
  send: Send,
  heart: Heart,
  star: Star,
};

declare global {
  interface Window {
    __setButtonScene?: (scene: Scene) => void;
  }
}

export function ButtonFixture() {
  const params = useSearchParams();
  const [scene, setScene] = useState<Scene>(() => JSON.parse(params.get("scene") ?? '{"items":[]}'));
  useEffect(() => {
    window.__setButtonScene = setScene;
    return () => void delete window.__setButtonScene;
  }, []);
  // The fixture's visible result of a tap (bottom left, as iOS's -touchTrace counter).
  const [fired, setFired] = useState(0);
  const scheme = scene.scheme ?? "light";
  const backdrop = scene.backdrop ?? "stripes";
  const flat = flatBackdrop(backdrop);
  const isColor = flat !== null;
  return (
    <GlassProvider scheme={scheme} tintAmount={scene.tintAmount}>
      <main style={{ position: "fixed", inset: 0, overflow: "hidden", background: flat ?? "red", colorScheme: scheme }}>
        {isColor ? null : (
          // eslint-disable-next-line @next/next/no-img-element -- a fixed 3x backdrop drawn 1:1, as on iOS
          <img alt="" src={`/backdrops/${backdrop}.png`} width={402} height={874} style={{ position: "absolute", left: 0, top: 0 }} />
        )}
        {scene.items.map((item) => {
          const shape: BorderShape =
            item.shape === "roundedRectangle" || item.shape === "rect" ? (item.radius !== undefined ? { roundedRectangle: item.radius } : "roundedRectangle") : (item.shape ?? "automatic");
          const at = { position: "absolute" as const, left: item.x, top: item.y, transform: "translate(-50%, -50%)" };
          if (item.labelW && item.labelH) {
            // The size's padding, as iOS lays it out around the fixed label frame.
            const [padX, padY] = item.size === "large" || item.size === "extraLarge" ? [20, 15] : item.size === "mini" || item.size === "small" ? [10, 5] : [12, 7];
            const w = item.labelW + padX * 2;
            const h = item.labelH + padY * 2;
            return (
              <div key={item.id} style={{ ...at, width: w, height: h }}>
                <GlassEffect
                  glass={{ interactive: true }}
                  shape={typeof shape === "object" ? { type: "rect", cornerRadius: shape.roundedRectangle } : { type: "capsule" }}
                  width={w}
                  height={h}
                />
              </div>
            );
          }
          const style = item.style === "glassClear" ? "glass" : item.style;
          return (
            <div key={item.id} style={{ ...at, display: "flex" }}>
              <Button
                buttonStyle={style ?? "glass"}
                glass={item.style === "glassClear" ? "clear" : "regular"}
                controlSize={item.size}
                borderShape={shape}
                role={item.role}
                tint={item.tint}
                disabled={!!item.disabled}
                icon={item.icon ? ICONS[item.icon] : undefined}
                onClick={() => setFired((n) => n + 1)}
                labelStyle={item.iconOnly ? "iconOnly" : "automatic"}
              >
                {item.label}
              </Button>
            </div>
          );
        })}
        <output data-fired={fired} style={{ position: "absolute", left: 8, bottom: 8, padding: "2px 4px", font: "15px monospace", color: "#fff", background: "#000" }}>{fired}</output>
      </main>
    </GlassProvider>
  );
}
