"use client";

import { type ButtonHTMLAttributes, type PointerEvent, type ReactNode, useLayoutEffect, useMemo, useRef, useState } from "react";
import { parseColor, type Rgba } from "../engine/color";
import { spellInSrgb } from "../engine/colorSpace";
import { edgeDistance } from "../engine/shape";
import { GlassEffect, type GlassShape } from "../internal/primitive";
import { useGlassSettings, useIdiom } from "../internal/settings";
import { SrgbBlend, useFilterSpace } from "../internal/srgb";
import { releaseReach, withinReach } from "../motion/motion";
import { type BorderShape, type ButtonStyleName, ceilToPixel, COLORS, type ControlSize, cornerRadius, fontSize, ICON_GAP, iconSize, lineHeight, padding, PRESSED, rgb } from "./metrics";

export type ButtonVariant = ButtonStyleName;
export type ButtonSize = ControlSize;
export type ButtonShape = BorderShape;

export type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  shape?: ButtonShape;
  tint?: string;
  destructive?: boolean;
  /** Drawn at round(1.2 x the label's font size), before the label. */
  icon?: ReactNode;
  children?: ReactNode;
};

/**
 * iOS's system button styles, as a real `<button>`. The glass styles draw interactive glass (it scales, glows under the finger
 * and springs back); the others are flat fills that fade while pressed.
 */
