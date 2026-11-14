"use client";

import { type AriaAttributes, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useOpenState } from "../internal/open-state";
import { GlassEffect } from "../internal/primitive";
import { useGlassSettings, useIdiom } from "../internal/settings";
import { MenuAnchor } from "../menu/Menu";
import type { MenuNode } from "../menu/nodes";
import { PopoverWith } from "../presentation/Presentation";
import { SegmentedControl } from "../segmented/SegmentedControl";
import { Sheet } from "../sheet/Sheet";
import { type ColorSpaceName, css, fromSpace, GRID, inSpace, parseColor, type RGBA, serialize, spectrumAt, spectrumOf, toHex, WELL_RING } from "./color";
import { Icon } from "./icons";
import { COLOR } from "./metrics";

type Tab = "Grid" | "Spectrum" | "Sliders";
const TABS: { value: Tab; label: string }[] = [
  { value: "Grid", label: "Grid" },
  { value: "Spectrum", label: "Spectrum" },
  { value: "Sliders", label: "Sliders" },
];
const SAVED = ["#000000", "#0061FD", "#32C759", "#FFCC02", "#FF3A30"];
const SHEET_DETENTS = [{ height: COLOR.detent }];
// iOS keeps the last tab between openings, for every colour picker.
let lastTab: Tab = "Grid";

const RING = `conic-gradient(from 0deg, ${WELL_RING.join(", ")}, ${WELL_RING[0]})`;

const checker = (scheme: string) => {
  const [a, b] = scheme === "dark" ? ["#1e1e20", "#d8d8da"] : ["#ebebf0", "#d6d6da"];
  return `repeating-conic-gradient(${a} 0 25%, ${b} 0 50%) 0 0 / ${COLOR.check * 2}px ${COLOR.check * 2}px`;
};

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/** Drawn once on a plain sRGB canvas: Chrome manages it onto the display, so it's the same colour on a P3 screen as on an sRGB one. */
function SpectrumCanvas({ radius }: { radius: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d", { colorSpace: "srgb" });
    if (!el || !ctx) return;
    const { width: w, height: h } = el;
    const image = ctx.createImageData(w, h, { colorSpace: "srgb" });
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const [r, g, b] = spectrumAt((x + 0.5) / w, (y + 0.5) / h);
        const o = (y * w + x) * 4;
        image.data[o] = r;
        image.data[o + 1] = g;
        image.data[o + 2] = b;
        image.data[o + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  }, []);
  return <canvas ref={canvas} className="glass-color-spectrum__canvas" width={372} height={308} style={{ borderRadius: radius }} aria-hidden="true" />;
}

