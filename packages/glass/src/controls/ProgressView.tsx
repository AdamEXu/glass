"use client";

import { type CSSProperties, memo, type ReactNode } from "react";
import { useGlassSettings } from "../GlassProvider";
import { BAR, CONTROL_COLORS, type ControlSize, SPIN, SPIN_ALPHAS, SPIN_TINT_ALPHA, SPINNER_SIZE } from "./metrics";
import "./controls.css";

export type ProgressViewProps = {
  /** SwiftUI's `value:`. Leave it out (or null) for the spinner. */
  value?: number | null;
  /** `total:`. */
  total?: number;
  /** The label: under a spinner, centered and secondary; over a bar, primary. */
  children?: ReactNode;
  /** `currentValueLabel:`, under a bar. */
  currentValueLabel?: ReactNode;
  /** `.progressViewStyle(_:)`. `circular` with a value ignores it and spins; `linear` with no value is an empty track, still. */
  progressViewStyle?: "automatic" | "circular" | "linear";
  /** `.controlSize(_:)`. Spinners only: 14 (mini, small), 20, 37 (large, extraLarge). */
  controlSize?: ControlSize;
  /** `.tint(_:)`: a bar's fill, a spinner's blades. */
  tint?: string;
  /** `.disabled` doesn't change a ProgressView. */
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
  "aria-label"?: string;
};

const alphaOf = (frame: number, blade: number) => {
  const head = (SPIN.firstHead + Math.floor(frame / 2)) % SPIN.blades;
  const behind = (head - blade + SPIN.blades) % SPIN.blades;
  return SPIN_ALPHAS[Math.min(SPIN_ALPHAS.length - 1, 2 * behind + (frame % 2))];
};

/** All 16 frames side by side: a compositor animation steps it past a window, so nothing here runs on the main thread. */
const SpinnerSprite = memo(function SpinnerSprite({ size }: { size: keyof typeof SPINNER_SIZE }) {
  const s = SPINNER_SIZE[size];
  const blades = [];
  for (let frame = 0; frame < SPIN.frames; frame += 1) {
    for (let blade = 0; blade < SPIN.blades; blade += 1) {
      blades.push(<rect key={`${frame}-${blade}`} x={s.c - s.w / 2} y={s.c - s.r1} width={s.w} height={s.r1 - s.r0} rx={s.w / 2} fillOpacity={alphaOf(frame, blade)} transform={`translate(${frame * s.size} 0) rotate(${(blade * 360) / SPIN.blades} ${s.c} ${s.c})`} />);
    }
  }
  return (
    <span className="glass-spinner__sprite" data-size={s.size} style={{ width: s.size * SPIN.frames, height: s.size }}>
      <svg width={s.size * SPIN.frames} height={s.size} viewBox={`0 0 ${s.size * SPIN.frames} ${s.size}`} fill="currentColor" aria-hidden="true">
        {blades}
      </svg>
    </span>
  );
});

function Spinner({ size, color }: { size: ControlSize; color: string }) {
  const s = SPINNER_SIZE[size].size;
  return (
    <span className="glass-spinner" style={{ width: s, height: s, color }}>
      <SpinnerSprite size={size} />
    </span>
  );
}

const withAlpha = (color: string, alpha: number) => `color-mix(in srgb, ${color} ${alpha * 100}%, transparent)`;

/** SwiftUI's `ProgressView`: a spinner, or a bar with no animation of its own (the value's change is a step, even under `withAnimation`). */
export function ProgressView({ value, total = 1, children, currentValueLabel, progressViewStyle = "automatic", controlSize = "regular", tint, className, style, "aria-label": ariaLabel }: ProgressViewProps) {
  const { scheme } = useGlassSettings();
  const colors = CONTROL_COLORS[scheme];
  const determinate = value != null;
  if (progressViewStyle === "circular" || (!determinate && progressViewStyle === "automatic")) {
    const blade = tint ? withAlpha(tint, SPIN_TINT_ALPHA) : scheme === "light" ? "rgba(60, 60, 67, 0.51)" : "rgba(235, 235, 245, 0.51)";
    return (
      <span className={`glass-progress-circular${className ? ` ${className}` : ""}`} role="progressbar" aria-label={ariaLabel ?? (typeof children === "string" ? children : "Loading")} aria-busy="true" style={{ color: colors.secondary, ...style }}>
        <Spinner size={controlSize} color={blade} />
        {children != null ? <span className="glass-progress__spinner-label">{children}</span> : null}
      </span>
    );
  }
  const fraction = determinate ? Math.min(1, Math.max(0, value / total)) : 0;
  return (
    <div className={`glass-progress${className ? ` ${className}` : ""}`} role="progressbar" aria-valuemin={determinate ? 0 : undefined} aria-valuemax={determinate ? total : undefined} aria-valuenow={determinate ? value : undefined} aria-label={ariaLabel ?? (typeof children === "string" ? children : undefined)} style={style}>
      {children != null ? <span className="glass-progress__label">{children}</span> : null}
      <span className="glass-progress__track" style={{ height: BAR.height, background: colors.barTrack }}>
        <span className="glass-progress__fill" style={{ width: `max(${BAR.minFill}px, ${fraction * 100}%)`, opacity: fraction > 0 ? 1 : 0, background: tint ?? colors.accent }} />
      </span>
      {currentValueLabel != null ? <span className="glass-progress__value" style={{ color: colors.secondary }}>{currentValueLabel}</span> : null}
    </div>
  );
}
