"use client";

import { Button, Glass, GlassSurface, SegmentedControl, Slider, Switch } from "@adamexu/glass";
import { ArrowUpRight, Check, Copy, Moon, Move, Sun } from "lucide-react";
import { type KeyboardEvent, type PointerEvent, useRef, useState } from "react";
import { GITHUB_URL, INSTALL, VERSION } from "../config";
import { useTheme } from "../theme";
import { useCopy } from "../ui/useCopy";

type Offset = { x: number; y: number };

function useLensDrag() {
  const stage = useRef<HTMLDivElement>(null);
  const lens = useRef<HTMLDivElement>(null);
  const offset = useRef<Offset>({ x: 0, y: 0 });
  const grab = useRef<{ id: number; x: number; y: number; from: Offset } | null>(null);

  const place = (next: Offset) => {
    const s = stage.current;
    const l = lens.current;
    if (!s || !l) return;
    const box = s.getBoundingClientRect();
    const home = { x: l.offsetLeft, y: l.offsetTop };
    const pad = 8;
    const x = Math.min(Math.max(next.x, pad - home.x), box.width - pad - l.offsetWidth - home.x);
    const y = Math.min(Math.max(next.y, pad - home.y), box.height - pad - l.offsetHeight - home.y);
    offset.current = { x, y };
    l.style.transform = x || y ? `translate3d(${x}px, ${y}px, 0)` : "";
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || grab.current) return;
    const target = event.currentTarget;
    const id = event.pointerId;
    grab.current = { id, x: event.clientX, y: event.clientY, from: offset.current };
    target.dataset.dragging = "";
    const move = (e: globalThis.PointerEvent) => {
      const g = grab.current;
      if (!g || e.pointerId !== id) return;
      place({ x: g.from.x + e.clientX - g.x, y: g.from.y + e.clientY - g.y });
    };
    const end = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== id) return;
      grab.current = null;
      delete target.dataset.dragging;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 64 : 16;
    const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (!delta) return;
    event.preventDefault();
    place({ x: offset.current.x + delta[0], y: offset.current.y + delta[1] });
  };
  return { stage, lens, handlers: { onPointerDown, onKeyDown } };
}

export function Hero() {
  const { scheme, setMode, tintAmount, setTintAmount } = useTheme();
  const [clear, setClear] = useState(false);
  const [tintReadout, setTintReadout] = useState<number | null>(null);
  const { stage, lens, handlers } = useLensDrag();
  const [copied, copy] = useCopy();
  const shownTint = tintReadout ?? tintAmount;

  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="wrap hero__eyebrow">
        <span className="tag">@adamexu/glass</span>
        <span className="hero__meta mono">
          v{VERSION} · MIT<span className="hero__react"> · React 19</span>
        </span>
      </div>

      <GlassSurface rigid className="hero__stage" ref={stage}>
        <div className="hero__art" aria-hidden="true">
          <span className="shape shape--disc" />
          <span className="shape shape--block" />
          <span className="shape shape--stripes" />
        </div>
        <h1 id="hero-title" className="hero__title wrap">
          <span className="hero__line">Read it</span>
          <span className="hero__line hero__line--indent">through</span>
          <span className="hero__line">the glass.</span>
        </h1>
        <div ref={lens} className="hero__lens" tabIndex={0} role="group" aria-label="Glass lens. Drag it, or move it with the arrow keys." {...handlers}>
          <Glass className="hero__glass" variant={clear ? "clear" : "regular"} interactive />
        </div>
      </GlassSurface>

      <GlassSurface className="wrap hero__foot">
        <div className="hero__copy">
          <p className="hero__lead">
            Liquid Glass for React. Real refraction, fitted to measurements of iOS and drawn with SVG backdrop filters, in every Chromium browser and in Electron.
          </p>
          <div className="hero__ctas">
            <Button variant="glassProminent" size="large" tint="#ff5a1f" icon={copied ? <Check size={20} strokeWidth={2.5} /> : <Copy size={20} strokeWidth={2.25} />} onClick={() => copy(INSTALL)} aria-label={copied ? "Copied" : `Copy: ${INSTALL}`}>
              <span className="mono hero__install">{INSTALL}</span>
            </Button>
            <Button variant="glass" size="large" icon={<ArrowUpRight size={20} strokeWidth={2.25} />} onClick={() => window.open(GITHUB_URL, "_blank", "noopener")}>
              GitHub
            </Button>
          </div>
        </div>

        <div className="dock" role="group" aria-label="Glass settings for this page">
          <p className="dock__hint">
            <Move size={15} strokeWidth={2.25} aria-hidden="true" />
            Drag the glass. These set the whole page.
          </p>
          <div className="dock__row">
            <span className="dock__label" id="dock-scheme">
              Appearance
            </span>
            <SegmentedControl
              aria-labelledby="dock-scheme"
              className="dock__segmented"
              items={[
                { value: "light", label: "Light", icon: <Sun size={16} strokeWidth={2.25} /> },
                { value: "dark", label: "Dark", icon: <Moon size={16} strokeWidth={2.25} /> },
              ]}
              value={scheme}
              onValueChange={(value) => setMode(value)}
            />
          </div>
          <div className="dock__row">
            <span className="dock__label" id="dock-tint">
              Tint amount
            </span>
            <Slider
              aria-labelledby="dock-tint"
              aria-valuetext={`${Math.round(shownTint * 100)}%`}
              className="dock__slider"
              value={shownTint}
              onValueChange={setTintReadout}
              onValueCommit={(value) => {
                setTintAmount(value);
                setTintReadout(null);
              }}
            />
            <output className="dock__value mono">{Math.round(shownTint * 100)}%</output>
          </div>
          <div className="dock__row">
            <span className="dock__label" id="dock-clear">
              Clear variant
            </span>
            <Switch aria-labelledby="dock-clear" checked={clear} onCheckedChange={setClear} />
          </div>
        </div>
      </GlassSurface>
    </section>
  );
}
