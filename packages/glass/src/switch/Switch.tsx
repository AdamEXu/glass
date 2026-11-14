"use client";

import { type AriaAttributes, type CSSProperties, type PointerEvent, type ReactNode, useCallback, useId, useEffect, useLayoutEffect, useRef, useState } from "react";
import { setThumbField, thumbFilter } from "../engine/thumbLens";
import { type Rehearsal, rehearse, touched, WARM } from "../engine/warmup";
import { globalId } from "../internal/ids";
import { useListRow } from "../list/row-context";
import { labelColor } from "../internal/primitive";
import { fallbackStyle } from "../internal/fallback";
import { useReducedMotion } from "../internal/media";
import { useGlassRender, useGlassSettings, useIdiom } from "../internal/settings";
import { now } from "../internal/testing";
import { GAIN_SCALE, MAP_SCALE, SWITCH_FROST_BOX, SWITCH_FROST_PAD, SWITCH_LENS_BOX, SWITCH_LENS_PAD, SWITCH_OPTICS, SWITCH_SHADE_BOX, switchMaps, type SwitchMaps } from "./lens";
import { PAD_SWITCH_PHYSICS, SWITCH_PHYSICS, SWITCH_SIZE, SWITCH_TRAVEL, type SwitchFrame, SwitchPhysics } from "./physics";

export const SWITCH_COLORS = {
  light: { on: "rgb(52, 199, 89)", off: "rgba(60, 60, 67, 0.3)" },
  dark: { on: "rgb(48, 209, 88)", off: "rgba(235, 235, 245, 0.3)" },
};

export type SwitchProps = AriaAttributes & {
  checked?: boolean;
  defaultChecked?: boolean;
  /** Runs when the finger lifts, never during a drag. */
  onCheckedChange?: (checked: boolean) => void;
  tint?: string;
  disabled?: boolean;
  name?: string;
  /** A label before the switch: the two spread across the row, as in a list. */
  children?: ReactNode;
  id?: string;
  className?: string;
  style?: CSSProperties;
};

/** A mask, not a clip: Chrome cuts a clipped backdrop blur's input off at the clip, and iOS's frost reads past the lens. */
const FROST_MASK = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='${SWITCH_FROST_BOX.width}' height='${SWITCH_FROST_BOX.height}'><rect x='${SWITCH_FROST_PAD}' y='${SWITCH_FROST_PAD}' width='${SWITCH_SIZE.liftedWidth}' height='${SWITCH_SIZE.liftedHeight}' rx='${SWITCH_SIZE.liftedHeight / 2}'/></svg>`,
)}")`;

const LENS_CLIP = `inset(${SWITCH_LENS_PAD}px round ${SWITCH_SIZE.liftedHeight / 2}px)`;

/** Past this a reduced-motion press is a swipe to that side, not a toggle. */
const STILL_SWIPE = 10;

const trackX = (track: number) => -567 * (1 - track);

/** Chrome draws a scaled-down layer's displacement weaker than its scale accounts for, by about scale^1.8. */
const CHROME_SHRINK = 1.8;

type Layers = { on: HTMLElement | null; fill: HTMLElement | null; lens: HTMLElement | null; frost: HTMLElement | null; shade: HTMLElement | null; standin?: HTMLElement | null };