function usePointerDrag(onAt: (x: number, y: number, phase: "down" | "move" | "up") => void) {
  const latest = useRef(onAt);
  useLayoutEffect(() => {
    latest.current = onAt;
  });
  return useCallback((event: ReactPointerEvent<HTMLElement>) => {
    if (event.button > 0) return;
    const el = event.currentTarget;
    const at = (e: { clientX: number; clientY: number }, phase: "down" | "move" | "up") => {
      const box = el.getBoundingClientRect();
      latest.current((e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height, phase);
    };
    const id = event.pointerId;
    event.preventDefault();
    at(event, "down");
    const move = (m: PointerEvent) => m.pointerId === id && at(m, "move");
    const up = (m: PointerEvent) => {
      if (m.pointerId !== id) return;
      at(m, "up");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }, []);
}

function GridTab({ value, onPick }: { value: RGBA; onPick: (c: RGBA) => void }) {
  const ids = useId();
  const hex = `#${toHex(value)}`;
  let here: [number, number] | null = null;
  GRID.forEach((row, r) =>
    row.forEach((c, k) => {
      if (c === hex) here = [r, k];
    }),
  );
  const at = here as [number, number] | null;
  const pickAt = (x: number, y: number) => {
    const r = Math.floor(clamp(y, 0, 0.9999) * 10);
    const k = Math.floor(clamp(x, 0, 0.9999) * 12);
    onPick({ ...parseColor(GRID[r][k]), a: value.a });
  };
  const down = usePointerDrag((x, y) => pickAt(x, y));
  const key = (e: ReactKeyboardEvent) => {
    const by: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    const d = by[e.key];
    if (!d) return;
    e.preventDefault();
    const [r, k] = at ?? [0, 0];
    onPick({ ...parseColor(GRID[clamp(r + d[0], 0, 9)][clamp(k + d[1], 0, 11)]), a: value.a });
  };
  return (
    <div className="glass-color-box glass-color-grid" role="listbox" aria-label="Color grid" tabIndex={0} onPointerDown={down} onKeyDown={key} aria-activedescendant={at ? `${ids}-${at[0]}-${at[1]}` : undefined}>
      <div className="glass-color-grid__cells">
        {GRID.flatMap((row, r) => row.map((c, k) => <span key={`${r}-${k}`} id={`${ids}-${r}-${k}`} role="option" aria-selected={!!at && at[0] === r && at[1] === k} aria-label={c} style={{ background: c }} />))}
      </div>
      {at ? <span className="glass-color-grid__selected" style={{ left: `${(at[1] / 12) * 100}%`, top: `${(at[0] / 10) * 100}%`, background: GRID[at[0]][at[1]] }} /> : null}
    </div>
  );
}

function SpectrumTab({ value, onPick, scheme }: { value: RGBA; onPick: (c: RGBA) => void; scheme: string }) {
  // Where the finger put it, while that's still the colour; another colour: where it lies.
  const [own, setOwn] = useState<{ u: number; v: number; hex: string } | null>(null);
  const hex = toHex(value);
  const pos = useMemo(() => (own?.hex === hex ? own : spectrumOf(parseColor(hex))), [hex, own]);
  const pickAt = (u: number, v: number) => {
    const x = clamp(u);
    const y = clamp(v);
    const [r, g, b] = spectrumAt(x, y);
    const c = { r: Math.round(r) / 255, g: Math.round(g) / 255, b: Math.round(b) / 255, a: value.a };
    setOwn({ u: x, v: y, hex: toHex(c) });
    onPick(c);
  };
  const down = usePointerDrag((x, y) => pickAt(x, y));
  const key = (e: ReactKeyboardEvent) => {
    const by: Record<string, [number, number]> = { ArrowUp: [0, -0.02], ArrowDown: [0, 0.02], ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0] };
    const d = by[e.key];
    if (!d) return;
    e.preventDefault();
    pickAt(pos.u + d[0], pos.v + d[1]);
  };
  return (
    <div className="glass-color-box glass-color-spectrum" role="slider" aria-label="Color spectrum" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pos.v * 100)} aria-valuetext={`#${hex}`} tabIndex={0} onPointerDown={down} onKeyDown={key}>
      <SpectrumCanvas radius={COLOR.boxRadius} />
      <span className="glass-color-spectrum__ring" style={{ left: `${pos.u * 100}%`, top: `${pos.v * 100}%`, background: css(value, 1), borderColor: scheme === "dark" ? "#000" : "#fff" }} />
    </div>
  );
}

function NumberField({ value, onCommit, width, label, suffix, inputMode }: { value: string; onCommit: (t: string) => void; width: number; label: string; suffix?: string; inputMode: "numeric" | "text" }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      className="glass-color-field"
      style={{ width }}
      aria-label={label}
      value={draft ?? value + (suffix ?? "")}
      inputMode={inputMode}
      spellCheck={false}
      autoComplete="off"
      onFocus={(e) => {
        setDraft(value);
        const el = e.target;
        requestAnimationFrame(() => el.select());
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== null) onCommit(draft);
        setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key !== "Escape") e.stopPropagation();
      }}
    />
  );
}

