"use client";

import { type AriaAttributes, type CSSProperties, type ReactNode, useId, useLayoutEffect, useRef } from "react";
import { useListRow } from "../list/row-context";
import { useReducedMotion } from "../internal/media";
import { labelColor } from "../internal/primitive";
import { useGlassSettings } from "../internal/settings";
import { CONTROL_COLORS, GAUGE, GAUGE_SPRING, springLeft } from "./metrics";
import { ProgressBar } from "./ProgressView";

export type GaugeVariant = "automatic" | "linearCapacity" | "accessoryLinear" | "accessoryLinearCapacity" | "accessoryCircular" | "accessoryCircularCapacity";

export type GaugeProps = AriaAttributes & {
  value: number;
  /** The value is clamped to min..max. */
  min?: number;
  max?: number;
  /** "automatic" is "linearCapacity". */
  variant?: GaugeVariant;
  label?: ReactNode;
  currentValueLabel?: ReactNode;
  minimumValueLabel?: ReactNode;
  maximumValueLabel?: ReactNode;
  /** A colour, or a gradient's colours (its stops span the whole bar, whatever the value). */
  tint?: string | readonly string[];
  /** Value changes ease on a critically damped spring instead of stepping. */
  animated?: boolean;
  id?: string;
  className?: string;
  style?: CSSProperties;
};

const frames = (from: number, to: number, spec: (v: number) => Keyframe) => {
  const out: Keyframe[] = [];
  for (let t = 0; t < GAUGE_SPRING.end; t += 16.67) out.push(spec(to + (from - to) * springLeft(t, GAUGE_SPRING.w, GAUGE_SPRING.delay)));
  out.push(spec(to));
  return out;
};

/** A track, and a full-width fill inside a capsule that slides to the value, so a gradient stays put. Animated on the compositor. */
function GaugeBar({ fraction, tint, animated, track, accent }: { fraction: number; tint?: GaugeProps["tint"]; animated: boolean; track: string; accent: string }) {
  const slider = useRef<HTMLSpanElement>(null);
  const fill = useRef<HTMLSpanElement>(null);
  const was = useRef(fraction);
  useLayoutEffect(() => {
    const from = was.current;
    was.current = fraction;
    if (!animated || from === fraction) return;
    const a = slider.current!.animate(frames(from, fraction, (v) => ({ transform: `translateX(${(v - 1) * 100}%)` })), { duration: GAUGE_SPRING.end, easing: "linear" });
    const b = fill.current!.animate(frames(from, fraction, (v) => ({ transform: `translateX(${(1 - v) * 100}%)` })), { duration: GAUGE_SPRING.end, easing: "linear" });
    return () => {
      a.cancel();
      b.cancel();
    };
  }, [fraction, animated]);
  // iOS mixes a gradient's stops in linear light, which puts a stop halfway between each pair.
  const background = Array.isArray(tint) ? `linear-gradient(to right, ${tint.flatMap((c, i) => (i ? [`color-mix(in srgb-linear, ${tint[i - 1]}, ${c})`, c] : [c])).join(", ")})` : ((tint as string | undefined) ?? accent);
  return (
    <span className="glass-gauge__track" style={{ height: GAUGE.height, background: track }}>
      <span ref={slider} className="glass-gauge__slider" style={{ transform: `translateX(${(fraction - 1) * 100}%)` }}>
        <span ref={fill} className="glass-gauge__fill" style={{ background, transform: `translateX(${(1 - fraction) * 100}%)` }} />
      </span>
    </span>
  );
}

const RING = { size: 58, r: 26.2, stroke: 5.6, dot: 6, gap: 11.2, from: -135, sweep: 270, inner: 38.33 };

const polar = (deg: number) => {
  const a = (deg * Math.PI) / 180;
  return { x: RING.size / 2 + RING.r * Math.sin(a), y: RING.size / 2 - RING.r * Math.cos(a) };
};
const arc = (from: number, to: number) => {
  const a = polar(from);
  const b = polar(to);
  return `M${a.x} ${a.y}A${RING.r} ${RING.r} 0 ${Math.abs(to - from) > 180 ? 1 : 0} 1 ${b.x} ${b.y}`;
};

/** A capacity ring's center text scales down to fit inside the ring. */
function FitLabel({ children }: { children?: ReactNode }) {
  const el = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const span = el.current!;
    let live = true;
    const fit = () => live && span.style.setProperty("--glass-gauge-fit", String(Math.min(1, RING.inner / (span.offsetWidth || 1))));
    fit();
    void document.fonts?.ready.then(fit);
    return () => {
      live = false;
    };
  }, [children]);
  return (
    <span ref={el} className="glass-gauge-ring__center">
      {children}
    </span>
  );
}

const has = (node: ReactNode) => node != null && node !== false;