export function Button({ variant = "glass", size = "regular", shape = "automatic", tint, destructive = false, icon, children, disabled = false, className, style: styleProp, onClick, type = "button", ...rest }: ButtonProps) {
  const { scheme } = useGlassSettings();
  const idiom = useIdiom();
  const colors = COLORS[scheme];
  const isGlass = variant === "glass" || variant === "glassProminent";
  const font = fontSize(variant, size);
  const scale = usePixelScale();
  const line = lineHeight(font, scale);
  const glyph = iconSize(font);
  const circle = shape === "circle";
  const hasTitle = children != null && children !== "" && children !== false;
  // Prominent and bordered buttons in a circle show only the icon.
  const iconOnly = !!icon && (!hasTitle || (circle && variant !== "glass" && variant !== "plain" && variant !== "borderless"));
  const showIcon = !!icon;
  const showTitle = !iconOnly && hasTitle;

  // The title's width, measured unscaled: the button may be drawn scaled while pressed.
  const measure = useRef<HTMLSpanElement>(null);
  const [titleWidth, setTitleWidth] = useState(0);
  useLayoutEffect(() => {
    const el = measure.current;
    if (!el) return;
    let live = true;
    const update = () => live && setTitleWidth(el.getBoundingClientRect().width);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    void document.fonts?.ready.then(update);
    return () => {
      live = false;
      observer.disconnect();
    };
  }, [children, font]);

  const [padX, padY] = padding(variant, size, shape);
  const contentWidth = (showIcon ? glyph : 0) + (showIcon && showTitle ? ICON_GAP : 0) + (showTitle ? ceilToPixel(titleWidth, scale) : 0);
  const contentHeight = Math.max(showIcon ? glyph : 0, showTitle ? line : 0);
  const width = snap(contentWidth + 2 * padX, scale);
  const height = snap(contentHeight + 2 * padY, scale);
  const radius = cornerRadius(shape, width, height);
  const shapeWidth = circle ? height : width;

  const tintColor = tint ? parseColor(tint) : null;
  const tintRgb = tintColor ? ([tintColor.r, tintColor.g, tintColor.b].map((v) => Math.round(v * 255)) as [number, number, number]) : null;
  const accent = destructive ? colors.red : (tintRgb ?? colors.accent);
  const pressed = usePressed(!isGlass, idiom);
  const look = resolveLook({ variant, scheme, disabled, accent, tinted: !!tintRgb, colors, pressed: pressed.down });
  // CSS blends translucent colours in the display's space: on a P3 display the fill and label blend in sRGB, as iOS does,
  // while anything is translucent, pressed, or still fading back from a press.
  const releasing = useReleasing(pressed.down);
  const labelColor = parseColor(look.label);
  const fillColor = look.fill ? parseColor(look.fill) : null;
  const translucent = (labelColor?.a ?? 1) < 1 || (fillColor?.a ?? 1) < 1;
  const p3 = useFilterSpace() === "p3";
  const blend = p3 && (translucent || (!isGlass && (pressed.down || releasing)));
  // On P3 the fade runs inside the blend; when it ends, colours switch spelling at rest, with no transition.
  const transition = p3 && !blend ? "none" : undefined;
  const spell = (css: string, parsed: Rgba | null) => (blend && parsed ? spellInSrgb(parsed) : css);

  const label = (
    <span className="glass-button__label" style={{ gap: ICON_GAP, fontSize: font, lineHeight: `${line}px`, color: spell(look.label, labelColor), transition }}>
      {showIcon ? (
        <span className="glass-button__icon" aria-hidden="true" style={{ width: glyph, height: glyph }}>
          {icon}
        </span>
      ) : null}
      {showTitle ? <span className="glass-button__title">{children}</span> : null}
    </span>
  );
  const measured = (
    <span ref={measure} aria-hidden="true" className="glass-button__measure" style={{ fontSize: font, lineHeight: `${line}px` }}>
      {children}
    </span>
  );
  const button = (
    <button
      {...rest}
      type={type}
      disabled={disabled}
      aria-label={rest["aria-label"] ?? (iconOnly && typeof children === "string" ? children : undefined)}
      className="glass-button__control"
      data-pressed={pressed.down || undefined}
      onClick={(event) => {
        // The outer span is the button's resting box: the glass inside it swells and leans. Keyboard clicks have no place.
        const box = event.currentTarget.closest(".glass-button")?.getBoundingClientRect();
        if (pressed.cancelled.current || (event.detail !== 0 && box && !withinReach(box, event.clientX, event.clientY, releaseReach(idiom)))) return void event.preventDefault();
        onClick?.(event);
      }}
      {...pressed.handlers(rest)}
      style={{ width, height, borderRadius: radius }}
    >
      {label}
    </button>
  );

  const outline = useOutline(shapeWidth, height, radius);
  return (
    <span className={`glass-button${className ? ` ${className}` : ""}`} data-variant={variant} data-scheme={scheme} data-disabled={disabled || undefined} style={{ width, height, ...styleProp }}>
      {measured}
      {isGlass ? (
        <GlassEffect glass={{ variant: "regular", tint: look.glassTint ?? undefined, interactive: !disabled }} shape={glassShape(shape, radius)} width={shapeWidth} height={height} className="glass-button__glass">
          <SrgbBlend active={blend}>{button}</SrgbBlend>
        </GlassEffect>
      ) : (
        <SrgbBlend active={blend} style={look.fill ? { left: (width - shapeWidth) / 2, width: shapeWidth, clipPath: outline } : undefined}>
          {look.fill ? (
            <span aria-hidden="true" className="glass-button__fill" style={{ left: (width - shapeWidth) / 2, width: shapeWidth, background: spell(look.fill, fillColor), clipPath: outline, transition }} />
          ) : null}
          {button}
        </SrgbBlend>
      )}
    </span>
  );
}

const snap = (v: number, scale: number) => Math.round(v * scale) / scale;

