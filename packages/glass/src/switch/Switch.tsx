"use client";

import { type CSSProperties, type PointerEvent, type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { setThumbField, thumbFilter } from "../engine/thumbLens";
import { type Rehearsal, rehearse, touched, WARM } from "../engine/warmup";
import { useGlassSettings } from "../GlassProvider";
import { GAIN_SCALE, MAP_SCALE, SWITCH_FROST_BOX, SWITCH_FROST_PAD, SWITCH_LENS_BOX, SWITCH_LENS_PAD, SWITCH_OPTICS, SWITCH_SHADE_BOX, switchMaps, type SwitchMaps } from "./lens";
import { PAD_SWITCH_PHYSICS, SWITCH_PHYSICS, SWITCH_SIZE, SWITCH_TRAVEL, type SwitchFrame, SwitchPhysics } from "./physics";
import "./switch.css";

/** UISwitch's colours: its on green per scheme (a `.tint` replaces it), its off fill. */
export const SWITCH_COLORS = {
  light: { on: "rgb(52, 199, 89)", off: "rgba(60, 60, 67, 0.3)", label: "#000" },
  dark: { on: "rgb(48, 209, 88)", off: "rgba(235, 235, 245, 0.3)", label: "#fff" },
};

export type ToggleProps = {
  /** SwiftUI `isOn`: a controlled value. Leave it out and the switch keeps its own, from `defaultOn`. */
  isOn?: boolean;
  defaultOn?: boolean;
  /** Runs on release, like `Binding.set`: never during a drag. */
  onChange?: (isOn: boolean) => void;
  /** SwiftUI `.tint(_:)`: any CSS colour, for the on state. */
  tint?: string;
  /** SwiftUI `.disabled(_:)`. */
  disabled?: boolean;
  /** The label (SwiftUI's), drawn at the leading edge with the switch at the trailing one. */
  children?: ReactNode;
  /** SwiftUI `.labelsHidden()`: the label is only spoken. */
  labelsHidden?: boolean;
  /** The device whose feel to match: the look is the same on all, but an iPad's pan has a gate (physics.ts). */
  idiom?: "phone" | "pad" | "duo";
  "aria-label"?: string;
  id?: string;
  className?: string;
  style?: CSSProperties;
};

/** A mask, not a clip: Chrome cuts a clipped backdrop blur's input off at the clip, and iOS's frost reads past the lens. */
const FROST_MASK = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='${SWITCH_FROST_BOX.width}' height='${SWITCH_FROST_BOX.height}'><rect x='${SWITCH_FROST_PAD}' y='${SWITCH_FROST_PAD}' width='${SWITCH_SIZE.liftedWidth}' height='${SWITCH_SIZE.liftedHeight}' rx='${SWITCH_SIZE.liftedHeight / 2}'/></svg>`,
)}")`;

const LENS_CLIP = `inset(${SWITCH_LENS_PAD}px round ${SWITCH_SIZE.liftedHeight / 2}px)`;

const trackX = (track: number) => -567 * (1 - track);

/** See paint: how much more than its scale Chrome weakens a shrunk lens's displacement. */
const CHROME_SHRINK = 1.8;

/** The switch's layers. */
type Layers = { on: HTMLElement | null; fill: HTMLElement | null; lens: HTMLElement | null; frost: HTMLElement | null; shade: HTMLElement | null };

/** The switch's look at a frame of its physics, written straight to its layers (no React in the loop). */
function paint(frame: SwitchFrame, { on, fill, lens, frost, shade }: Layers, filterUrl: string | null) {
  const { thumbWidth, thumbHeight, inset, height: H, liftedWidth, liftedHeight } = SWITCH_SIZE;
  const cx = inset + thumbWidth / 2 + frame.x;
  const cy = H / 2;
  if (on) on.style.transform = `translateX(${trackX(frame.track).toFixed(3)}px)`;
  const up = frame.glass > 0 && !!filterUrl;
  if (fill) {
    fill.style.transform = `translate(${(cx - thumbWidth / 2).toFixed(3)}px, ${(cy - thumbHeight / 2).toFixed(3)}px) scale(${(frame.width / thumbWidth).toFixed(4)}, ${(frame.height / thumbHeight).toFixed(4)})`;
    // No lens yet (its maps on their way): the thumb stays solid, it never shows a raw backdrop.
    fill.style.opacity = up ? String(Math.min(1, Math.max(0, 1 - frame.glass))) : "1";
  }
  // The lens's frame sits on the pixel grid: a sixth of a pt up and left of the thumb's center on @3x, down on @2x.
  const three = typeof window !== "undefined" && window.devicePixelRatio >= 2.5;
  const lx = cx - (three ? 0.17 : 0);
  const ly = cy + (three ? -0.16 : 0.17);
  const sx = (frame.width / liftedWidth).toFixed(4);
  const sy = (frame.height / liftedHeight).toFixed(4);
  // Chrome draws a scaled-down layer's displacement weaker than its scale accounts for: ~scale^1.8 of the map's pt at .62-.88 (swl-field-settle-off, -press-off:
  // the same small map read back .81 at .87, .66 at .78, .5 at .70; iOS's field keeps its pt). Hence the strength.
  const scale = (frame.width / liftedWidth + frame.height / liftedHeight) / 2;
  if (up) setThumbField(filterUrl!, MAP_SCALE, scale ** -CHROME_SHRINK, frame.overshoot, frame.width / liftedWidth, frame.height / liftedHeight, frame.small);
  if (lens) {
    if (!up) {
      lens.style.display = "none";
      lens.style.backdropFilter = "";
    } else {
      lens.style.display = "";
      if (!lens.style.backdropFilter) lens.style.backdropFilter = filterUrl!;
      const { width, height } = SWITCH_LENS_BOX;
      lens.style.transform = `translate(${(lx - width / 2).toFixed(3)}px, ${(ly - height / 2).toFixed(3)}px) scale(${sx}, ${sy})`;
    }
  }
  if (frost) {
    // The layer's scale scales its backdrop blur too: iOS's radius is on the screen (as the Slider's).
    const sigma = (frame.frost * SWITCH_PHYSICS.frostSigma * 2 * liftedWidth * liftedHeight) / (frame.width * liftedHeight + frame.height * liftedWidth);
    if (!up || sigma < 0.05) {
      frost.style.display = "none";
      frost.style.backdropFilter = "";
    } else {
      frost.style.display = "";
      frost.style.backdropFilter = `blur(${sigma.toFixed(2)}px)`;
      const { width, height } = SWITCH_FROST_BOX;
      frost.style.transform = `translate(${(lx - width / 2).toFixed(3)}px, ${(ly - height / 2).toFixed(3)}px) scale(${sx}, ${sy})`;
    }
  }
  if (shade) {
    if (!up) shade.style.display = "none";
    else {
      shade.style.display = "";
      const { width, height } = SWITCH_SHADE_BOX;
      shade.style.opacity = String(Math.min(1, Math.max(0, frame.glass)));
      shade.style.transform = `translate(${(lx - width / 2).toFixed(3)}px, ${(ly - height / 2).toFixed(3)}px) scale(${sx}, ${sy})`;
    }
  }
}

/** The one filter every switch's lens uses, per scheme and display space. */
function sharedFilter(maps: SwitchMaps, scheme: "light" | "dark"): string {
  const { width, height, bleed } = SWITCH_LENS_BOX;
  return thumbFilter({ id: `glass-switch-lens-${scheme}`, defsClass: "glass-switch__defs", width, height, bleed, maps, mapScale: MAP_SCALE, gainScale: GAIN_SCALE, soft: SWITCH_OPTICS.soft });
}

/** A switch nobody sees, through a touch (engine/warmup.ts). */

function warmFrame(u: number): SwitchFrame {
  // u 0..1: lifting in place; moving across, stretched and off the grid; held exactly lifted; letting go and frosting.
  const phase = Math.min(3, Math.floor(u * 4));
  const t = u * 4 - phase;
  const { thumbWidth, thumbHeight, liftedWidth, liftedHeight } = SWITCH_SIZE;
  const lift = [t, 1, 1, 1 - t][phase];
  const stretch = phase === 1 ? 1 + 0.03 * Math.sin(Math.PI * 2 * t) : 1;
  return {
    x: [0, SWITCH_TRAVEL * t + 0.37, SWITCH_TRAVEL, SWITCH_TRAVEL * (1 - t)][phase],
    width: (thumbWidth + (liftedWidth - thumbWidth) * lift) * stretch,
    height: (thumbHeight + (liftedHeight - thumbHeight) * lift) * (2 - stretch),
    glass: [Math.max(0.002, t), 1.1, 1, Math.max(0.002, 1 - t)][phase],
    frost: [6 * (1 - t), 0, 0, 6 * t][phase],
    overshoot: [t, 1 - t, 0, 0][phase],
    small: [1 - t, 0, 0, t][phase],
    track: [0, t, 1, 1 - t][phase],
  };
}

function rehearsal(url: string, shade: string): Rehearsal {
  const span = (className: string, parent: HTMLElement, css: Partial<CSSStyleDeclaration> = {}) => {
    const el = document.createElement("span");
    el.className = className;
    Object.assign(el.style, css);
    parent.appendChild(el);
    return el;
  };
  const root = document.createElement("div");
  root.className = "glass-switch__rehearsal";
  root.setAttribute("aria-hidden", "true");
  root.style.setProperty("--switch-on", "rgb(52, 199, 89)");
  root.style.setProperty("--switch-off", "rgba(60, 60, 67, 0.3)");
  const track = span("glass-switch__track", root);
  const on = span("glass-switch__on", span("glass-switch__clip", track));
  const lens = span("glass-switch__lens", root, { width: `${SWITCH_LENS_BOX.width}px`, height: `${SWITCH_LENS_BOX.height}px`, clipPath: LENS_CLIP });
  const frost = span("glass-switch__lens", root, { width: `${SWITCH_FROST_BOX.width}px`, height: `${SWITCH_FROST_BOX.height}px`, maskImage: FROST_MASK, maskSize: "100% 100%" });
  const shadeEl = span("glass-switch__lens", root, { width: `${SWITCH_SHADE_BOX.width}px`, height: `${SWITCH_SHADE_BOX.height}px`, backgroundImage: `url(${shade})`, backgroundSize: "100% 100%" });
  const fill = span("glass-switch__fill", root);
  return {
    key: `switch ${url}`,
    build: () => root,
    frame(u, opaque) {
      paint(warmFrame(u), { on, fill, lens, frost, shade: shadeEl }, url);
      const px = 1 / window.devicePixelRatio;
      root.style.clipPath = opaque ? `xywh(30px 14px ${px}px ${px}px)` : "";
      for (const el of [track, lens, frost, shadeEl, fill]) el.style.opacity = opaque ? (el === fill || el === shadeEl ? el.style.opacity : "") : String(WARM.alpha);
    },
  };
}

/**
 * Replica of SwiftUI's `Toggle` in the default switch style on iOS 27.2 (a `UISwitch`: same size on every device and at
 * every control size), as a real `<button role="switch">`. Under a finger the thumb is a clear glass droplet that refracts the
 * track and whatever is behind it; the value changes on release (physics.ts).
 */
export function Toggle({ isOn, defaultOn = false, onChange, tint, disabled = false, children, labelsHidden = false, idiom = "phone", className, style, id, "aria-label": ariaLabel }: ToggleProps) {
  const { scheme } = useGlassSettings();
  const colors = SWITCH_COLORS[scheme];
  const [own, setOwn] = useState(defaultOn);
  const value = isOn ?? own;

  const physics = useRef<SwitchPhysics | null>(null);
  const onRef = useRef<HTMLSpanElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);
  const lensRef = useRef<HTMLSpanElement>(null);
  const frostRef = useRef<HTMLSpanElement>(null);
  const shadeRef = useRef<HTMLSpanElement>(null);
  const layers = (): Layers => ({ on: onRef.current, fill: fillRef.current, lens: lensRef.current, frost: frostRef.current, shade: shadeRef.current });
  const frameRef = useRef(0);
  const [maps, setMaps] = useState<SwitchMaps | null>(null);
  const filterUrlRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    filterUrlRef.current = maps ? sharedFilter(maps, scheme) : null;
    if (maps && !disabled && filterUrlRef.current) return rehearse({ ...rehearsal(filterUrlRef.current, maps.shade[scheme]), near: fillRef.current });
  }, [maps, scheme, disabled]);
  const changeRef = useRef(onChange);
  const valueRef = useRef(value);
  useLayoutEffect(() => {
    changeRef.current = onChange;
    valueRef.current = value;
  });
  const pointer = useRef<number | null>(null);
  /** What the finger chose, until the value says so (a controlled `isOn` that refuses leaves it: then the thumb goes back). */
  const chosenRef = useRef<boolean | null>(null);
  const params = idiom === "pad" ? PAD_SWITCH_PHYSICS : SWITCH_PHYSICS;

  useEffect(() => {
    let live = true;
    switchMaps().then(
      (next) => live && setMaps(next),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);

  const drive = useCallback(() => {
    if (frameRef.current) return;
    const tick = (now: number) => {
      const sim = physics.current;
      if (!sim) return;
      const frame = sim.advance(now);
      const chosen = sim.takeChoice();
      if (chosen !== null) {
        chosenRef.current = chosen;
        setOwn(chosen);
        changeRef.current?.(chosen);
      }
      paint(frame, layers(), filterUrlRef.current);
      // A controlled `isOn` that refused the finger's choice: it slides back.
      if (sim.settled && sim.value !== valueRef.current) sim.setState(valueRef.current, now);
      else if (sim.settled) {
        frameRef.current = 0;
        physics.current = null;
        return;
      }
      frameRef.current = requestAnimationFrame(tick);
    };
    frameRef.current = requestAnimationFrame(tick);
  }, []);

  useEffect(
    () => () => {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
    },
    [],
  );

  const ensure = useCallback(() => {
    if (!physics.current) physics.current = new SwitchPhysics(value, performance.now(), params);
    return physics.current;
  }, [value, params]);

  // The value changed with no finger (the keyboard, `isOn` from code): it slides there.
  const shown = useRef(value);
  useLayoutEffect(() => {
    if (shown.current === value) return;
    shown.current = value;
    if (chosenRef.current === value) {
      chosenRef.current = null;
      return;
    }
    const now = performance.now();
    (physics.current ??= new SwitchPhysics(!value, now, params)).setState(value, now);
    drive();
  }, [value, drive, params]);

  // Rest: the layers as the value says, whenever nothing is moving them.
  const rest: SwitchFrame = { x: value ? SWITCH_TRAVEL : 0, width: SWITCH_SIZE.thumbWidth, height: SWITCH_SIZE.thumbHeight, glass: 0, frost: 0, overshoot: 0, small: 0, track: value ? 1 : 0 };
  useLayoutEffect(() => {
    if (!physics.current) paint(rest, layers(), null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const handlers = disabled
    ? {}
    : {
        onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
          if (event.button !== 0 || pointer.current !== null) return;
          pointer.current = event.pointerId;
          touched();
          try {
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch {
            // Synthetic events have no pointer to capture.
          }
          ensure().input(event.timeStamp, event.clientX, "began");
          drive();
        },
        onPointerMove: (event: PointerEvent<HTMLButtonElement>) => {
          if (event.pointerId !== pointer.current) return;
          physics.current?.input(event.timeStamp, event.clientX, "moved");
        },
        onPointerUp: (event: PointerEvent<HTMLButtonElement>) => {
          if (event.pointerId !== pointer.current) return;
          pointer.current = null;
          physics.current?.input(event.timeStamp, event.clientX, "ended");
        },
        onPointerCancel: (event: PointerEvent<HTMLButtonElement>) => {
          if (event.pointerId !== pointer.current) return;
          pointer.current = null;
          physics.current?.input(event.timeStamp, event.clientX, "cancelled");
        },
      };

  const initial = (
    <>
      <span className="glass-switch__track" aria-hidden="true">
        <span className="glass-switch__clip">
          <span ref={onRef} className="glass-switch__on" style={{ transform: `translateX(${trackX(value ? 1 : 0)}px)` }} />
        </span>
      </span>
      <span
        ref={lensRef}
        className="glass-switch__lens"
        aria-hidden="true"
        style={{ display: "none", width: SWITCH_LENS_BOX.width, height: SWITCH_LENS_BOX.height, clipPath: LENS_CLIP }}
      />
      <span
        ref={frostRef}
        className="glass-switch__lens"
        aria-hidden="true"
        style={{ display: "none", width: SWITCH_FROST_BOX.width, height: SWITCH_FROST_BOX.height, maskImage: FROST_MASK, WebkitMaskImage: FROST_MASK, maskSize: "100% 100%" }}
      />
      <span
        ref={shadeRef}
        className="glass-switch__lens"
        aria-hidden="true"
        style={{ display: "none", width: SWITCH_SHADE_BOX.width, height: SWITCH_SHADE_BOX.height, backgroundImage: maps ? `url(${maps.shade[scheme]})` : undefined, backgroundSize: "100% 100%" }}
      />
      <span ref={fillRef} className="glass-switch__fill" aria-hidden="true" style={{ transform: `translate(${SWITCH_SIZE.inset + (value ? SWITCH_TRAVEL : 0)}px, ${SWITCH_SIZE.inset}px)` }} />
    </>
  );

  const label = children != null && !labelsHidden ? children : null;
  return (
    <span
      className={`glass-switch${className ? ` ${className}` : ""}`}
      data-scheme={scheme}
      data-labelled={label ? "" : undefined}
      data-on={value || undefined}
      style={{ ["--switch-on" as string]: tint ?? colors.on, ["--switch-off" as string]: colors.off, color: colors.label, ...style }}
    >
      {label ? <span className="glass-switch__label">{label}</span> : null}
      <button
        type="button"
        id={id}
        role="switch"
        aria-checked={value}
        aria-label={ariaLabel ?? (typeof children === "string" ? children : undefined)}
        disabled={disabled}
        className="glass-switch__control"
        onClick={(event) => {
          // The pointer's release is the action; this is the keyboard and assistive technology.
          if (event.detail !== 0) return;
          const next = !value;
          setOwn(next);
          onChange?.(next);
        }}
        {...handlers}
      >
        {initial}
      </button>
    </span>
  );
}

export const Switch = Toggle;
