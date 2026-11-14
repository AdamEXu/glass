"use client";

import { type AriaAttributes, type CSSProperties, memo, type ReactNode, useId } from "react";
import { labelColor } from "../internal/primitive";
import { useGlassSettings } from "../internal/settings";
import { useTintDimmed } from "../internal/tint-dim";
import { BAR, CONTROL_COLORS, type ControlSize, SPIN, SPIN_ALPHAS, SPIN_COLORS, SPIN_TINT_ALPHA, SPINNER_SIZE } from "./metrics";

export type ProgressViewSize = ControlSize;

export type ProgressViewProps = AriaAttributes & {
  /** null or left out: indeterminate. */
  value?: number | null;
  max?: number;
  /** "automatic": a bar with a value, a spinner without. A circular one spins whatever its value; a linear one with no value is an empty, still track. */
  variant?: "automatic" | "circular" | "linear";
  /** Spinners only: 14 px (mini, small), 20 (regular), 37 (large, extraLarge). */
  size?: ProgressViewSize;
  tint?: string;
  /** Under a spinner, centered and secondary; over a bar, primary. */
  label?: ReactNode;
  /** Under a bar. */
  currentValueLabel?: ReactNode;
  id?: string;
  className?: string;
  style?: CSSProperties;
};

const alphaOf = (frame: number, blade: number) => {
  const head = (SPIN.firstHead + Math.floor(frame / 2)) % SPIN.blades;
  const behind = (head - blade + SPIN.blades) % SPIN.blades;
  return SPIN_ALPHAS[Math.min(SPIN_ALPHAS.length - 1, 2 * behind + (frame % 2))];
};

/** All 16 frames side by side: a compositor animation steps them past a window, so nothing runs on the main thread. */
const SpinnerSprite = memo(function SpinnerSprite({ size }: { size: ControlSize }) {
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

const withAlpha = (color: string, alpha: number) => `color-mix(in srgb, ${color} ${alpha * 100}%, transparent)`;

const textOf = (node: ReactNode) => (typeof node === "string" ? node : undefined);

type BarProps = AriaAttributes & {
  role: "progressbar" | "meter";
  fraction: number;
  tint?: string;
  label?: ReactNode;
  currentValueLabel?: ReactNode;
  id?: string;
  className?: string;
  style?: CSSProperties;
};

/** The thin bar, shared with the gauge's accessoryLinearCapacity variant. A value change is a step, never animated. */
export function ProgressBar({ role, fraction, tint, label, currentValueLabel, id, className, style, ...aria }: BarProps) {
  const { scheme } = useGlassSettings();
  const colors = CONTROL_COLORS[scheme];
  const dimmed = useTintDimmed();
  const labelId = useId();
  const hasLabel = label != null && label !== false;
  return (
    <div
      {...aria}
      id={id}
      role={role}
      aria-labelledby={aria["aria-labelledby"] ?? (aria["aria-label"] == null && hasLabel ? labelId : undefined)}
      className={`glass-progress${className ? ` ${className}` : ""}`}
      data-scheme={scheme}
      style={{ color: labelColor(scheme), ...style }}
    >
      {hasLabel ? (
        <span id={labelId} className="glass-progress__label">
          {label}
        </span>
      ) : null}
      <span className="glass-progress__track" style={{ height: BAR.height, background: colors.barTrack }}>
        <span className="glass-progress__fill" style={{ width: `max(${BAR.minFill}px, ${fraction * 100}%)`, opacity: fraction > 0 ? 1 : 0, background: dimmed ? colors.dimmedFill : (tint ?? colors.accent) }} />
      </span>
      {currentValueLabel != null ? (
        <span className="glass-progress__value" style={{ color: colors.secondary }}>
          {currentValueLabel}
        </span>
      ) : null}
    </div>
  );
}

/** iOS's progress view: a spinner stepped on the compositor, or a bar whose value changes in a step. */
export function ProgressView({ value, max = 1, variant = "automatic", size = "regular", tint, label, currentValueLabel, id, className, style, ...aria }: ProgressViewProps) {
  const { scheme } = useGlassSettings();
  const colors = CONTROL_COLORS[scheme];
  const determinate = value != null && Number.isFinite(value);
  const values = determinate ? { "aria-valuemin": 0, "aria-valuemax": max, "aria-valuenow": value } : { "aria-busy": true as const };
  if (variant === "circular" || (!determinate && variant === "automatic")) {
    const s = SPINNER_SIZE[size].size;
    const blade = tint ? withAlpha(tint, SPIN_TINT_ALPHA) : SPIN_COLORS[scheme];
    return (
      <span
        {...values}
        {...aria}
        id={id}
        role="progressbar"
        aria-label={aria["aria-label"] ?? (aria["aria-labelledby"] ? undefined : (textOf(label) ?? "Loading"))}
        className={`glass-progress-circular${className ? ` ${className}` : ""}`}
        data-scheme={scheme}
        style={{ color: colors.secondary, ...style }}
      >
        <span className="glass-spinner" style={{ width: s, height: s, color: blade }}>
          <SpinnerSprite size={size} />
        </span>
        {label != null && label !== false ? <span className="glass-progress__spinner-label">{label}</span> : null}
      </span>
    );
  }
  const fraction = determinate ? Math.min(1, Math.max(0, value / (max || 1))) : 0;
  return <ProgressBar {...values} {...aria} role="progressbar" fraction={fraction} tint={tint} label={label} currentValueLabel={currentValueLabel} id={id} className={className} style={style} />;
}