/** Whole device pixels per CSS px, as iOS's display scale. */
export function usePixelScale(): number {
  const [scale, setScale] = useState(3);
  useLayoutEffect(() => {
    const update = () => setScale(Math.max(1, Math.round(window.devicePixelRatio || 1)));
    update();
    const query = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return scale;
}

function glassShape(shape: BorderShape, radius: number): GlassShape {
  if (shape === "circle") return { type: "circle" };
  if (shape === "automatic" || shape === "capsule") return { type: "capsule" };
  return { type: "rect", cornerRadius: radius };
}

type Look = { label: string; fill: string | null; glassTint: string | null };

function resolveLook({
  variant,
  scheme,
  disabled,
  accent,
  tinted,
  colors,
  pressed,
}: {
  variant: ButtonStyleName;
  scheme: "light" | "dark";
  disabled: boolean;
  accent: [number, number, number];
  tinted: boolean;
  colors: (typeof COLORS)["light"];
  pressed: boolean;
}): Look {
  const light = scheme === "light";
  const p = pressed && !disabled;
  const toWhite = (c: [number, number, number], t: number): [number, number, number] => c.map((v) => Math.round(v + (255 - v) * t)) as [number, number, number];
  // Disabled labels on glass move the glass toward black (light) or white (dark).
  const vibrantDisabled = light ? `rgba(0, 0, 0, ${(colors.disabledOnGlass / 230).toFixed(3)})` : `rgb(${colors.disabledOnGlass}, ${colors.disabledOnGlass}, ${colors.disabledOnGlass})`;
  switch (variant) {
    case "glass":
      return { label: disabled ? vibrantDisabled : tinted ? rgb(accent) : rgb(colors.primary), fill: null, glassTint: null };
    case "glassProminent":
      return disabled ? { label: vibrantDisabled, fill: null, glassTint: DISABLED_PROMINENT_TINT[scheme] } : { label: "#fff", fill: null, glassTint: rgb(accent) };
    case "plain":
      return { label: rgb(colors.primary, disabled ? 0.5 : p ? PRESSED[scheme].plain : 1), fill: null, glassTint: null };
    case "borderless":
      return { label: disabled ? rgb(colors.disabledLabel, colors.disabledBare) : rgb(accent, p ? PRESSED[scheme].borderless : 1), fill: null, glassTint: null };
    case "bordered": {
      const [gray, alpha] = colors.borderedFill;
      const fillColor = tinted && !disabled ? accent : gray;
      const fillAlpha = tinted && !disabled ? colors.borderedTintAlpha : alpha;
      if (disabled) return { label: rgb(colors.disabledLabel, colors.disabledOnFill), fill: rgb(gray, alpha), glassTint: null };
      if (!p) return { label: rgb(accent), fill: rgb(fillColor, fillAlpha), glassTint: null };
      return light
        ? { label: rgb(accent, PRESSED.light.label), fill: rgb(fillColor, fillAlpha * PRESSED.light.fill), glassTint: null }
        : { label: rgb(toWhite(accent, PRESSED.dark.borderedLabelLighten)), fill: mixWhite(fillColor, fillAlpha, PRESSED.dark.borderedLighten), glassTint: null };
    }
    case "borderedProminent": {
      const [gray, alpha] = colors.borderedFill;
      if (disabled) return { label: rgb(colors.disabledLabel, colors.disabledOnFill), fill: rgb(gray, alpha), glassTint: null };
      if (!p) return { label: "#fff", fill: rgb(accent), glassTint: null };
      return light
        ? { label: `rgba(255, 255, 255, ${PRESSED.light.label})`, fill: rgb(accent, PRESSED.light.fill), glassTint: null }
        : { label: rgb(toWhite(accent, PRESSED.dark.prominentLabel)), fill: rgb(toWhite(accent, PRESSED.dark.prominentLighten)), glassTint: null };
    }
    default:
      return { label: rgb(accent), fill: null, glassTint: null };
  }
}

/** `color-mix(in srgb, rgba(color, alpha), white t)` as rgba, premultiplied as CSS mixes. */
function mixWhite(color: [number, number, number], alpha: number, t: number): string {
  const a = alpha * (1 - t) + t;
  return `rgba(${color.map((v) => ((v * alpha * (1 - t) + 255 * t) / a).toFixed(3)).join(", ")}, ${a.toFixed(4)})`;
}

/** True for the flat styles' fade back after a press (button.css: 0.08 + 0.25 s). */
function useReleasing(down: boolean): boolean {
  const [releasing, setReleasing] = useState(false);
  const was = useRef(down);
  useLayoutEffect(() => {
    if (was.current && !down) {
      setReleasing(true);
      const timer = setTimeout(() => setReleasing(false), 450);
      was.current = down;
      return () => clearTimeout(timer);
    }
    was.current = down;
  }, [down]);
  return releasing && !down;
}

/** Disabled glassProminent: the glass takes a gray tint instead of the accent. */
const DISABLED_PROMINENT_TINT = { light: "rgba(136, 136, 136, 0.36)", dark: "rgba(146, 146, 146, 0.21)" };

type Forwarded = Pick<ButtonHTMLAttributes<HTMLButtonElement>, "onPointerDown" | "onPointerMove" | "onPointerUp" | "onPointerCancel" | "onKeyDown" | "onKeyUp" | "onBlur">;

/**
 * The flat styles' pressed state (glass styles press through their glass), from pointer-down or Space / Enter to release. It
 * follows the pointer off the button: out of releaseReach of the resting box the pressed look goes and a release does
 * nothing; back in reach it returns.
 */
function usePressed(flat: boolean, idiom: "phone" | "pad") {
  const [down, setDown] = useState(false);
  const cancelled = useRef(false);
  const own = useMemo(
    () => ({
      onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
        if (event.button !== 0) return;
        cancelled.current = false;
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // Synthetic events have no pointer to capture.
        }
        setDown(true);
      },
      onPointerMove: (event: PointerEvent<HTMLButtonElement>) => {
        if (!flat || !(event.buttons & 1)) return;
        const box = event.currentTarget.closest(".glass-button")?.getBoundingClientRect();
        if (box) setDown(withinReach(box, event.clientX, event.clientY, releaseReach(idiom)));
      },
      onPointerUp: () => setDown(false),
      onPointerCancel: () => {
        cancelled.current = true;
        setDown(false);
      },
      onKeyDown: (event: { key: string; repeat: boolean }) => {
        if ((event.key === " " || event.key === "Enter") && !event.repeat) {
          cancelled.current = false;
          setDown(true);
        }
      },
      onKeyUp: () => setDown(false),
      onBlur: () => setDown(false),
    }),
    [flat, idiom],
  );
  const handlers = (theirs: Forwarded): Forwarded => ({
    onPointerDown: (event) => (own.onPointerDown(event), theirs.onPointerDown?.(event)),
    onPointerMove: (event) => (own.onPointerMove(event), theirs.onPointerMove?.(event)),
    onPointerUp: (event) => (own.onPointerUp(), theirs.onPointerUp?.(event)),
    onPointerCancel: (event) => (own.onPointerCancel(), theirs.onPointerCancel?.(event)),
    onKeyDown: (event) => (own.onKeyDown(event), theirs.onKeyDown?.(event)),
    onKeyUp: (event) => (own.onKeyUp(), theirs.onKeyUp?.(event)),
    onBlur: (event) => (own.onBlur(), theirs.onBlur?.(event)),
  });
  return { down, cancelled, handlers };
}

