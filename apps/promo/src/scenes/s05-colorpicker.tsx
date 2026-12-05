import { ColorPicker, GlassProvider, PresentationRoot } from "@adamexu/glass";
import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { ease, type Point, Timeline } from "../timeline";

const W = 1280;
const H = 720;
const GROUND = "#0d0d0c";
const PAPER = "#f3f2ee";
const START = "#ff5a1f";

/** Camera rects in the 1280x720 layout, one per pass: 4x for part A, 8x for part B (picked by the viewport the renderer gives). */
const CAMERA = {
  a: { x: 160, y: 0, width: 960, height: 540 },
  b: { x: 637, y: 113, width: 480, height: 270 },
};
const WELL = { x: 644, y: 282, size: 36 };
const DISC = { cx: 720, cy: 450, r: 200 };
const HEADLINE = { x: 208, y: 44, size: 110 };
/** Drift of a whole device px per frame at 4x and 8x: a fractional step snaps to pixels and judders. */
const STRIPES = { x: 1000, on: 6, off: 8, drift: 0.25 };

/** The library's popover rule sets a white field for both schemes, which leaves dark mode's white numbers unreadable. */
const FIELD_FIX = `.s05-stage [data-pick-scheme="dark"].color-sheet[data-kind="popover"] { --pick-field: #1c1c1e; }`;

const fonts = (
  [
    [400, new URL("../../../../packages/glass/fonts/Inter-Regular.woff2", import.meta.url).href],
    [500, new URL("../../../../packages/glass/fonts/Inter-Medium.woff2", import.meta.url).href],
    [600, new URL("../../../../packages/glass/fonts/Inter-SemiBold.woff2", import.meta.url).href],
    [700, new URL("../../../../packages/glass/fonts/Inter-Bold.woff2", import.meta.url).href],
  ] as const
).map(([weight, url]) => new FontFace("Inter", `url(${url}) format("woff2")`, { weight: String(weight) }));

const track = (channel: "RED" | "GREEN" | "BLUE") => document.querySelector<HTMLElement>(`.s05-stage .pres-panel .color-track[aria-label="${channel}"]`);

/** The thumb's centre on a track for a channel value of `level`/255 (Track: left = thumb/2 + value * (width - thumb)). */
const thumbAt =
  (channel: "RED" | "GREEN" | "BLUE", level: number) =>
  (): Point => {
    const el = track(channel);
    if (!el) throw new Error(`s05: no ${channel} track`);
    const r = el.getBoundingClientRect();
    const thumb = r.height;
    return { x: r.left + thumb / 2 + (level / 255) * (r.width - thumb), y: r.top + r.height / 2 };
  };

const timeline = new Timeline();
timeline.at(4, () => document.querySelector<HTMLButtonElement>(".s05-stage .color-well")?.click());
const grab = (channel: "RED" | "GREEN" | "BLUE", from: number, to: number, down: number, moveFrom: number, moveTo: number, up: number) =>
  timeline.finger().down(down, thumbAt(channel, from)).move(moveFrom, moveTo, thumbAt(channel, to), ease.inOut).up(up);
grab("GREEN", 90, 207, 59, 64, 108, 114);
grab("RED", 255, 43, 119, 124, 168, 174);
grab("BLUE", 31, 255, 179, 184, 216, 220);

export const scene = timeline.scene(240, 240, 2);

/** Pre-roll, on the virtual clock: open the picker, pick its Sliders tab (kept in module state), close it. */
function usePreroll() {
  useEffect(() => {
    const well = () => document.querySelector<HTMLButtonElement>(".s05-stage .color-well");
    const timers = [
      setTimeout(() => well()?.click(), 400),
      setTimeout(() => {
        const segment = document.querySelector<HTMLElement>(".s05-stage .color-tabs [data-segment]");
        segment?.focus();
        segment?.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true, cancelable: true }));
      }, 1400),
      setTimeout(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })), 2400),
    ];
    return () => timers.forEach(clearTimeout);
  }, []);
}

function useDrift(stripes: RefObject<HTMLDivElement | null>, disc: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    let id = 0;
    const tick = () => {
      const f = Math.round(performance.now() / (1000 / 60));
      if (stripes.current) stripes.current.style.transform = `translateX(${(-STRIPES.drift * f) % (STRIPES.on + STRIPES.off)}px)`;
      if (disc.current) disc.current.style.transform = `translate(${0.06 * f}px, ${-0.04 * f}px)`;
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [stripes, disc]);
}

export function ColorPickerShot() {
  const camera = window.innerWidth <= CAMERA.b.width ? CAMERA.b : CAMERA.a;
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [color, setColor] = useState(START);
  const frame = useMemo(() => ({ x: -camera.x, y: -camera.y, width: W, height: H }), [camera]);
  const stripes = useRef<HTMLDivElement>(null);
  const disc = useRef<HTMLDivElement>(null);
  useEffect(() => {
    fonts.forEach((face) => {
      document.fonts.add(face);
      void face.load();
    });
  }, []);
  usePreroll();
  useDrift(stripes, disc);

  return (
    <GlassProvider scheme="dark" idiom="pad">
      <style>{FIELD_FIX}</style>
      <main style={{ position: "fixed", inset: 0, overflow: "hidden", background: GROUND, colorScheme: "dark" }}>
        <div ref={setRoot} className="s05-stage" style={{ position: "absolute", left: -camera.x, top: -camera.y, width: W, height: H, background: GROUND }}>
          <div style={{ position: "absolute", left: STRIPES.x, top: 0, right: 0, bottom: 0, overflow: "hidden" }}>
            <div
              ref={stripes}
              style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: W - STRIPES.x + 2 * (STRIPES.on + STRIPES.off), willChange: "transform", background: `repeating-linear-gradient(90deg, ${PAPER} 0 ${STRIPES.on}px, transparent ${STRIPES.on}px ${STRIPES.on + STRIPES.off}px)` }}
            />
          </div>
          <div ref={disc} style={{ position: "absolute", left: DISC.cx - DISC.r, top: DISC.cy - DISC.r, width: 2 * DISC.r, height: 2 * DISC.r, borderRadius: "50%", willChange: "transform", background: color }} />
          <h1
            style={{ position: "absolute", left: HEADLINE.x, top: HEADLINE.y, margin: 0, font: `700 ${HEADLINE.size}px/0.88 Inter, sans-serif`, letterSpacing: "-0.058em", color: PAPER, whiteSpace: "nowrap" }}
          >
            Measured,
            <br />
            not eyeballed.
          </h1>
          {root ? (
            <PresentationRoot idiom="pad" window={frame} root={root}>
              <div style={{ position: "absolute", left: WELL.x, top: WELL.y, width: WELL.size, height: WELL.size }}>
                <ColorPicker selection={color} onChange={setColor} labelsHidden>
                  Color
                </ColorPicker>
              </div>
            </PresentationRoot>
          ) : null}
        </div>
      </main>
    </GlassProvider>
  );
}
