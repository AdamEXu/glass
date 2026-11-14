"use client";

import { Button, type ButtonShape, type ButtonSize, type ButtonVariant, Glass, GlassProvider } from "@adamexu/glass";
import { ArrowRight, Check, Download, Heart, type LucideIcon, Plus, Send, Share, Star, Trash2, X } from "lucide-react";
import { useState } from "react";
import { flatBackdrop, useScene } from "./controlScene";
import "./fonts-ttf.css";

type Item = {
  id: string;
  x: number;
  y: number;
  style?: ButtonVariant;
  size?: ButtonSize;
  shape?: "automatic" | "capsule" | "circle" | "rect";
  radius?: number;
  label?: string;
  icon?: string;
  iconOnly?: number | boolean;
  role?: "destructive";
  disabled?: number | boolean;
  tint?: string;
  labelW?: number;
  labelH?: number;
};

type Scene = { scheme?: "light" | "dark"; backdrop?: string; tintAmount?: number; items: Item[] };

const ICONS: Record<string, LucideIcon> = { plus: Plus, "trash-2": Trash2, x: X, check: Check, share: Share, "arrow-right": ArrowRight, download: Download, send: Send, heart: Heart, star: Star };

export function ButtonFixture() {
  const [scene] = useScene<Scene>("__setButtonScene");
  const [fired, setFired] = useState(0);
  const scheme = scene.scheme ?? "light";
  const backdrop = scene.backdrop ?? "stripes";
  const flat = flatBackdrop(backdrop);
  return (
    <GlassProvider scheme={scheme} tintAmount={scene.tintAmount}>
      <main style={{ position: "fixed", inset: 0, overflow: "hidden", background: flat ?? "red", colorScheme: scheme }}>
        {flat !== null ? null : (
          // eslint-disable-next-line @next/next/no-img-element
          <img alt="" src={`/backdrops/${backdrop}.png`} width={402} height={874} style={{ position: "absolute", left: 0, top: 0 }} />
        )}
        {scene.items.map((item) => {
          const shape: ButtonShape = item.shape === "rect" ? { radius: item.radius ?? 0 } : (item.shape ?? "automatic");
          const at = { position: "absolute" as const, left: item.x, top: item.y, transform: "translate(-50%, -50%)" };
          if (item.labelW && item.labelH) {
            const [padX, padY] = item.size === "large" || item.size === "extraLarge" ? [20, 15] : item.size === "mini" || item.size === "small" ? [10, 5] : [12, 7];
            const w = item.labelW + padX * 2;
            const h = item.labelH + padY * 2;
            return (
              <div key={item.id} style={{ ...at, width: w, height: h }}>
                <Glass interactive shape={typeof shape === "object" ? shape : "capsule"} width={w} height={h} />
              </div>
            );
          }
          const Icon = item.icon ? ICONS[item.icon] : undefined;
          return (
            <div key={item.id} style={{ ...at, display: "flex" }}>
              <Button
                variant={item.style ?? "glass"}
                size={item.size}
                shape={shape}
                destructive={item.role === "destructive"}
                tint={item.tint}
                disabled={!!item.disabled}
                icon={Icon ? <Icon /> : undefined}
                aria-label={item.iconOnly ? item.label : undefined}
                onClick={() => setFired((n) => n + 1)}
              >
                {item.iconOnly ? undefined : item.label}
              </Button>
            </div>
          );
        })}
        <output data-fired={fired} style={{ position: "absolute", left: 8, bottom: 8, padding: "2px 4px", font: "15px monospace", color: "#fff", background: "#000" }}>
          {fired}
        </output>
      </main>
    </GlassProvider>
  );
}
