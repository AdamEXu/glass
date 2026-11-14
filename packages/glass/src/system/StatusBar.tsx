"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { cutoutFrame, type CutoutMode, cutoutShift, DEFAULT_SYSTEM_UI, getSystemUI, type Pose, subscribeSystemUI, type SystemUI } from "./safeArea";
import "./system.css";

/** The switches (`setSystemUI`): server's render has the defaults. */
export const useSystemUI = (): SystemUI => useSyncExternalStore(subscribeSystemUI, getSystemUI, () => DEFAULT_SYSTEM_UI);

/** Cellular: four bars, or iOS's no-service dots. */
export type Signal = "full" | "none";

const NO_SERVICE = 0.25;

/** Bars 3.67 wide, 5.67 apart, as the system's at 4 bars (a sim override); the dots are its no-service look, at 25% of the ink. */
function Cellular({ signal }: { signal: Signal }) {
  const heights = [6.33, 8.67, 11, 13.67];
  return (
    <svg width="20.67" height="14" viewBox="0 0 20.67 14" fill="currentColor" style={signal === "none" ? { opacity: NO_SERVICE } : undefined}>
      {heights.map((h, i) => (signal === "none" ? <circle key={i} cx={1.83 + i * 5.67} cy={12.5} r={1.83} /> : <rect key={i} x={i * 5.67} y={14 - h} width={3.67} height={h} rx={1.83} />))}
    </svg>
  );
}

/** Two arcs about a point near the bottom, and a wedge: 19.33 x 14 at 1. */
function Wifi({ scale = 1 }: { scale?: number }) {
  return (
    <svg width={19.33 * scale} height={14 * scale} viewBox="0 0 19.33 14" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="2.3">
      <path d="M1.2 4.8A11.76 11.76 0 0 1 18.13 4.8" />
      <path d="M4.53 8.47A6.95 6.95 0 0 1 14.8 8.47" />
      <path d="M7.15 11.9Q9.67 9.9 12.17 11.9L9.67 13.45Z" fill="currentColor" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

/** iPhone: a solid body, a half-round nub 0.67 off it. */
function Battery() {
  return (
    <svg width="29" height="13.67" viewBox="0 0 29 13.67" fill="currentColor">
      <rect width="26.33" height="13.67" rx="4.3" />
      <path d="M27 4.33a2 2.5 0 0 1 0 5z" />
    </svg>
  );
}

/** iPad: the charge in the body, its digits cut out of it (even-odd, so nothing but a path). */
function BatteryWithCharge() {
  const zero = (x: number) => `M${x + 3.25} 2.2c2.25 0 3.5 1.75 3.5 4.3s-1.25 4.3-3.5 4.3-3.5-1.75-3.5-4.3 1.25-4.3 3.5-4.3zM${x + 3.25} 3.75c-1.1 0-1.7 1.05-1.7 2.75s.6 2.75 1.7 2.75 1.7-1.05 1.7-2.75-.6-2.75-1.7-2.75z`;
  return (
    <svg width="29" height="13" viewBox="0 0 29 13" fill="currentColor">
      <path fillRule="evenodd" d={`M4.2 0h17.6a4.2 4.2 0 0 1 4.2 4.2v4.6a4.2 4.2 0 0 1-4.2 4.2H4.2A4.2 4.2 0 0 1 0 8.8V4.2A4.2 4.2 0 0 1 4.2 0zM6.3 2.35 3.55 4.1v1.75l1.9-1.15v6.1h1.8V2.35z${zero(8.1)}${zero(16.1)}`} />
      <path d="M27 3.25a2 2.75 0 0 1 0 5.5z" />
    </svg>
  );
}

/** The Duo's: the battery as a ring open at the bottom, Wi-Fi in it, the signal's four dots in the opening. */
function Ring({ signal }: { signal: Signal }) {
  const c = { x: 20.67, y: 20.5 };
  const dots = [
    [10.67, 36.67],
    [17, 39.33],
    [24, 39.33],
    [30.33, 36.67],
  ];
  return (
    <svg width="41" height="41.34" viewBox="0 0 41 41.34" fill="none">
      <path d={`M${c.x - 16.4} ${c.y + 9.66}A18.85 18.85 0 1 1 ${c.x + 16.4} ${c.y + 9.66}`} stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <g fill="currentColor" style={signal === "none" ? { opacity: NO_SERVICE } : undefined}>
        {dots.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={2} />
        ))}
      </g>
      <svg x={11.33} y={13.67} width={18.33} height={13.33} viewBox="0 0 19.33 14" stroke="currentColor" strokeLinecap="round" strokeWidth="2.6">
        <path d="M1.2 4.8A11.76 11.76 0 0 1 18.13 4.8" />
        <path d="M4.53 8.47A6.95 6.95 0 0 1 14.8 8.47" />
        <path d="M7.15 11.9Q9.67 9.9 12.17 11.9L9.67 13.45Z" fill="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      </svg>
    </svg>
  );
}

