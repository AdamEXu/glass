"use client";

import { Pipette, Plus, X } from "lucide-react";
import { type CSSProperties, type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { setThumbField } from "../engine/thumbLens";
import { GlassEffect } from "../GlassEffect";
import { useGlassSettings } from "../GlassProvider";
import { MenuAnchor, type MenuNode } from "../menu/Menu";
import { usePresentationEnvironment } from "../presentation/layer";
import { Popover } from "../presentation/Presentation";
import { SegmentedPicker } from "../segmented/SegmentedPicker";
import { Sheet } from "../sheet/Sheet";
import { type ColorSpaceName, css, fromSpace, GRID, inSpace, parseColor, type RGBA, serialize, spectrumAt, spectrumOf, toHex, WELL_RING } from "./color";
import { type ColorLensMaps, colorLens, LENS_BOX, LENS_MAP_SCALE, SHADE_BOX } from "./colorLens";
import { COLOR } from "./metrics";
import "./pickers.css";

type Tab = "Grid" | "Spectrum" | "Sliders";
const SAVED = ["#000000", "#0061FD", "#32C759", "#FFCC02", "#FF3A30"];
const SHEET_DETENTS = [{ height: COLOR.detent }];
const DUO_DETENTS = [{ height: COLOR.duo.detent }];
let lastTab: Tab = "Grid";

function ringGradient() {
  return `conic-gradient(from 0deg, ${WELL_RING.join(", ")}, ${WELL_RING[0]})`;
}

/** The checks under a color with alpha: scheme's. */
const checker = (scheme: string) => {
  const [a, b] = scheme === "dark" ? ["#1e1e20", "#d8d8da"] : ["#ebebf0", "#d6d6da"];
  return `repeating-conic-gradient(${a} 0 25%, ${b} 0 50%) 0 0 / ${COLOR.check * 2}px ${COLOR.check * 2}px`;
};

let spectrumImage: { width: number; height: number; image: ImageData } | null = null;

/** The spectrum, drawn once per pixel on a canvas that's plain sRGB: Chrome manages it into the display's colors, so it's the same color on a P3 screen as an sRGB one. */
function SpectrumCanvas({ radius }: { radius: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d", { colorSpace: "srgb" });
    if (!el || !ctx) return;
    const { width: w, height: h } = el;
    if (!spectrumImage || spectrumImage.width !== w || spectrumImage.height !== h) {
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
      spectrumImage = { width: w, height: h, image };
    }
    ctx.putImageData(spectrumImage.image, 0, 0);
  }, []);
  return <canvas ref={canvas} className="color-spectrum__canvas" width={372} height={308} style={{ borderRadius: radius }} aria-hidden="true" />;
}

