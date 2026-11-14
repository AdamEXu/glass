"use client";

import { type CSSProperties, type ReactNode, useLayoutEffect, useRef } from "react";
import { useGlassSettings } from "../GlassProvider";
import { CONTROL_COLORS, GAUGE, GAUGE_SPRING, springLeft } from "./metrics";
import { ProgressView } from "./ProgressView";
import "./controls.css";

export type GaugeStyle = "automatic" | "linearCapacity" | "accessoryLinear" | "accessoryLinearCapacity" | "accessoryCircular" | "accessoryCircularCapacity";

export type GaugeProps = {
  value: number;
  /** `in:`. The value's clamped to it. */
  in?: readonly [number, number];
  /** The label: over the bar, centered; in a corner or a ring as the style has it. */
  children?: ReactNode;
  currentValueLabel?: ReactNode;
  minimumValueLabel?: ReactNode;
  maximumValueLabel?: ReactNode;
  /** `.gaugeStyle(_:)`. `automatic` is `linearCapacity`. */
  gaugeStyle?: GaugeStyle;
  /** `.tint(_:)`: a color, or `.tint(Gradient(colors:))` as an array (its stops span the whole bar, whatever the value). */
  tint?: string | readonly string[];
  /** A value change under `withAnimation`. Without it, it's a step. */
  animated?: boolean;
  /** `.disabled` doesn't change a Gauge. */
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
  "aria-label"?: string;
};

const frames = (from: number, to: number, spec: (v: number) => Keyframe) => {
  const out: Keyframe[] = [];
  for (let t = 0; t < GAUGE_SPRING.end; t += 16.67) out.push(spec(to + (from - to) * springLeft(t, GAUGE_SPRING.w, GAUGE_SPRING.delay)));
  out.push(spec(to));
  return out;
};

/** The default style's bar: a track, and a full-width fill inside a capsule that slides to the value, so a gradient stays put. On the compositor when it animates. */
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
  // (SwiftUI mixes a gradient's stops in linear light, putting a stop halfway.)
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

/** A capacity ring's center: as SwiftUI does, the text scales down to fit inside the ring. */
function FitLabel({ children }: { children?: ReactNode }) {
  const el = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const span = el.current!;
    const fit = () => span.style.setProperty("--fit", String(Math.min(1, RING.inner / (span.offsetWidth || 1))));
    fit();
    void document.fonts?.ready.then(fit);
  }, [children]);
  return (
    <span ref={el} className="glass-gauge-ring__center">
      {children}
    </span>
  );
}

/** SwiftUI's `Gauge`. Its default style is a thick bar; the accessory ones are what iOS draws in a widget. */
export function Gauge({ value, in: range = [0, 1], children, currentValueLabel, minimumValueLabel, maximumValueLabel, gaugeStyle = "automatic", tint, animated = false, className, style, "aria-label": ariaLabel }: GaugeProps) {
  const { scheme } = useGlassSettings();
  const colors = CONTROL_COLORS[scheme];
  const fraction = Math.min(1, Math.max(0, (value - range[0]) / (range[1] - range[0] || 1)));
  const shared = { role: "meter", "aria-valuemin": range[0], "aria-valuemax": range[1], "aria-valuenow": value, "aria-label": ariaLabel ?? (typeof children === "string" ? children : undefined) } as const;
  const solid = typeof tint === "string" ? tint : undefined;
  const ink = solid ?? colors.label;
  if (gaugeStyle === "accessoryLinearCapacity") {
    return <ProgressView value={fraction} tint={solid} currentValueLabel={currentValueLabel} className={className} style={style} aria-label={shared["aria-label"]}>{children}</ProgressView>;
  }
  if (gaugeStyle === "accessoryLinear") {
    return (
      <div {...shared} className={`glass-gauge-al${className ? ` ${className}` : ""}`} style={style}>
        {minimumValueLabel != null ? <span className="glass-gauge__side">{minimumValueLabel}</span> : null}
        <span className="glass-gauge-al__track">
          <span className="glass-gauge-al__line" style={{ background: ink, ["--at" as string]: `calc(4px + (100% - 8px) * ${fraction})` }} />
          <span className="glass-gauge-al__dot" style={{ background: ink, left: `calc(4px + (100% - 8px) * ${fraction})` }} />
        </span>
        {maximumValueLabel != null ? <span className="glass-gauge__side">{maximumValueLabel}</span> : null}
      </div>
    );
  }
  if (gaugeStyle === "accessoryCircular") {
    const at = RING.from + RING.sweep * fraction;
    const dot = polar(at);
    return (
      <div {...shared} className={`glass-gauge-ring${className ? ` ${className}` : ""}`} style={{ width: RING.size, height: RING.size, color: colors.label, ...style }}>
        <svg width={RING.size} height={RING.size} viewBox={`0 0 ${RING.size} ${RING.size}`} aria-hidden="true">
          <mask id={`ring-${Math.round(fraction * 1000)}`}>
            <rect width={RING.size} height={RING.size} fill="#fff" />
            <circle cx={dot.x} cy={dot.y} r={RING.gap / 2} fill="#000" />
          </mask>
          <path d={arc(RING.from, RING.from + RING.sweep)} fill="none" stroke={ink} strokeWidth={RING.stroke} strokeLinecap="round" mask={`url(#ring-${Math.round(fraction * 1000)})`} />
          <circle cx={dot.x} cy={dot.y} r={RING.dot / 2} fill={ink} />
        </svg>
        {currentValueLabel != null ? <span className="glass-gauge-ring__value">{currentValueLabel}</span> : <span className="glass-gauge-ring__label">{children}</span>}
        {minimumValueLabel != null ? <span className="glass-gauge-ring__min">{minimumValueLabel}</span> : null}
        {maximumValueLabel != null ? <span className="glass-gauge-ring__max">{maximumValueLabel}</span> : null}
      </div>
    );
  }
  if (gaugeStyle === "accessoryCircularCapacity") {
    return (
      <div {...shared} className={`glass-gauge-ring${className ? ` ${className}` : ""}`} style={{ width: RING.size, height: RING.size, color: colors.label, ...style }}>
        <svg width={RING.size} height={RING.size} viewBox={`0 0 ${RING.size} ${RING.size}`} aria-hidden="true">
          <circle cx={RING.size / 2} cy={RING.size / 2} r={RING.r} fill="none" stroke={colors.capacityTrack} strokeWidth={RING.stroke} />
          {fraction > 0 ? <path d={fraction >= 1 ? `M${RING.size / 2} ${RING.size / 2 - RING.r}a${RING.r} ${RING.r} 0 1 1 -.01 0` : arc(0, 360 * fraction)} fill="none" stroke={ink} strokeWidth={RING.stroke} strokeLinecap="round" /> : null}
        </svg>
        <FitLabel>{currentValueLabel ?? children}</FitLabel>
      </div>
    );
  }
  const bar = <GaugeBar fraction={fraction} tint={tint} animated={animated} track={colors.gaugeTrack} accent={colors.accent} />;
  return (
    <div {...shared} className={`glass-gauge${className ? ` ${className}` : ""}`} style={style}>
      {children != null ? <span className="glass-gauge__label">{children}</span> : null}
      {minimumValueLabel != null || maximumValueLabel != null ? (
        <span className="glass-gauge__row">
          <span className="glass-gauge__side">{minimumValueLabel}</span>
          {bar}
          <span className="glass-gauge__side">{maximumValueLabel}</span>
        </span>
      ) : (
        bar
      )}
      {currentValueLabel != null ? <span className="glass-gauge__value">{currentValueLabel}</span> : null}
    </div>
  );
}
