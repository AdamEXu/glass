import { GlassProvider, Slider } from "@adamexu/glass";
import { useEffect, useRef } from "react";
import interBold from "../../../../packages/glass/fonts/Inter-Bold.woff2?url";
import { type Ease, ease, Timeline } from "../timeline";

const CAMERA = { width: 480, height: 270 };
const INK = "#0d0d0c";
const PAPER = "#f3f2ee";
const ORANGE = "#ff5a1f";

const SLIDER = { left: 90, top: 226, width: 300 };
const DISC = { cx: 420, cy: 74 };
const STRIPES = { left: 62, top: 214, width: 356, on: 3, off: 4, drift: 0.18 };

const START = 0.25;
const discSize = (value: number) => 60 + 180 * value;

const CONTROL = ".s04-slider .glass-slider__control";
const thumbX = (value: number) => 18.5 + (SLIDER.width - 37) * value;
const track = (x: number) => () => {
  const el = document.querySelector(CONTROL);
  if (!el) throw new Error(`promo: nothing matches ${CONTROL}`);
  const r = el.getBoundingClientRect();
  return { x: r.left + x, y: r.top + 15.5 };
};
const easeIn2: Ease = (t) => t * t;

// Frames are the shot's own (film frame = 540 + frame). The flick is three accelerating moves from a still finger
// (nothing older than the library's 90 ms speed window), released at 87; the throw crosses the end stop on frame 90
// (film 630), overshoots about 8 pt and is back by about 117. Measured against SliderPhysics, see the render's trace.
const timeline = new Timeline();
timeline
  .finger()
  .down(6, track(thumbX(START)))
  .move(20, 56, track(thumbX(START) + 105), ease.inOut)
  .move(84, 87, track(thumbX(START) + 205), easeIn2)
  .up(87);
timeline
  .finger()
  .down(122, track(thumbX(1)))
  .move(136, 156, track(thumbX(1) - 160), ease.inOut)
  .up(164);

export const scene = timeline.scene(60, 180, 4);

const fontFace = `@font-face { font-family: "Promo Inter"; font-weight: 700; font-style: normal; src: url(${interBold}) format("woff2"); }`;

export function SliderMacro() {
  const disc = useRef<HTMLDivElement>(null);
  const bars = useRef<HTMLDivElement>(null);

  const setDisc = (value: number) => {
    const el = disc.current;
    if (!el) return;
    const d = discSize(value);
    el.style.width = el.style.height = `${d}px`;
    el.style.transform = `translate(${DISC.cx - d / 2}px, ${DISC.cy - d / 2}px)`;
  };

  useEffect(() => {
    let id = 0;
    const tick = (now: number) => {
      const shift = -((now * 60) / 1000) * STRIPES.drift;
      const period = STRIPES.on + STRIPES.off;
      if (bars.current) bars.current.style.transform = `translateX(${(((shift % period) + period) % period) - period}px)`;
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <GlassProvider scheme="dark" idiom="phone">
      <style>{fontFace}</style>
      <main style={{ position: "fixed", inset: 0, overflow: "hidden", background: INK, colorScheme: "dark" }}>
        <div
          style={{
            position: "absolute",
            left: `calc(50% - ${CAMERA.width / 2}px)`,
            top: `calc(50% - ${CAMERA.height / 2}px)`,
            width: CAMERA.width,
            height: CAMERA.height,
          }}
        >
          <div style={{ position: "absolute", left: STRIPES.left, top: STRIPES.top, width: STRIPES.width, bottom: -40, overflow: "hidden" }}>
            <div
              ref={bars}
              style={{
                position: "absolute",
                inset: 0,
                right: -2 * (STRIPES.on + STRIPES.off),
                background: `repeating-linear-gradient(90deg, ${PAPER} 0 ${STRIPES.on}px, transparent ${STRIPES.on}px ${STRIPES.on + STRIPES.off}px)`,
              }}
            />
          </div>
          <div
            ref={(el) => {
              disc.current = el;
              setDisc(START);
            }}
            style={{ position: "absolute", left: 0, top: 0, borderRadius: "50%", background: ORANGE }}
          />
          <h1
            style={{
              position: "absolute",
              left: 32,
              top: 28,
              margin: 0,
              display: "flex",
              flexDirection: "column",
              font: `700 84px/0.88 "Promo Inter", Inter, sans-serif`,
              letterSpacing: "-0.058em",
              paddingTop: "0.06em",
              color: PAPER,
              whiteSpace: "nowrap",
            }}
          >
            <span>the way</span>
            <span>it moves.</span>
          </h1>
          <div style={{ position: "absolute", left: SLIDER.left, top: SLIDER.top, width: SLIDER.width }}>
            <Slider className="s04-slider" aria-label="Disc size" defaultValue={START} tint={ORANGE} onChange={setDisc} />
          </div>
        </div>
      </main>
    </GlassProvider>
  );
}