function usePointerDrag(onAt: (x: number, y: number, phase: "down" | "move" | "up") => void) {
  const latest = useRef(onAt);
  useLayoutEffect(() => {
    latest.current = onAt;
  });
  return useCallback((event: React.PointerEvent<HTMLElement>) => {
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

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

function GridTab({ value, onPick }: { value: RGBA; onPick: (c: RGBA) => void }) {
  const hex = `#${toHex(value)}`;
  let at: [number, number] | null = null;
  GRID.forEach((row, r) => row.forEach((c, k) => {
    if (c === hex) at = [r, k];
  }));
  const pickAt = (x: number, y: number) => {
    const r = Math.floor(clamp(y, 0, 0.9999) * 10);
    const k = Math.floor(clamp(x, 0, 0.9999) * 12);
    const c = parseColor(GRID[r][k]);
    onPick({ ...c, a: value.a });
  };
  const down = usePointerDrag((x, y) => pickAt(x, y));
  const here = at as [number, number] | null;
  const key = (e: React.KeyboardEvent) => {
    const by: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    const d = by[e.key];
    if (!d) return;
    e.preventDefault();
    const [r, k] = here ?? [0, 0];
    onPick({ ...parseColor(GRID[clamp(r + d[0], 0, 9)][clamp(k + d[1], 0, 11)]), a: value.a });
  };
  return (
    <div className="color-box color-grid" role="listbox" aria-label="Color grid" tabIndex={0} onPointerDown={down} onKeyDown={key} aria-activedescendant={here ? `cell-${here[0]}-${here[1]}` : undefined}>
      <div className="color-grid__cells">
        {GRID.flatMap((row, r) => row.map((c, k) => <span key={`${r}-${k}`} id={`cell-${r}-${k}`} role="option" aria-selected={!!here && here[0] === r && here[1] === k} aria-label={c} style={{ background: c }} />))}
      </div>
      {here ? <span className="color-grid__selected" style={{ left: `${(here[1] / 12) * 100}%`, top: `${(here[0] / 10) * 100}%`, background: GRID[here[0]][here[1]] }} /> : null}
    </div>
  );
}

function SpectrumTab({ value, onPick, scheme }: { value: RGBA; onPick: (c: RGBA) => void; scheme: string }) {
  // Where the finger put it, while that's still the color; another color: where it lies.
  const [own, setOwn] = useState<{ u: number; v: number; hex: string } | null>(null);
  const hex = toHex(value);
  const found = useMemo(() => (own?.hex === hex ? own : spectrumOf(parseColor(hex))), [hex, own]);
  const pos = found;
  const pickAt = (u: number, v: number) => {
    const x = clamp(u);
    const y = clamp(v);
    const [r, g, b] = spectrumAt(x, y);
    const c = { r: Math.round(r) / 255, g: Math.round(g) / 255, b: Math.round(b) / 255, a: value.a };
    setOwn({ u: x, v: y, hex: toHex(c) });
    onPick(c);
  };
  const down = usePointerDrag((x, y) => pickAt(x, y));
  const key = (e: React.KeyboardEvent) => {
    const by: Record<string, [number, number]> = { ArrowUp: [0, -0.02], ArrowDown: [0, 0.02], ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0] };
    const d = by[e.key];
    if (!d) return;
    e.preventDefault();
    pickAt(pos.u + d[0], pos.v + d[1]);
  };
  return (
    <div className="color-box color-spectrum" role="slider" aria-label="Color spectrum" aria-valuenow={Math.round(pos.v * 100)} aria-valuetext={`#${hex}`} tabIndex={0} onPointerDown={down} onKeyDown={key}>
      <SpectrumCanvas radius={COLOR.boxRadius} />
      <span className="color-spectrum__ring" style={{ left: `${pos.u * 100}%`, top: `${pos.v * 100}%`, background: css(value, 1), borderColor: scheme === "dark" ? "#000" : "#fff" }} />
    </div>
  );
}

function useLift(ring: React.RefObject<HTMLSpanElement | null>, lens: React.RefObject<HTMLSpanElement | null>, shade: React.RefObject<HTMLSpanElement | null>, scheme: string) {
  const maps = useRef<ColorLensMaps | null>(null);
  const motion = useRef({ lift: 0, from: 0, to: 0, start: 0, frame: 0, mounted: false });
  const repaint = useRef((_lift: number) => {});
  useEffect(() => {
    let live = true;
    motion.current.mounted = true;
    colorLens().then(
      (m) => {
        if (!live) return;
        maps.current = m;
        if (motion.current.lift) repaint.current(motion.current.lift);
      },
      () => undefined,
    );
    const m = motion.current;
    return () => {
      live = false;
      m.mounted = false;
      cancelAnimationFrame(m.frame);
      m.frame = 0;
    };
  }, []);
  const paint = useCallback(
    (lift: number) => {
      const size = COLOR.thumb + (COLOR.lens - COLOR.thumb) * lift;
      const s = size / COLOR.lens;
      const m = lift > 0 ? maps.current : null;
      const up = m !== null;
      const ringEl = ring.current;
      if (ringEl) {
        ringEl.style.transform = up ? `scale(${(size / COLOR.thumb).toFixed(4)})` : "";
        ringEl.style.opacity = up ? String(Math.max(0, 1 - 2.5 * lift)) : "";
      }
      if (m) setThumbField(m.filter, LENS_MAP_SCALE, lift, 0, s, s);
      const lensEl = lens.current;
      if (lensEl) {
        lensEl.style.display = up ? "block" : "";
        if (m) {
          if (!lensEl.style.backdropFilter) lensEl.style.backdropFilter = m.filter;
          lensEl.style.transform = `scale(${s.toFixed(4)})`;
          lensEl.style.backgroundColor = `rgba(255, 255, 255, ${(1.4 * lift * (1 - lift)).toFixed(3)})`;
        }
      }
      const shadeEl = shade.current;
      if (shadeEl) {
        shadeEl.style.display = up ? "block" : "";
        if (m) {
          shadeEl.style.backgroundImage = `url(${m.shade[scheme === "dark" ? "dark" : "light"]})`;
          shadeEl.style.transform = `scale(${s.toFixed(4)})`;
          shadeEl.style.opacity = lift.toFixed(3);
        }
      }
    },
    [ring, lens, shade, scheme],
  );
  useLayoutEffect(() => {
    repaint.current = paint;
  });
  return useCallback(
    (to: 0 | 1) => {
      const m = motion.current;
      if (!m.mounted || (m.to === to && m.frame)) return;
      cancelAnimationFrame(m.frame);
      Object.assign(m, { from: m.lift, to, start: performance.now() });
      const duration = 1000 * (to ? COLOR.lift.grow : COLOR.lift.shrink);
      const tick = (now: number) => {
        const u = Math.min(1, (now - m.start) / duration);
        m.lift = m.from + (m.to - m.from) * (1 - (1 - u) ** 3);
        paint(m.lift);
        m.frame = u < 1 ? requestAnimationFrame(tick) : 0;
      };
      m.frame = requestAnimationFrame(tick);
    },
    [paint],
  );
}

function Track({ label, value, track, onChange, text, onText, field, scheme, trackWidth }: { trackWidth: number; label: string; value: number; track: string; onChange: (v: number) => void; text: string; onText: (t: string) => void; field: { max: number; suffix?: string }; scheme: string }) {
  const [drag, setDrag] = useState<number | null>(null);
  const ring = useRef<HTMLSpanElement>(null);
  const lens = useRef<HTMLSpanElement>(null);
  const shade = useRef<HTMLSpanElement>(null);
  const lift = useLift(ring, lens, shade, scheme);
  const travel = trackWidth - COLOR.thumb;
  const left = COLOR.thumb / 2 + (drag ?? value) * travel;
  const grip = useRef(0);
  const down = usePointerDrag((x, _y, phase) => {
    const at = x * trackWidth;
    if (phase === "down") {
      grip.current = Math.abs(at - left) <= COLOR.thumb / 2 ? at - left : 0;
      lift(1);
    }
    if (phase === "up") {
      setDrag(null);
      lift(0);
      return;
    }
    const f = clamp((at - grip.current - COLOR.thumb / 2) / travel);
    setDrag(f);
    onChange(f);
  });
  const key = (e: React.KeyboardEvent) => {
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
    <div className="color-track-row">
      <div className="color-caption">{label}</div>
      <div className="color-track-line">
        <div className="color-track" role="slider" aria-label={label} aria-valuemin={0} aria-valuemax={field.max} aria-valuenow={Math.round(value * field.max)} tabIndex={0} onPointerDown={down} onKeyDown={key} style={{ background: track }}>
          <span ref={ring} className="color-thumb" style={{ left, borderWidth: COLOR.ring }} aria-hidden="true" />
          <span ref={lens} className="color-lens" style={{ left, width: LENS_BOX, height: LENS_BOX, margin: -LENS_BOX / 2, clipPath: `circle(${COLOR.lens / 2}px)` }} aria-hidden="true" />
          <span ref={shade} className="color-lens color-lens__shade" style={{ left, width: SHADE_BOX, height: SHADE_BOX, margin: -SHADE_BOX / 2 }} aria-hidden="true" />
        </div>
        <NumberField value={text} onCommit={onText} width={COLOR.field} label={label} scheme={scheme} suffix={field.suffix} inputMode="numeric" />
      </div>
    </div>
  );
}

function NumberField({ value, onCommit, width, label, scheme, suffix, inputMode }: { value: string; onCommit: (t: string) => void; width: number; label: string; scheme: string; suffix?: string; inputMode: "numeric" | "text" }) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? value + (suffix ?? "");
  return (
    <input
      className="color-field"
      data-scheme={scheme}
      style={{ width }}
      aria-label={label}
      value={shown}
      inputMode={inputMode}
      spellCheck={false}
      autoComplete="off"
      onFocus={(e) => {
        setDraft(value);
        requestAnimationFrame(() => e.target.select());
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft !== null) onCommit(draft);
        setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        e.stopPropagation();
      }}
    />
  );
}

