"use client";

import { type CSSProperties, type MouseEvent, type ReactNode, useRef } from "react";
import { useGlassSettings } from "../GlassProvider";
import { CONTROL_COLORS } from "./metrics";
import "./controls.css";

export type LinkProps = {
  /** SwiftUI's `destination:`. */
  destination: string;
  /** The title, or a `Label`. Draws in the tint. */
  children?: ReactNode;
  /** `.tint(_:)`. */
  tint?: string;
  /** `.disabled(_:)`: the label's color at a quarter. */
  disabled?: boolean;
  /** `.environment(\.openURL, ...)`: return true when you've handled it. By default a new tab opens. */
  openURL?: (url: string) => boolean | void;
  className?: string;
  style?: CSSProperties;
};

export const openLink = (destination: string, openURL?: LinkProps["openURL"]) => {
  if (openURL?.(destination)) return;
  window.open(destination, "_blank", "noopener");
};

/** SwiftUI's `Link`. In a List's row it's the row that takes the press (ui/list/List.tsx); alone, it dims while held and opens on release. */
export function Link({ destination, children, tint, disabled = false, openURL, className, style }: LinkProps) {
  const { scheme } = useGlassSettings();
  const colors = CONTROL_COLORS[scheme];
  const ref = useRef<HTMLAnchorElement>(null);
  // As a borderless Button: dims a moment after the touch, fades back on release.
  const press = (on: boolean) => {
    if (!ref.current || disabled) return;
    if (on) ref.current.dataset.pressed = "";
    else delete ref.current.dataset.pressed;
  };
  const click = (e: MouseEvent) => {
    e.preventDefault();
    if (!disabled) openLink(destination, openURL);
  };
  return (
    <a ref={ref} className={`glass-link${className ? ` ${className}` : ""}`} href={disabled ? undefined : destination} target="_blank" rel="noopener" aria-disabled={disabled || undefined} onClick={click} onPointerDown={() => press(true)} onPointerUp={() => press(false)} onPointerCancel={() => press(false)} onPointerLeave={() => press(false)} style={{ color: disabled ? colors.linkDisabled : (tint ?? colors.accent), ["--link-pressed" as string]: scheme === "light" ? 0.2 : 0.4, ...style }} draggable={false}>
      {children}
    </a>
  );
}
