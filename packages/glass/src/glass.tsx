"use client";

import type { HTMLAttributes, ReactNode } from "react";
import { GlassEffect, type GlassShape } from "./internal/primitive";
import type { GlassTransition } from "./motion/motion";

export type GlassShapeProp = "capsule" | "circle" | { radius: number; corners?: "continuous" | "circular" };

export type GlassProps = Omit<HTMLAttributes<HTMLDivElement>, "children"> & {
  variant?: "regular" | "clear";
  tint?: string;
  interactive?: boolean;
  shape?: GlassShapeProp;
  width?: number;
  height?: number;
  moving?: boolean;
  glassId?: string;
  union?: string;
  transition?: GlassTransition;
  children?: ReactNode;
};

/** Glass that moves or scales every frame keeps fixed margins, so its maps are not rebuilt as it does. */
const MOVING_MARGIN = 12;

export function toPrimitiveShape(shape: GlassShapeProp): GlassShape {
  if (shape === "capsule") return { type: "capsule" };
  if (shape === "circle") return { type: "circle" };
  return { type: "rect", cornerRadius: shape.radius, style: shape.corners ?? "continuous" };
}

function useGlassSize(width: number | undefined, height: number | undefined): { width: number; height: number } | null {
  return width !== undefined && height !== undefined ? { width, height } : null;
}

export function Glass({ variant = "regular", tint, interactive = false, shape = "capsule", width, height, moving = false, glassId, union, transition, id, children, ...rest }: GlassProps) {
  const size = useGlassSize(width, height);
  if (!size) {
    return (
      <div id={id} {...rest}>
        {children}
      </div>
    );
  }
  return (
    <GlassEffect
      {...rest}
      elementId={id}
      id={glassId}
      union={union}
      transition={transition}
      glass={{ variant, tint, interactive }}
      shape={toPrimitiveShape(shape)}
      width={size.width}
      height={size.height}
      margin={moving ? MOVING_MARGIN : undefined}
    >
      {children}
    </GlassEffect>
  );
}