function SlidersTab({ value, onPick, scheme, space, setSpace, trackWidth }: { trackWidth: number; value: RGBA; onPick: (c: RGBA) => void; scheme: string; space: ColorSpaceName; setSpace: (s: ColorSpaceName) => void }) {
  const shown = inSpace(value, space);
  const spaceItems = useMemo<MenuNode[]>(() => [{ kind: "section", title: "Color Space", items: (["sRGB", "Display P3"] as const).map((s) => ({ kind: "button", title: s, checkable: true, checked: s === space, action: () => setSpace(s) })) }], [space, setSpace]);
  const channels: { key: "r" | "g" | "b"; label: string }[] = [{ key: "r", label: "RED" }, { key: "g", label: "GREEN" }, { key: "b", label: "BLUE" }];
  const end = (c: RGBA) => {
    const clip = (v: number) => clamp(v).toFixed(4);
    return space === "sRGB" ? `color(srgb ${clip(c.r)} ${clip(c.g)} ${clip(c.b)})` : `color(display-p3 ${clip(c.r)} ${clip(c.g)} ${clip(c.b)})`;
  };
  const via = space === "sRGB" ? "srgb" : "display-p3";
  const set = (key: "r" | "g" | "b", v: number) => onPick(fromSpace({ ...shown, [key]: v }, space));
  return (
    <div className="color-sliders">
      {channels.map(({ key, label }) => (
        <Track
          key={key}
          trackWidth={trackWidth}
          label={label}
          scheme={scheme}
          value={clamp(shown[key])}
          track={`linear-gradient(to right in ${via}, ${end({ ...shown, [key]: 0 })}, ${end({ ...shown, [key]: 1 })})`}
          onChange={(v) => set(key, Math.round(v * 255) / 255)}
          text={String(Math.round(clamp(shown[key]) * 255))}
          onText={(t) => {
            const n = parseInt(t, 10);
            if (!Number.isNaN(n)) set(key, clamp(n / 255));
          }}
          field={{ max: 255 }}
        />
      ))}
      <div className="color-hex">
        <MenuAnchor items={spaceItems} order="fixed" aria-label="Color Space">
          {(source) => (
            <button {...source} type="button" className="color-hex__label">
              {space === "sRGB" ? "sRGB Hex Color #" : "Display P3 Hex Color #"}
            </button>
          )}
        </MenuAnchor>
        <NumberField
          value={toHex(shown)}
          label={`${space} hex color`}
          width={COLOR.hexField}
          scheme={scheme}
          inputMode="text"
          onCommit={(t) => {
            const m = /^#?([0-9a-f]{6})$/i.exec(t.trim());
            if (m) {
              const parsed = parseColor(m[1]);
              onPick(fromSpace({ ...parsed, a: value.a }, space));
            }
          }}
        />
      </div>
    </div>
  );
}