const pad2 = (n: number) => String(n).padStart(2, "0");

/** The clock, on the minute; `fixed` for tests. iPhones have no AM/PM, iPads do. */
function useClock(fixed: string | undefined) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    if (fixed) return;
    let timer = 0;
    const tick = () => {
      const date = new Date();
      setNow(date);
      timer = window.setTimeout(tick, 60_000 - date.getSeconds() * 1000 - date.getMilliseconds());
    };
    tick();
    return () => clearTimeout(timer);
  }, [fixed]);
  if (fixed) {
    const [h, m] = fixed.split(":").map(Number);
    const date = new Date(2026, 10, 5, h, m);
    return date;
  }
  return now;
}

const shortTime = (d: Date) => `${d.getHours() % 12 || 12}:${pad2(d.getMinutes())}`;
const dateLine = (d: Date) => d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).replace(",", "");

/**
 * The status bar iOS draws over an app: system UI, so no glass, it takes no touch, and it's above whatever's presented (the dim doesn't reach it, nor does it refract: nothing's behind it for glass to read).
 * Inter in the system's SF place. A window on an iPad lies under the screen's bar: nothing to draw.
 */
export function StatusBar({ pose, scheme, cutout, time, appName, signal = "full", width }: { pose: Pose; scheme: "light" | "dark"; cutout: CutoutMode; time?: string; appName?: string; signal?: Signal; width: number }) {
  const now = useClock(time);
  if (pose === "padWindow" || !now) return null;
  const color = scheme === "dark" ? "#fff" : "#000";
  const shift = cutoutShift(pose);
  if (pose === "duoOuter" || pose === "duoInnerLandscape") {
    // The column keeps its place; the status bar lies under the island if there's one in the layout.
    const top = (pose === "duoOuter" && cutout !== "off" ? 86.67 : 34) + shift;
    return (
      <div className="status-bar status-bar--column" data-status-bar style={{ color, top, width: 48 }}>
        <span className="status-bar__time status-bar__time--duo">{shortTime(now)}</span>
        <Ring signal={signal} />
      </div>
    );
  }
  if (pose === "pad") {
    // Narrow window: what doesn't fit goes, the app's name first.
    return (
      <div className="status-bar status-bar--pad" data-status-bar style={{ color, top: 9.5 + shift }}>
        <span>
          {shortTime(now)}
          <span className="status-bar__meridiem">{now.getHours() < 12 ? "AM" : "PM"}</span>
        </span>
        {width >= 360 ? <span>{dateLine(now)}</span> : null}
        {appName && width >= 480 ? <span className="status-bar__app">{appName}</span> : null}
        <span className="status-bar__tray">
          <Wifi scale={0.776} />
          <BatteryWithCharge />
        </span>
      </div>
    );
  }
  // iPhone beside its island; with none, the bar's own middle (inner portrait's the same bar at its 24).
  const middle = pose === "duoInnerPortrait" ? 12 : cutout === "off" ? 16 : 32.33;
  return (
    <div className="status-bar status-bar--row" data-status-bar style={{ color, top: middle - 7 + shift }}>
      <span className="status-bar__time" style={{ width: 2 * 81.83, marginTop: -3.33 }}>
        {shortTime(now)}
      </span>
      <span className="status-bar__tray" style={{ right: 40 }}>
        <Cellular signal={signal} />
        <Wifi />
        <Battery />
      </span>
    </div>
  );
}

/** Dynamic Island: solid black, above everything. `hidden` and `off` draw nothing; what's left of the layout is the safe area's business. */
export function CameraCutout({ pose, mode, width }: { pose: Pose; mode: CutoutMode; width: number }) {
  const frame = cutoutFrame(pose, width);
  if (!frame || mode !== "on") return null;
  return <div className="camera-cutout" data-camera-cutout style={{ left: frame.x, top: frame.y, width: frame.width, height: frame.height }} />;
}