/** iOS's gauge. The default variant is a thick bar; the accessory ones are what iOS draws in a widget. A `role="meter"`. */
export function Gauge({ value, min = 0, max = 1, variant = "automatic", label, currentValueLabel, minimumValueLabel, maximumValueLabel, tint, animated = false, id, className, style, ...aria }: GaugeProps) {
  const listRow = useListRow();
  const { scheme } = useGlassSettings();
  const still = useReducedMotion();
  const colors = CONTROL_COLORS[scheme];
  const labelId = useId();
  const maskId = `glass-gauge-mask-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const fraction = Math.min(1, Math.max(0, (value - min) / (max - min || 1)));
  const named = aria["aria-label"] != null || aria["aria-labelledby"] != null;
  const shared = {
    ...aria,
    id,
    role: "meter",
    "aria-valuemin": min,
    "aria-valuemax": max,
    "aria-valuenow": Math.min(max, Math.max(min, value)),
    "aria-labelledby": aria["aria-labelledby"] ?? (!named && has(label) ? labelId : undefined),
    "data-scheme": scheme,
  } as const;
  const solid = typeof tint === "string" ? tint : undefined;
  const ink = solid ?? colors.label;
  const cls = (name: string) => `${name}${className ? ` ${className}` : ""}`;
  if (variant === "accessoryLinearCapacity") {
    return <ProgressBar {...aria} role="meter" aria-valuemin={min} aria-valuemax={max} aria-valuenow={shared["aria-valuenow"]} fraction={fraction} tint={solid} label={label} currentValueLabel={currentValueLabel} id={id} className={className} style={style} />;
  }
  if (variant === "accessoryLinear") {
    const at = `calc(4px + (100% - 8px) * ${fraction})`;
    return (
      <div {...shared} className={cls("glass-gauge-al")} style={{ color: labelColor(scheme), ...style }}>
        {has(label) ? (
          <span id={labelId} className="glass-visually-hidden">
            {label}
          </span>
        ) : null}
        {has(minimumValueLabel) ? <span className="glass-gauge__side">{minimumValueLabel}</span> : null}
        <span className="glass-gauge-al__track">
          <span className="glass-gauge-al__line" style={{ background: ink, ["--glass-gauge-at" as string]: at }} />
          <span className="glass-gauge-al__dot" style={{ background: ink, left: at }} />
        </span>
        {has(maximumValueLabel) ? <span className="glass-gauge__side">{maximumValueLabel}</span> : null}
      </div>
    );
  }
  if (variant === "accessoryCircular") {
    const dot = polar(RING.from + RING.sweep * fraction);
    return (
      <div {...shared} className={cls("glass-gauge-ring")} style={{ width: RING.size, height: RING.size, color: colors.label, ...style }}>
        <svg width={RING.size} height={RING.size} viewBox={`0 0 ${RING.size} ${RING.size}`} aria-hidden="true">
          <mask id={maskId}>
            <rect width={RING.size} height={RING.size} fill="#fff" />
            <circle cx={dot.x} cy={dot.y} r={RING.gap / 2} fill="#000" />
          </mask>
          <path d={arc(RING.from, RING.from + RING.sweep)} fill="none" stroke={ink} strokeWidth={RING.stroke} strokeLinecap="round" mask={`url(#${maskId})`} />
          <circle cx={dot.x} cy={dot.y} r={RING.dot / 2} fill={ink} />
        </svg>
        {has(currentValueLabel) ? (
          <>
            <span className="glass-gauge-ring__value">{currentValueLabel}</span>
            {has(label) ? (
              <span id={labelId} className="glass-visually-hidden">
                {label}
              </span>
            ) : null}
          </>
        ) : (
          <span id={labelId} className="glass-gauge-ring__label">
            {label}
          </span>
        )}
        {has(minimumValueLabel) ? <span className="glass-gauge-ring__min">{minimumValueLabel}</span> : null}
        {has(maximumValueLabel) ? <span className="glass-gauge-ring__max">{maximumValueLabel}</span> : null}
      </div>
    );
  }
  if (variant === "accessoryCircularCapacity") {
    return (
      <div {...shared} className={cls("glass-gauge-ring")} style={{ width: RING.size, height: RING.size, color: colors.label, ...style }}>
        <svg width={RING.size} height={RING.size} viewBox={`0 0 ${RING.size} ${RING.size}`} aria-hidden="true">
          <circle cx={RING.size / 2} cy={RING.size / 2} r={RING.r} fill="none" stroke={colors.capacityTrack} strokeWidth={RING.stroke} />
          {fraction > 0 ? <path d={fraction >= 1 ? `M${RING.size / 2} ${RING.size / 2 - RING.r}a${RING.r} ${RING.r} 0 1 1 -.01 0` : arc(0, 360 * fraction)} fill="none" stroke={ink} strokeWidth={RING.stroke} strokeLinecap="round" /> : null}
        </svg>
        <FitLabel>{has(currentValueLabel) ? currentValueLabel : label}</FitLabel>
        {has(currentValueLabel) && has(label) ? (
          <span id={labelId} className="glass-visually-hidden">
            {label}
          </span>
        ) : null}
      </div>
    );
  }
  const bar = <GaugeBar fraction={fraction} tint={tint} animated={animated && !still} track={colors.gaugeTrack} accent={colors.accent} />;
  return (
    <div {...shared} className={cls("glass-gauge")} style={{ color: labelColor(scheme), ...style }}>
      {has(label) ? (
        <span ref={listRow?.separatorAnchor} id={labelId} className="glass-gauge__label">
          {label}
        </span>
      ) : null}
      {has(minimumValueLabel) || has(maximumValueLabel) ? (
        <span className="glass-gauge__row">
          <span className="glass-gauge__side">{minimumValueLabel}</span>
          {bar}
          <span className="glass-gauge__side">{maximumValueLabel}</span>
        </span>
      ) : (
        bar
      )}
      {has(currentValueLabel) ? <span className="glass-gauge__value">{currentValueLabel}</span> : null}
    </div>
  );
}