function paint(frame: SwitchFrame, { on, fill, lens, frost, shade, standin }: Layers, filterUrl: string | null) {
  const { thumbWidth, thumbHeight, inset, height: H, liftedWidth, liftedHeight } = SWITCH_SIZE;
  const cx = inset + thumbWidth / 2 + frame.x;
  const cy = H / 2;
  if (on) on.style.transform = `translateX(${trackX(frame.track).toFixed(3)}px)`;
  const up = frame.glass > 0 && !!filterUrl;
  const frosted = frame.glass > 0 && !filterUrl && !!standin;
  const thumb = `translate(${(cx - thumbWidth / 2).toFixed(3)}px, ${(cy - thumbHeight / 2).toFixed(3)}px) scale(${(frame.width / thumbWidth).toFixed(4)}, ${(frame.height / thumbHeight).toFixed(4)})`;
  if (fill) {
    fill.style.transform = thumb;
    // Until the lens's maps arrive the thumb stays solid: it never shows a raw backdrop.
    fill.style.opacity = up || frosted ? String(Math.min(1, Math.max(0, 1 - frame.glass))) : "1";
  }
  if (standin) {
    standin.style.display = frosted ? "" : "none";
    if (frosted) {
      standin.style.transform = thumb;
      standin.style.opacity = String(Math.min(1, Math.max(0, frame.glass)));
    }
  }
  // The lens's frame sits on iOS's pixel grid: a sixth of a pt up and left of the thumb's center at 3x, down at 2x.
  const three = typeof window !== "undefined" && window.devicePixelRatio >= 2.5;
  const lx = cx - (three ? 0.17 : 0);
  const ly = cy + (three ? -0.16 : 0.17);
  const sx = (frame.width / liftedWidth).toFixed(4);
  const sy = (frame.height / liftedHeight).toFixed(4);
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
    // The layer's scale scales its backdrop blur too, and iOS's radius is in screen pt.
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

function sharedFilter(maps: SwitchMaps, scheme: "light" | "dark"): string {
  const { width, height, bleed } = SWITCH_LENS_BOX;
  return thumbFilter({ id: globalId(`glass-switch-lens-${scheme}`), defsClass: "glass-switch__defs", width, height, bleed, maps, mapScale: MAP_SCALE, gainScale: GAIN_SCALE, soft: SWITCH_OPTICS.soft });
}

function warmFrame(u: number): SwitchFrame {
  // Four phases: lifting in place; moving across, stretched and off the pixel grid; held lifted; letting go and frosting.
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
 * iOS's switch (the same size on every device and control size), as a `<button role="switch">`. Under a finger the thumb is a
 * clear glass droplet that refracts the track and whatever is behind it; the value changes when the finger lifts.
 */
export function Switch({ checked, defaultChecked = false, onCheckedChange, tint, disabled = false, name, children, id, className, style, ...aria }: SwitchProps) {
  const labelId = useId();
  const listRow = useListRow();
  const labelled = children != null;
  const { scheme, tintAmount } = useGlassSettings();
  const idiom = useIdiom();
  const render = useGlassRender();
  const live = render === "glass";
  const still = useReducedMotion();
  const colors = SWITCH_COLORS[scheme];
  const [own, setOwn] = useState(defaultChecked);
  const value = checked ?? own;

  const physics = useRef<SwitchPhysics | null>(null);
  const onRef = useRef<HTMLSpanElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);
  const lensRef = useRef<HTMLSpanElement>(null);
  const frostRef = useRef<HTMLSpanElement>(null);
  const shadeRef = useRef<HTMLSpanElement>(null);
  const standinRef = useRef<HTMLSpanElement>(null);
  const layers = (): Layers => ({ on: onRef.current, fill: fillRef.current, lens: lensRef.current, frost: frostRef.current, shade: shadeRef.current, standin: standinRef.current });
  const frameRef = useRef(0);
  const [loaded, setMaps] = useState<SwitchMaps | null>(null);
  const maps = live ? loaded : null;
  const filterUrlRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    filterUrlRef.current = maps ? sharedFilter(maps, scheme) : null;
    if (maps && !disabled && filterUrlRef.current) rehearse(rehearsal(filterUrlRef.current, maps.shade[scheme]));
  }, [maps, scheme, disabled]);
  const changeRef = useRef(onCheckedChange);
  const valueRef = useRef(value);
  useLayoutEffect(() => {
    changeRef.current = onCheckedChange;
    valueRef.current = value;
  });
  const pointer = useRef<number | null>(null);
  /** What the finger chose, until the value says so: a controlled `checked` that refuses it sends the thumb back. */
  const chosenRef = useRef<boolean | null>(null);
  const params = idiom === "pad" ? PAD_SWITCH_PHYSICS : SWITCH_PHYSICS;

  useEffect(() => {
    if (!live) return;
    let mounted = true;
    switchMaps().then(
      (next) => mounted && setMaps(next),
      () => undefined,
    );
    return () => {
      mounted = false;
    };
  }, [live]);

  const drive = useCallback(() => {
    if (frameRef.current) return;
    const tick = (time: number) => {
      const sim = physics.current;
      if (!sim) return;
      const frame = sim.advance(time);
      const chosen = sim.takeChoice();
      if (chosen !== null) {
        chosenRef.current = chosen;
        setOwn(chosen);
        changeRef.current?.(chosen);
      }
      paint(frame, layers(), filterUrlRef.current);
      if (sim.settled && sim.value !== valueRef.current) sim.setState(valueRef.current, time);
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
    if (!physics.current) physics.current = new SwitchPhysics(value, now(), params);
    return physics.current;
  }, [value, params]);

  // A value that changed with no finger (the keyboard, `checked` from outside) slides there.
  const shown = useRef(value);
  useLayoutEffect(() => {
    if (shown.current === value) return;
    shown.current = value;
    if (still) {
      chosenRef.current = null;
      cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
      physics.current = null;
      return;
    }
    if (chosenRef.current === value) {
      chosenRef.current = null;
      return;
    }
    const time = now();
    (physics.current ??= new SwitchPhysics(!value, time, params)).setState(value, time);
    drive();
  }, [value, drive, params, still]);

  const rest: SwitchFrame = { x: value ? SWITCH_TRAVEL : 0, width: SWITCH_SIZE.thumbWidth, height: SWITCH_SIZE.thumbHeight, glass: 0, frost: 0, overshoot: 0, small: 0, track: value ? 1 : 0 };
  useLayoutEffect(() => {
    if (!physics.current) paint(rest, layers(), null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const startX = useRef(0);
  const handlers = disabled
    ? {}
    : still
      ? {
          onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
            if (event.button !== 0 || pointer.current !== null) return;
            pointer.current = event.pointerId;
            startX.current = event.clientX;
            try {
              event.currentTarget.setPointerCapture(event.pointerId);
            } catch {
              // Synthetic events have no pointer to capture.
            }
          },
          onPointerUp: (event: PointerEvent<HTMLButtonElement>) => {
            if (event.pointerId !== pointer.current) return;
            pointer.current = null;
            const dx = event.clientX - startX.current;
            const next = Math.abs(dx) > STILL_SWIPE ? dx > 0 : !valueRef.current;
            if (next === valueRef.current) return;
            setOwn(next);
            changeRef.current?.(next);
          },
          onPointerCancel: (event: PointerEvent<HTMLButtonElement>) => {
            if (event.pointerId === pointer.current) pointer.current = null;
          },
        }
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

  return (
    <span
      className={`glass-switch${className ? ` ${className}` : ""}`}
      data-scheme={scheme}
      data-on={value || undefined}
      data-labelled={labelled ? "" : undefined}
      style={{ ["--switch-on" as string]: tint ?? colors.on, ["--switch-off" as string]: colors.off, ...(labelled ? { color: labelColor(scheme) } : null), ...style }}
    >
      {labelled ? (
        <span id={labelId} className="glass-switch__label">
          {children}
        </span>
      ) : null}
      <button
        aria-labelledby={labelled && !aria["aria-label"] ? labelId : undefined}
        {...aria}
        type="button"
        id={id}
        role="switch"
        aria-checked={value}
        disabled={disabled}
        className="glass-switch__control"
        onPointerDownCapture={listRow?.claim}
        onClick={(event) => {
          // A pointer's release is handled by the physics; this is the keyboard and assistive technology.
          if (event.detail !== 0) return;
          const next = !value;
          setOwn(next);
          onCheckedChange?.(next);
        }}
        {...handlers}
      >
        <span className="glass-switch__track" aria-hidden="true">
          <span className="glass-switch__clip">
            <span ref={onRef} className="glass-switch__on" style={{ transform: `translateX(${trackX(value ? 1 : 0)}px)` }} />
          </span>
        </span>
        <span ref={lensRef} className="glass-switch__lens" aria-hidden="true" style={{ display: "none", width: SWITCH_LENS_BOX.width, height: SWITCH_LENS_BOX.height, clipPath: LENS_CLIP }} />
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
        {render === "frost" ? <span ref={standinRef} className="glass-switch__fill glass-switch__standin" aria-hidden="true" style={{ display: "none", ...fallbackStyle("frost", "clear", scheme, tintAmount, undefined, SWITCH_SIZE.thumbHeight) }} /> : null}
        <span ref={fillRef} className="glass-switch__fill" aria-hidden="true" style={{ transform: `translate(${SWITCH_SIZE.inset + (value ? SWITCH_TRAVEL : 0)}px, ${SWITCH_SIZE.inset}px)` }} />
      </button>
      {name !== undefined && value && !disabled ? <input type="hidden" name={name} value="on" /> : null}
    </span>
  );
}
