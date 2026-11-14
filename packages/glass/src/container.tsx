"use client";

import type { CSSProperties, ReactNode } from "react";
import { GlassEffectContainer } from "./internal/container-impl";
import type { GlassAnimation } from "./motion/motion";

export type GlassContainerProps = {
  spacing?: number;
  animation?: GlassAnimation | null;
  draggable?: boolean;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
};

export function GlassContainer(props: GlassContainerProps) {
  return <GlassEffectContainer {...props} />;
}