/** A glass circle of the sheet's header, pressing like any interactive glass. */
function HeadButton({ label, disabled, onClick, children, size = 44 }: { label: string; disabled?: boolean; onClick: () => void; children: ReactNode; size?: number }) {
  return (
    <GlassEffect shape={{ type: "capsule" }} width={size} height={size} glass={{ interactive: true }} scales margin={20}>
      <button type="button" className="color-head__hit" aria-label={label} disabled={disabled} onClick={onClick}>
        {children}
      </button>
    </GlassEffect>
  );
}

/** The sheet's content, at 402 wide (the sheet scales it to its float). */
function ColorSheetContent({ value, onChange, supportsOpacity, onClose, scheme, kind }: { value: RGBA; onChange: (c: RGBA) => void; supportsOpacity: boolean; onClose: () => void; scheme: string; kind: "sheet" | "popover" | "duo" }) {
  // iOS keeps the last tab and space between openings (and launches).
  const [tab, setTab] = useState<Tab>(lastTab);
  const [space, setSpace] = useState<ColorSpaceName>("sRGB");
  const [saved, setSaved] = useState(SAVED);
  const eye = typeof window !== "undefined" && "EyeDropper" in window;
  const dropper = async () => {
    // Chrome's own loupe stands in for iOS's; what it can read is sRGB. The sheet stays, under it.
    const Eye = (window as unknown as { EyeDropper: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper;
    try {
      const r = await new Eye().open();
      onChange({ ...parseColor(r.sRGBHex), a: value.a });
    } catch {
      /* Dismissed. */
    }
  };
  const hexNow = `#${toHex(value)}`;
  const trackWidth = COLOR[kind === "sheet" ? "phone" : kind].trackWidth;
  return (
    <div className="color-sheet" data-pick-scheme={scheme} data-kind={kind}>
      <div className="color-head">
        {kind !== "popover" ? (
          <span className="color-head__button" style={{ left: 16 }}>
            <HeadButton size={kind === "duo" ? 48 : 44} label="Close" onClick={onClose}><X size={24} strokeWidth={2} /></HeadButton>
          </span>
        ) : null}
        <div className="color-head__title">Color</div>
        <span className="color-head__button" style={{ right: 16 }}>
          <HeadButton size={kind === "duo" ? 48 : 44} label="Pick a color from the screen" disabled={!eye} onClick={dropper}><Pipette size={24} strokeWidth={2} /></HeadButton>
        </span>
      </div>
      <div className="color-tabs" style={{ width: COLOR[kind === "sheet" ? "phone" : kind].inner }}>
        <SegmentedPicker segments={[{ value: "Grid", label: "Grid" }, { value: "Spectrum", label: "Spectrum" }, { value: "Sliders", label: "Sliders" }] as { value: Tab; label: string }[]} selection={tab} onChange={(t) => {
          lastTab = t;
          setTab(t);
        }} aria-label="Way of choosing a color" />
      </div>
      <div className="color-body">
        {tab === "Grid" ? <GridTab value={value} onPick={onChange} /> : tab === "Spectrum" ? <SpectrumTab value={value} onPick={onChange} scheme={scheme} /> : <SlidersTab value={value} onPick={onChange} scheme={scheme} space={space} setSpace={setSpace} trackWidth={trackWidth} />}
      </div>
      {supportsOpacity ? (
        <div className="color-opacity">
          <Track
            trackWidth={trackWidth}
            label="OPACITY"
            scheme={scheme}
            value={value.a}
            track={`linear-gradient(to right, ${css(value, 0)}, ${css(value, 1)}), ${checker(scheme)}`}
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
      <div className="color-divider" />
      <div className="color-swatch" style={{ background: value.a < 1 ? `linear-gradient(135deg, ${css(value, 1)} 50%, ${css(value)} 50%), ${checker(scheme)}` : css(value, 1) }} aria-hidden="true" />
      <div className="color-saved" role="listbox" aria-label="Saved colors">
        {saved.map((c, i) => (
          <button key={`${c}-${i}`} type="button" className="color-dot" role="option" aria-selected={c === hexNow} aria-label={c} data-selected={c === hexNow || undefined} style={{ "--dot": c } as CSSProperties} onClick={() => onChange({ ...parseColor(c), a: value.a })} />
        ))}
        <button type="button" className="color-dot color-dot--add" aria-label="Save this color" onClick={() => setSaved((s) => [...s, hexNow])}>
          <Plus size={21} strokeWidth={2.4} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/**
 * SwiftUI's `ColorPicker(_:selection:supportsOpacity:)`: a label and the well (a swatch in a rainbow ring) whose sheet has the grid,
 * the spectrum and the sliders. `selection` is `#RRGGBB[AA]`, or `color(display-p3 ...)` past sRGB. In a List or Form, give it directly as a row.
 */
export function ColorPicker({ children, selection, defaultSelection, onChange, supportsOpacity = true, disabled = false, labelsHidden = false, style, className }: {
  children?: ReactNode;
  selection?: string;
  defaultSelection?: string;
  onChange?: (color: string) => void;
  supportsOpacity?: boolean;
  disabled?: boolean;
  labelsHidden?: boolean;
  style?: CSSProperties;
  className?: string;
}) {
  const { scheme } = useGlassSettings();
  const { idiom, window: win } = usePresentationEnvironment();
  // iPad and the Duo's inner panel: a popover, not a sheet. (An iPad window of compact width: a sheet.)
  const regular = (idiom === "pad" && (win?.width ?? 1032) >= 668) || idiom === "duoInner";
  const wellRef = useRef<HTMLButtonElement>(null);
  const [own, setOwn] = useState(() => parseColor(defaultSelection ?? selection));
  const [open, setOpen] = useState(false);
  const value = selection !== undefined ? parseColor(selection) : own;
  const change = useCallback(
    (c: RGBA) => {
      setOwn(c);
      onChange?.(serialize(c));
    },
    [onChange],
  );
  const well = (
    <button ref={wellRef} type="button" className="color-well" data-big={regular || undefined} disabled={disabled} aria-haspopup="dialog" aria-expanded={open} aria-label={typeof children === "string" ? children : "Color"} style={{ background: ringGradient() }} onClick={() => setOpen(true)}>
      <span className="color-well__gap" />
      <span className="color-well__fill" style={{ background: css(value) }} />
    </button>
  );
  return (
    <div className={`color-row${className ? ` ${className}` : ""}`} data-pick-scheme={scheme} style={style}>
      {labelsHidden ? null : <span className="list-text">{children}</span>}
      {well}
      {regular ? (
        <Popover isPresented={open} onDismiss={() => setOpen(false)} source={wellRef} compactAdaptation="popover" minTop={32}>
          <ColorSheetContent kind="popover" value={value} onChange={change} supportsOpacity={supportsOpacity} scheme={scheme} onClose={() => setOpen(false)} />
        </Popover>
      ) : (
        <Sheet isPresented={open} onDismiss={() => setOpen(false)} detents={idiom === "duoOuter" ? DUO_DETENTS : SHEET_DETENTS} dragIndicator="hidden" aria-label="Color">
          <ColorSheetContent kind={idiom === "duoOuter" ? "duo" : "sheet"} value={value} onChange={change} supportsOpacity={supportsOpacity} scheme={scheme} onClose={() => setOpen(false)} />
        </Sheet>
      )}
    </div>
  );
}
