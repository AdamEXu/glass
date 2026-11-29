"use client";

import {
  type ButtonHTMLAttributes,
  type ComponentType,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { releaseReach, withinReach } from "../container/motion";
import { spellInSrgb } from "../engine/colorSpace";
import { GlassEffect, type GlassShape } from "../GlassEffect";
import { useGlassSettings } from "../GlassProvider";
import { parseColor, type Rgba } from "../engine/color";
import { edgeDistance } from "../engine/shape";
import {
  type BorderShape,
  type ButtonRole,
  type ButtonStyleName,
  COLORS,
  type ControlSize,
  cornerRadius,
  fontSize,
  ceilToPixel,
  ICON_GAP,
  iconSize,
  lineHeight,
  padding,
  PRESSED,
  rgb,
} from "./metrics";
import { nearGray, NeutralBackdrop, SrgbBlend, useFilterSpace } from "../SrgbFilter";
import "./button.css";

export type { BorderShape, ButtonRole, ButtonStyleName, ControlSize } from "./metrics";

type IconComponent = ComponentType<{ size?: number | string; strokeWidth?: number | string; absoluteStrokeWidth?: boolean; "aria-hidden"?: boolean }>;

export type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "style" | "children" | "role"> & {
  /** SwiftUI `.buttonStyle(_:)`. `automatic` is `borderless` here, as outside lists and toolbars on iOS. */
  buttonStyle?: ButtonStyleName;
  /** `.buttonStyle(.glass(.clear))`: the glass style's variant. */
  glass?: "regular" | "clear";
  /** SwiftUI `.controlSize(_:)`. */
  controlSize?: ControlSize;
  /** SwiftUI `.buttonBorderShape(_:)`; `{ roundedRectangle: r }` is `.roundedRectangle(radius: r)`. */
  borderShape?: BorderShape;
  /** SwiftUI `Button(role:)`. */
  role?: ButtonRole;
  /** SwiftUI `.tint(_:)`: any CSS color. */
  tint?: string;
  /** A Lucide icon (component), drawn as the Label's icon. */
  icon?: IconComponent;
  /** SwiftUI `.labelStyle(_:)` for a title and icon. */
  labelStyle?: "automatic" | "titleAndIcon" | "titleOnly" | "iconOnly";
  /** `.font(...)` on the button or above it, in pt: the label's size whatever the control size (padding keeps to the control size). */
  font?: number;
  /** The title (SwiftUI's label text). */
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
};

/**
 * Replica of SwiftUI's `Button` in iOS 27.2's system styles, as a real
 * `<button>` (keyboard activation, focus ring). Glass styles draw their glass
 * with `GlassEffect` (interactive: it scales, glows under the finger and
 * springs back); the others are flat fills that fade while pressed.
 */
export function Button({
  buttonStyle = "automatic",
  glass: glassVariant = "regular",
  controlSize = "regular",
  borderShape = "automatic",
  role,
  tint,
  icon: Icon,
  labelStyle = "automatic",
  font: fontProp,
  children,
  disabled = false,
  className,
  style: styleProp,
  onClick,
  type = "button",
  ...rest
}: ButtonProps) {
  const { scheme, idiom } = useGlassSettings();
  const colors = COLORS[scheme];
  const style: ButtonStyleName = buttonStyle === "automatic" ? "borderless" : buttonStyle;
  const isGlass = style === "glass" || style === "glassProminent";
  const font = fontProp ?? fontSize(style, controlSize);
  const scale = usePixelScale();
  const line = lineHeight(font, scale);
  const glyph = iconSize(font);
  const circle = borderShape === "circle";
  // Prominent and bordered buttons in a circle show only a Label's icon.
  const iconOnly = !!Icon && (labelStyle === "iconOnly" || (circle && style !== "glass" && style !== "plain" && style !== "borderless"));
  const showIcon = !!Icon && labelStyle !== "titleOnly";
  const showTitle = !iconOnly && children != null && children !== "";

  // The title's width, measured unscaled (the button may be drawn scaled when pressed).
  const measure = useRef<HTMLSpanElement>(null);
  const [titleWidth, setTitleWidth] = useState(0);
  useLayoutEffect(() => {
    const el = measure.current;
    if (!el) return;
    const update = () => setTitleWidth(el.getBoundingClientRect().width);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    void document.fonts?.ready.then(update);
    return () => observer.disconnect();
  }, [children, font]);

  const [padX, padY] = padding(style, controlSize, borderShape);
  const contentWidth = (showIcon ? glyph : 0) + (showIcon && showTitle ? ICON_GAP : 0) + (showTitle ? ceilToPixel(titleWidth, scale) : 0);
  const contentHeight = Math.max(showIcon ? glyph : 0, showTitle ? line : 0);
  const width = snap(contentWidth + 2 * padX, scale);
  const height = snap(contentHeight + 2 * padY, scale);
  const radius = cornerRadius(borderShape, width, height);
  const shapeWidth = circle ? height : width;

  // Colors.
  const tintColor = tint ? parseColor(tint) : null;
  const tintRgb: [number, number, number] | null = tintColor ? [tintColor.r, tintColor.g, tintColor.b].map((v) => Math.round(v * 255)) as [number, number, number] : null;
  const accent = role === "destructive" ? colors.red : (tintRgb ?? colors.accent);
  const pressed = usePressed(!isGlass, idiom);
  const look = resolveLook({ style, scheme, disabled, accent, tinted: !!tintRgb, colors, pressed: pressed.down });
  // Translucent colors blend in P3 on a P3 display (engine/colorSpace.ts): there the fill and label are
  // blended in sRGB like iOS while anything is translucent, pressed, or still fading back from a press.
  const releasing = useReleasing(pressed.down);
  const labelColor = parseColor(look.label);
  const fillColor = look.fill ? parseColor(look.fill) : null;
  const translucent = (labelColor?.a ?? 1) < 1 || (fillColor?.a ?? 1) < 1;
  const p3 = useFilterSpace() === "p3";
  const onNeutral = useContext(NeutralBackdrop);
  const sameInP3 = !isGlass && onNeutral && (!labelColor || nearGray(labelColor)) && (!fillColor || nearGray(fillColor));
  const blend = p3 && !sameInP3 && (translucent || (!isGlass && (pressed.down || releasing)));
  // On P3 the fade runs inside the blend; when it ends, colors switch spelling at rest, with no transition.
  const transition = p3 && !blend && !sameInP3 ? "none" : undefined;
  const spell = (css: string, parsed: Rgba | null) => (blend && parsed ? spellInSrgb(parsed) : css);

  const label = (
    <span className="glass-button__label" style={{ gap: ICON_GAP, fontSize: font, lineHeight: `${line}px`, color: spell(look.label, labelColor), transition }}>
      {showIcon && Icon ? (
        <span className="glass-button__icon" style={{ width: glyph, height: glyph }}>
          <Icon size={glyph} aria-hidden />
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
      aria-label={iconOnly && typeof children === "string" ? children : rest["aria-label"]}
      className="glass-button__control"
      data-pressed={pressed.down || undefined}
      onClick={(event) => {
        // (Keyboard clicks have no place. The outer span is the button's layout box: glass inside it swells and leans.)
        const rest = event.currentTarget.closest(".glass-button")?.getBoundingClientRect();
        if (pressed.cancelled.current || (event.detail !== 0 && rest && !withinReach(rest, event.clientX, event.clientY, releaseReach(idiom)))) return void event.preventDefault();
        onClick?.(event);
      }}
      {...pressed.handlers}
      style={{ width, height, borderRadius: radius }}
    >
      {label}
    </button>
  );

  const outline = !isGlass && look.fill ? outlineFor(shapeWidth, height, radius) : "none";
  return (
    <span
      className={`glass-button${className ? ` ${className}` : ""}`}
      data-style={style}
      data-scheme={scheme}
      data-disabled={disabled || undefined}
      style={{ width, height, ...styleProp }}
    >
      {measured}
      {isGlass ? (
        <GlassEffect
          glass={{ variant: style === "glass" ? glassVariant : "regular", tint: look.glassTint ?? undefined, interactive: !disabled }}
          shape={glassShape(borderShape, radius)}
          width={shapeWidth}
          height={height}
          className="glass-button__glass"
        >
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

/** Lengths on the device pixel grid (SwiftUI rounds frames to pixels). */
const snap = (v: number, scale: number) => Math.round(v * scale) / scale;

/** Device pixels per CSS px, whole (SwiftUI's display scale: 3 on iPhone, 2 on iPad). */
let pixelScaleQuery: MediaQueryList | null = null;
const pixelScaleListeners = new Set<() => void>();

const pixelScale = () => (typeof window === "undefined" ? 3 : Math.max(1, Math.round(window.devicePixelRatio || 1)));

const registerPixelScale = () => {
  pixelScaleQuery?.removeEventListener("change", registerPixelScale);
  pixelScaleQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
  pixelScaleQuery.addEventListener("change", registerPixelScale);
  pixelScaleListeners.forEach((listener) => listener());
};

const subscribePixelScale = (listener: () => void) => {
  pixelScaleQuery ??= (() => {
    const query = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    query.addEventListener("change", registerPixelScale);
    return query;
  })();
  pixelScaleListeners.add(listener);
  return () => {
    pixelScaleListeners.delete(listener);
  };
};

export function usePixelScale(): number {
  return useSyncExternalStore(subscribePixelScale, pixelScale, () => 3);
}

function glassShape(shape: BorderShape, radius: number): GlassShape {
  if (shape === "circle") return { type: "circle" };
  if (shape === "automatic" || shape === "capsule") return { type: "capsule" };
  return { type: "rect", cornerRadius: radius };
}

type Look = { label: string; fill: string | null; glassTint: string | null };

/** Label and fill colors of a style in a state (ui/button/metrics.ts). */
function resolveLook({
  style,
  scheme,
  disabled,
  accent,
  tinted,
  colors,
  pressed,
}: {
  style: ButtonStyleName;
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
  // Disabled labels on glass move the glass toward black (light) or white (dark): vibrant tertiary label.
  const vibrantDisabled = light ? `rgba(0, 0, 0, ${(colors.disabledOnGlass / 230).toFixed(3)})` : `rgb(${colors.disabledOnGlass}, ${colors.disabledOnGlass}, ${colors.disabledOnGlass})`;
  switch (style) {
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

/** CSS `color-mix(in srgb, rgba(color, alpha), white t)`, as rgba (premultiplied, as CSS mixes). */
function mixWhite(color: [number, number, number], alpha: number, t: number): string {
  const a = alpha * (1 - t) + t;
  return `rgba(${color.map((v) => ((v * alpha * (1 - t) + 255 * t) / a).toFixed(3)).join(", ")}, ${a.toFixed(4)})`;
}

/** True for a while after `down` turns false: the flat styles' fade back (button.css, 0.08 + 0.25 s). */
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

/** Disabled `.glassProminent`: the glass takes a gray tint instead of the accent (solved from flat captures). */
const DISABLED_PROMINENT_TINT = { light: "rgba(136, 136, 136, 0.36)", dark: "rgba(146, 146, 146, 0.21)" };

/**
 * Pressed state of the flat styles (glass styles press through GlassEffect):
 * down from pointer-down (or Space / Enter) to release. The press follows the
 * pointer off the button, and a release out of reach of its resting box
 * (releaseReach) doesn't act: back in reach, it does again. A flat style's pressed look goes and comes back at that line (filmed, tools/stretch/flat.py); glass keeps its own.
 */
function usePressed(flat: boolean, idiom: "auto" | "phone" | "pad" | "duo") {
  const [down, setDown] = useState(false);
  const cancelled = useRef(false);
  const handlers = useMemo(
    () => ({
      onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
        if (event.button !== 0) return;
        cancelled.current = false;
        event.currentTarget.setPointerCapture?.(event.pointerId);
        setDown(true);
      },
      onPointerMove: (event: PointerEvent<HTMLButtonElement>) => {
        if (!flat || !(event.buttons & 1)) return;
        const rest = event.currentTarget.closest(".glass-button")?.getBoundingClientRect();
        if (rest) setDown(withinReach(rest, event.clientX, event.clientY, releaseReach(idiom)));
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
  return { down, cancelled, handlers };
}

/** A continuous-corner outline (engine/shape.ts) as a CSS clip-path polygon, for flat fills. */
const outlines = new Map<string, string>();
function outlineFor(width: number, height: number, radius: number): string {
  const key = `${width}|${height}|${radius}`;
  const cached = outlines.get(key);
  if (cached !== undefined) return cached;
  let outline = "none";
  if (width > 0 && height > 0) {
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
    outline = `polygon(${points.join(", ")})`;
  }
  outlines.set(key, outline);
  return outline;
}