/** A continuous-corner outline as a CSS clip-path polygon, for flat fills. */
function useOutline(width: number, height: number, radius: number): string {
  return useMemo(() => {
    if (width <= 0 || height <= 0) return "none";
    const distance = edgeDistance({ halfWidth: width / 2, halfHeight: height / 2, radius, continuous: true });
    const points: string[] = [];
    // Each corner sampled along rays from its circle's center (convex: one crossing per ray).
    const r = Math.max(0.01, Math.min(radius, width / 2, height / 2));
    const corners: [number, number, number][] = [
      [width / 2 - r, height / 2 - r, 0],
      [-(width / 2 - r), height / 2 - r, 90],
      [-(width / 2 - r), -(height / 2 - r), 180],
      [width / 2 - r, -(height / 2 - r), 270],
    ];
    for (const [cx, cy, start] of corners) {
      for (let i = 0; i <= 32; i += 1) {
        const angle = ((start + (i / 32) * 90) * Math.PI) / 180;
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        let lo = 0;
        let hi = 2 * r + 2;
        for (let k = 0; k < 28; k += 1) {
          const mid = (lo + hi) / 2;
          if (distance(Math.abs(cx + dx * mid), Math.abs(cy + dy * mid)).distance < 0) lo = mid;
          else hi = mid;
        }
        points.push(`${(width / 2 + cx + dx * lo).toFixed(3)}px ${(height / 2 + cy + dy * lo).toFixed(3)}px`);
      }
    }
    return `polygon(${points.join(", ")})`;
  }, [width, height, radius]);
}