/** A track and its thumb: held, the thumb becomes a lens. Only the thumb takes a touch. */
function Track({ label, value, track, thumb, onChange, text, onText, field, scheme, trackWidth }: { trackWidth: number; label: string; value: number; track: string; thumb: string; onChange: (v: number) => void; text: string; onText: (t: string) => void; field: { max: number; suffix?: string }; scheme: string }) {
  const [held, setHeld] = useState(false);
  const left = COLOR.thumb / 2 + value * (trackWidth - COLOR.thumb);
  const grip = useRef<{ at: number; value: number; moved: boolean } | null>(null);
  const down = usePointerDrag((x, _y, phase) => {
    const at = x * trackWidth;
    // Past a gate the value runs at 1/(track + thumb) per pt, so the thumb slips behind the finger (as the Slider's).
    if (phase === "down") grip.current = Math.abs(at - left) <= COLOR.thumbReach ? { at, value, moved: false } : null;
    const g = grip.current;
    if (!g) return;
    setHeld(phase !== "up");
    const dx = at - g.at;
    if (!g.moved && Math.abs(dx) < COLOR.gate) return;
    if (!g.moved) {
      g.moved = true;
      g.at += Math.sign(dx) * COLOR.gate;
    }
    onChange(clamp(g.value + (at - g.at) / (trackWidth + COLOR.thumb)));
  });
  const key = (e: ReactKeyboardEvent) => {
    const by: Record<string, number> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 };
    if (e.key in by) {
      e.preventDefault();
      onChange(clamp(value + by[e.key] / field.max));
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      onChange(e.key === "Home" ? 0 : 1);
    }
  };
  return (
    <div className="glass-color-track-row">
      <div className="glass-color-caption" aria-hidden="true">
        {label}
      </div>
      <div className="glass-color-track-line">
        <div className="glass-color-track" role="slider" aria-label={label} aria-valuemin={0} aria-valuemax={field.max} aria-valuenow={Math.round(value * field.max)} tabIndex={0} onPointerDown={down} onKeyDown={key} style={{ background: track }}>
          {held ? <span className="glass-color-thumb-lens" data-scheme={scheme} style={{ left, "--glass-lens-rim": thumb } as CSSProperties} /> : <span className="glass-color-thumb" style={{ left, background: thumb }} />}
        </div>
        <NumberField value={text} onCommit={onText} width={COLOR.field} label={label} suffix={field.suffix} inputMode="numeric" />
      </div>
    </div>
  );
}

function SlidersTab({ value, onPick, scheme, space, setSpace, trackWidth }: { trackWidth: number; value: RGBA; onPick: (c: RGBA) => void; scheme: string; space: ColorSpaceName; setSpace: (s: ColorSpaceName) => void }) {
  const shown = inSpace(value, space);
  const spaceItems = useMemo<MenuNode[]>(() => [{ kind: "section", title: "Color Space", items: (["sRGB", "Display P3"] as const).map((s) => ({ kind: "button" as const, title: s, text: s, checkable: true, checked: s === space, action: () => setSpace(s) })) }], [space, setSpace]);
  const channels: { key: "r" | "g" | "b"; label: string }[] = [
    { key: "r", label: "RED" },
    { key: "g", label: "GREEN" },
    { key: "b", label: "BLUE" },
  ];
  const end = (c: RGBA) => {
    const clip = (v: number) => clamp(v).toFixed(4);
    return space === "sRGB" ? `color(srgb ${clip(c.r)} ${clip(c.g)} ${clip(c.b)})` : `color(display-p3 ${clip(c.r)} ${clip(c.g)} ${clip(c.b)})`;
  };
  const via = space === "sRGB" ? "srgb" : "display-p3";
  const set = (key: "r" | "g" | "b", v: number) => onPick(fromSpace({ ...shown, [key]: v }, space));
  return (
    <div className="glass-color-sliders">
      {channels.map(({ key, label }) => (
        <Track
          key={key}
          trackWidth={trackWidth}
          label={label}
          scheme={scheme}
          value={clamp(shown[key])}
          track={`linear-gradient(to right in ${via}, ${end({ ...shown, [key]: 0 })}, ${end({ ...shown, [key]: 1 })})`}
          thumb={css(value, 1)}
          onChange={(v) => set(key, Math.round(v * 255) / 255)}
          text={String(Math.round(clamp(shown[key]) * 255))}
          onText={(t) => {
            const n = parseInt(t, 10);
            if (!Number.isNaN(n)) set(key, clamp(n / 255));
          }}
          field={{ max: 255 }}
        />
      ))}
      <div className="glass-color-hex">
        <MenuAnchor items={spaceItems} order="fixed" aria-label="Color Space">
          {(source) => (
            <button {...source} type="button" className="glass-color-hex__label">
              {space === "sRGB" ? "sRGB Hex Color #" : "Display P3 Hex Color #"}
            </button>
          )}
        </MenuAnchor>
        <NumberField
          value={toHex(shown)}
          label={`${space} hex color`}
          width={COLOR.hexField}
          inputMode="text"
          onCommit={(t) => {
            const m = /^#?([0-9a-f]{6})$/i.exec(t.trim());
            if (m) onPick(fromSpace({ ...parseColor(m[1]), a: value.a }, space));
          }}
        />
      </div>
    </div>
  );
}

function HeadButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <GlassEffect shape={{ type: "capsule" }} width={44} height={44} glass={{ interactive: true }} scales margin={20}>
      <button type="button" className="glass-color-head__hit" aria-label={label} disabled={disabled} onClick={onClick}>
        {children}
      </button>
    </GlassEffect>
  );
}

type EyeDropperCtor = new () => { open: () => Promise<{ sRGBHex: string }> };

/** The sheet's content, 402 wide on a phone (the sheet scales it to its float), the popover's 387 on an iPad. */
function ColorSheetContent({ value, onChange, supportsOpacity, onClose, scheme, kind, saved, onSave, space, setSpace }: { value: RGBA; onChange: (c: RGBA) => void; supportsOpacity: boolean; onClose: () => void; scheme: string; kind: "sheet" | "popover"; saved: string[]; onSave: (hex: string) => void; space: ColorSpaceName; setSpace: (s: ColorSpaceName) => void }) {
  const [tab, setTab] = useState<Tab>(lastTab);
  const [eye, setEye] = useState<EyeDropperCtor | null>(null);
  useEffect(() => {
    const ctor = (window as unknown as { EyeDropper?: EyeDropperCtor }).EyeDropper;
    if (ctor) setEye(() => ctor);
  }, []);
  const dropper = async () => {
    if (!eye) return;
    try {
      const r = await new eye().open();
      onChange({ ...parseColor(r.sRGBHex), a: value.a });
    } catch {
      // Dismissed.
    }
  };
  const hexNow = `#${toHex(value)}`;
  const metrics = kind === "sheet" ? COLOR.phone : COLOR.popover;
  return (
    <div className="glass-color-sheet" data-scheme={scheme} data-kind={kind}>
      <div className="glass-color-head">
        {kind === "sheet" ? (
          <span className="glass-color-head__button" style={{ left: 16 }}>
            <HeadButton label="Close" onClick={onClose}>
              <Icon name="x" size={24} strokeWidth={2} />
            </HeadButton>
          </span>
        ) : null}
        <div className="glass-color-head__title">Color</div>
        <span className="glass-color-head__button" style={{ right: 16 }}>
          <HeadButton label="Pick a color from the screen" disabled={!eye} onClick={dropper}>
            <Icon name="pipette" size={24} strokeWidth={2} />
          </HeadButton>
        </span>
      </div>
      <div className="glass-color-tabs" style={{ width: metrics.inner }}>
        <SegmentedControl
          items={TABS}
          value={tab}
          onValueChange={(t) => {
            lastTab = t;
            setTab(t);
          }}
          aria-label="Way of choosing a color"
        />
      </div>
      <div className="glass-color-body">{tab === "Grid" ? <GridTab value={value} onPick={onChange} /> : tab === "Spectrum" ? <SpectrumTab value={value} onPick={onChange} scheme={scheme} /> : <SlidersTab value={value} onPick={onChange} scheme={scheme} space={space} setSpace={setSpace} trackWidth={metrics.trackWidth} />}</div>
      {supportsOpacity ? (
        <div className="glass-color-opacity">
          <Track
            trackWidth={metrics.trackWidth}
            label="OPACITY"
            scheme={scheme}
            value={value.a}
            track={`linear-gradient(to right, ${css(value, 0)}, ${css(value, 1)}), ${checker(scheme)}`}
            thumb={css(value, 1)}
            onChange={(v) => onChange({ ...value, a: Math.round(v * 100) / 100 })}
            text={String(Math.round(value.a * 100))}
            onText={(t) => {
              const n = parseInt(t, 10);
              if (!Number.isNaN(n)) onChange({ ...value, a: clamp(n / 100) });
            }}
            field={{ max: 100, suffix: "%" }}
          />
        </div>
      ) : null}
      <div className="glass-color-divider" />
      <div className="glass-color-swatch" style={{ background: value.a < 1 ? `linear-gradient(135deg, ${css(value, 1)} 50%, ${css(value)} 50%), ${checker(scheme)}` : css(value, 1) }} aria-hidden="true" />
      <div className="glass-color-saved" role="listbox" aria-label="Saved colors">
        {saved.map((c, i) => (
          <button key={`${c}-${i}`} type="button" className="glass-color-dot" role="option" aria-selected={c === hexNow} aria-label={c} data-selected={c === hexNow || undefined} style={{ "--glass-dot": c } as CSSProperties} onClick={() => onChange({ ...parseColor(c), a: value.a })} />
        ))}
        <button type="button" className="glass-color-dot glass-color-dot--add" aria-label="Save this color" onClick={() => onSave(hexNow)}>
          <Icon name="plus" size={21} strokeWidth={2.4} />
        </button>
      </div>
    </div>
  );
}

