"use client";

import type { CSSProperties, ReactNode } from "react";
import { GlassEffectContainer } from "./internal/container-impl";
import { useReducedMotion } from "./internal/media";
import { useGlassRender } from "./internal/settings";
import type { GlassAnimation } from "./motion/motion";

export type GlassContainerProps = {
  spacing?: number;
  animation?: GlassAnimation | null;
  draggable?: boolean;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
};

/** Outside Chromium its members draw as glass of their own (the fallback), and it only lays them out. */
export function GlassContainer({ animation, draggable = false, ...props }: GlassContainerProps) {
  const still = useReducedMotion();
  const live = useGlassRender() === "glass";
  return <GlassEffectContainer {...props} draggable={draggable && live} animation={still ? null : animation} still={still} />;
}
