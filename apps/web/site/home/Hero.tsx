"use client";

import { Button, GlassEffect, SegmentedPicker, Slider, Toggle } from "@adamexu/glass";
import { ArrowUpRight, Check, Copy, Moon, Move, Sun } from "lucide-react";
import { type KeyboardEvent, type PointerEvent, useRef, useState } from "react";
import { GITHUB_URL, INSTALL, VERSION } from "../config";
import { useTheme } from "../theme";
import { useBoxSize } from "../ui/useBoxSize";
import { useCopy } from "../ui/useCopy";

type Offset = { x: number; y: number };

function useLensDrag() {
  const stage = useRef<HTMLDivElement>(null);
  const lens = useRef<HTMLDivElement>(null);
  const offset = useRef<Offset>({ x: 0, y: 0 });

  const place = (next: Offset) => {
    const s = stage.current;
    const l = lens.current;
    if (!s || !l) return;
    const pad = 8;
    const homeX = l.offsetLeft - offset.current.x;
    const homeY = l.offsetTop - offset.current.y;
    const x = Math.round(Math.min(Math.max(next.x, pad - homeX), s.clientWidth - pad - l.offsetWidth - homeX));
    const y = Math.round(Math.min(Math.max(next.y, pad - homeY), s.clientHeight - pad - l.offsetHeight - homeY));
    offset.current = { x, y };
    l.style.setProperty("--lens-x", `${x}px`);
    l.style.setProperty("--lens-y", `${y}px`);
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const target = event.currentTarget;
    const id = event.pointerId;
    const x0 = event.clientX;
    const y0 = event.clientY;
    const from = offset.current;
    target.dataset.dragging = "";
    const move = (e: globalThis.PointerEvent) => {
      if (e.pointerId === id) place({ x: from.x + e.clientX - x0, y: from.y + e.clientY - y0 });
    };
    const up = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== id) return;
      delete target.dataset.dragging;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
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

function TintSlider() {
  const { tintAmount, setTintAmount } = useTheme();
  const [readout, setReadout] = useState<number | null>(null);
  const dragging = useRef(false);
  const latest = useRef<number | null>(null);
  const shown = readout ?? tintAmount;
  return (
    <>
      <Slider
        aria-label="Tint amount"
        className="dock__slider"
        value={shown}
        onChange={(value) => {
          latest.current = value;
          if (dragging.current) setReadout(value);
          else setTintAmount(value);
        }}
        onEditingChanged={(editing) => {
          dragging.current = editing;
          if (!editing && latest.current !== null) {
            setTintAmount(latest.current);
            setReadout(null);
          }
        }}
      />
      <output className="dock__value mono">{Math.round(shown * 100)}%</output>
    </>
  );
}

export function Hero() {
  const { scheme, setMode } = useTheme();
  const [clear, setClear] = useState(true);
  const { stage, lens, handlers } = useLensDrag();
  const sizer = useRef<HTMLDivElement>(null);
  const size = useBoxSize(sizer);
  const [copied, copy] = useCopy();

  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="wrap hero__eyebrow">
        <span className="tag">@adamexu/glass</span>
        <span className="hero__meta mono">
          v{VERSION} · MIT<span className="hero__react"> · React 19</span>
        </span>
      </div>

      <div className="hero__stage" ref={stage}>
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
          <div ref={sizer} className="hero__glass">
            {size ? (
              <GlassEffect
                glass={{ variant: clear ? "clear" : "regular", interactive: true }}
                shape={{ type: "capsule" }}
                width={size.width}
                height={size.height}
              />
            ) : null}
          </div>
        </div>
      </div>

      <div className="wrap hero__foot">
        <div className="hero__copy">
          <p className="hero__lead">
            Liquid Glass for React. Real refraction, fitted to measurements of iOS and drawn with SVG backdrop filters, in every Chromium browser and in
            Electron.
          </p>
          <div data-snap className="hero__ctas">
            <Button
              buttonStyle="glassProminent"
              controlSize="large"
              tint="#ff5a1f"
              icon={copied ? Check : Copy}
              onClick={() => copy(INSTALL)}
              aria-label={copied ? "Copied" : `Copy: ${INSTALL}`}
            >
              <span className="mono hero__install">{INSTALL}</span>
            </Button>
            <Button buttonStyle="glass" controlSize="large" icon={ArrowUpRight} onClick={() => window.open(GITHUB_URL, "_blank", "noopener")}>
              GitHub
            </Button>
          </div>
        </div>

        <div data-snap className="dock" role="group" aria-label="Glass settings for this page">
          <p className="dock__hint">
            <Move size={15} strokeWidth={2.25} aria-hidden="true" />
            Drag the glass. These set the whole page.
          </p>
          <div className="dock__row">
            <span className="dock__label" id="dock-scheme">
              Appearance
            </span>
            <SegmentedPicker
              aria-label="Appearance"
              className="dock__segmented"
              segments={[
                { value: "light", label: "Light", icon: <Sun size={17} strokeWidth={2} /> },
                { value: "dark", label: "Dark", icon: <Moon size={17} strokeWidth={2} /> },
              ]}
              selection={scheme}
              onChange={(value) => setMode(value as "light" | "dark")}
            />
          </div>
          <div className="dock__row">
            <span className="dock__label" id="dock-tint">
              Tint amount
            </span>
            <TintSlider />
          </div>
          <div className="dock__row">
            <span className="dock__label" id="dock-clear">
              Clear variant
            </span>
            <Toggle aria-label="Clear variant" isOn={clear} onChange={setClear} />
          </div>
        </div>
      </div>
    </section>
  );
}