export type ColorPickerProps = AriaAttributes & {
  /** `#RRGGBB`, `#RRGGBBAA`, or `color(display-p3 r g b / a)`; `#RGB` and `rgb()` are read too. */
  value?: string;
  defaultValue?: string;
  /** `#RRGGBB` (with `AA` when not opaque), or `color(display-p3 ...)` for a colour past sRGB. */
  onValueChange?: (color: string) => void;
  supportsOpacity?: boolean;
  disabled?: boolean;
  label?: ReactNode;
  children?: ReactNode;
  labelHidden?: boolean;
  /** A hidden input holding the value as `onValueChange` gives it. */
  name?: string;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  id?: string;
  className?: string;
  style?: CSSProperties;
};

/**
 * SwiftUI's `ColorPicker`: a label and the well (a swatch in a rainbow ring). Its sheet (a popover on an iPad) has the grid,
 * the spectrum and the sliders, opacity, saved colours and Chrome's eyedropper.
 */
export function ColorPicker({ value: given, defaultValue, onValueChange, supportsOpacity = true, disabled = false, label, children, labelHidden = false, name, open, defaultOpen, onOpenChange, id, className, style, ...aria }: ColorPickerProps) {
  const { scheme } = useGlassSettings();
  const regular = useIdiom() === "pad";
  const wellRef = useRef<HTMLButtonElement>(null);
  const [own, setOwn] = useState(() => parseColor(defaultValue ?? given));
  const [isOpen, setOpen] = useOpenState(open, defaultOpen, onOpenChange);
  const [saved, setSaved] = useState(SAVED);
  const [space, setSpace] = useState<ColorSpaceName>("sRGB");
  const value = given !== undefined ? parseColor(given) : own;
  const latest = useRef(onValueChange);
  useLayoutEffect(() => {
    latest.current = onValueChange;
  });
  const change = useCallback((c: RGBA) => {
    setOwn(c);
    latest.current?.(serialize(c));
  }, []);
  const labelId = useId();
  const dialogId = useId();
  const title = label ?? children;
  const labelledBy = aria["aria-labelledby"] ?? (title ? labelId : undefined);
  const close = () => setOpen(false);
  const content = <ColorSheetContent kind={regular ? "popover" : "sheet"} value={value} onChange={change} supportsOpacity={supportsOpacity} scheme={scheme} onClose={close} saved={saved} onSave={(hex) => setSaved((s) => [...s, hex])} space={space} setSpace={setSpace} />;
  return (
    <div id={id} className={className ? `glass-picker glass-color-row ${className}` : "glass-picker glass-color-row"} data-scheme={scheme} style={style}>
      {title ? (
        <span id={labelId} className="glass-picker-label" hidden={labelHidden || undefined}>
          {title}
        </span>
      ) : null}
      <button
        ref={wellRef}
        type="button"
        className="glass-color-well"
        data-big={regular || undefined}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={isOpen && !regular ? dialogId : undefined}
        aria-label={aria["aria-label"] ?? (labelledBy ? undefined : "Color")}
        aria-labelledby={labelledBy}
        aria-describedby={`${labelId}-value`}
        style={{ background: RING }}
        onClick={() => setOpen(true)}
      >
        <span className="glass-color-well__gap" />
        <span className="glass-color-well__fill" style={{ background: css(value) }} />
      </button>
      <span id={`${labelId}-value`} hidden>
        {serialize(value)}
      </span>
      {name ? <input type="hidden" name={name} value={serialize(value)} disabled={disabled} /> : null}
      {regular ? (
        <PopoverWith anchor={wellRef} open={isOpen} onOpenChange={setOpen} compactAdaptation="popover" minTop={COLOR.popover.minTop} aria-label="Color">
          {content}
        </PopoverWith>
      ) : (
        <Sheet id={dialogId} open={isOpen} onOpenChange={setOpen} detents={SHEET_DETENTS} dragIndicator="hidden" aria-label="Color">
          {content}
        </Sheet>
      )}
    </div>
  );
}
