"use client";

import { type HTMLAttributes, type ReactNode, type Ref, type RefObject, useCallback, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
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
  ref?: Ref<HTMLDivElement>;
  children?: ReactNode;
};

/** Glass that moves or scales every frame keeps fixed margins, so its maps are not rebuilt as it does. */
const MOVING_MARGIN = 12;

export function toPrimitiveShape(shape: GlassShapeProp): GlassShape {
  if (shape === "capsule") return { type: "capsule" };
  if (shape === "circle") return { type: "circle" };
  return { type: "rect", cornerRadius: shape.radius, style: shape.corners ?? "continuous" };
}

type Size = { width: number; height: number };

/** The border box as laid out, before transforms: a pressed glass is scaled, and ancestors may be. */
export function layoutSize(element: HTMLElement): Size {
  const style = getComputedStyle(element);
  const content = style.boxSizing !== "border-box";
  const sum = (...values: string[]) => values.reduce((total, value) => total + (parseFloat(value) || 0), 0);
  const width = parseFloat(style.width);
  const height = parseFloat(style.height);
  return {
    width: Number.isFinite(width) ? width + (content ? sum(style.paddingLeft, style.paddingRight, style.borderLeftWidth, style.borderRightWidth) : 0) : element.offsetWidth,
    height: Number.isFinite(height) ? height + (content ? sum(style.paddingTop, style.paddingBottom, style.borderTopWidth, style.borderBottomWidth) : 0) : element.offsetHeight,
  };
}

const sameSize = (a: Size | null, b: Size) => !!a && a.width === b.width && a.height === b.height;

/**
 * Without an explicit width or height, the element keeps its own layout and its measured size drives the glass. The first
 * measurement lands before the first client paint; later ones render synchronously in the observer's callback, so the
 * glass never draws a frame at a size its element no longer has.
 */
export function useGlassSize(element: RefObject<HTMLElement | null>, width: number | undefined, height: number | undefined): Size {
  const auto = width === undefined || height === undefined;
  const [measured, setMeasured] = useState<Size | null>(null);
  useLayoutEffect(() => {
    const target = element.current;
    if (!auto || !target) return;
    const update = (next: Size) => setMeasured((last) => (sameSize(last, next) ? last : next));
    update(layoutSize(target));
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const box = entries[entries.length - 1].borderBoxSize?.[0];
      const next = box ? { width: box.inlineSize, height: box.blockSize } : layoutSize(target);
      flushSync(() => update(next));
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [auto, element]);
  return { width: width ?? measured?.width ?? 0, height: height ?? measured?.height ?? 0 };
}

export function Glass({ variant = "regular", tint, interactive = false, shape = "capsule", width, height, moving = false, glassId, union, transition, id, ref, children, ...rest }: GlassProps) {
  const root = useRef<HTMLDivElement | null>(null);
  const size = useGlassSize(root, width, height);
  const auto = width === undefined || height === undefined;
  const setRoot = useCallback(
    (element: HTMLDivElement | null) => {
      root.current = element;
      if (typeof ref === "function") ref(element);
      else if (ref) ref.current = element;
    },
    [ref],
  );
  return (
    <GlassEffect
      {...rest}
      rootRef={setRoot}
      elementId={id}
      id={glassId}
      union={union}
      transition={transition}
      glass={{ variant, tint, interactive }}
      shape={toPrimitiveShape(shape)}
      width={size.width}
      height={size.height}
      autoWidth={width === undefined}
      autoHeight={height === undefined}
      settle={auto && !moving}
      margin={moving ? MOVING_MARGIN : undefined}
    >
      {children}
    </GlassEffect>
  );
}
