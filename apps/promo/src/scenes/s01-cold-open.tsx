import { GlassEffect, GlassProvider } from "@adamexu/glass";
import { useEffect, useRef } from "react";
import interBold from "../../../../packages/glass/fonts/Inter-Bold.woff2?url";
import { type Point, Timeline } from "../timeline";

const PREROLL = 90;
const FRAMES = 240;
const LEAD = 40;
const DOWN = -30;
const UP = 200;

const PAPER = "#f3f2ee";
const INK = "#121211";
const ORANGE = "#ff5a1f";
const BLUE = "#2b55ff";

const FONT_SIZE = 250;
const LENS = { width: 360, height: 136 };
const GRAB = { x: 6, y: 10 };
const FAMILY = "Promo Inter";

let fontLoading: Promise<unknown> | null = null;
function loadFont() {
  if (fontLoading) return;
  const face = new FontFace(FAMILY, `url(${interBold})`, { weight: "700" });
  document.fonts.add(face);
  fontLoading = face.load();
}

const scale = () => window.innerWidth / 1920;
const filmFrame = (now: number) => (now * 60) / 1000 - PREROLL - LEAD;

type Key = { t: number; p: Point };

function hermite(keys: Key[], t: number): Point {
  if (t <= keys[0].t) return keys[0].p;
  const last = keys[keys.length - 1];
  if (t >= last.t) return last.p;
  const tangent = (i: number): Point => {
    if (i === 0 || i === keys.length - 1) return { x: 0, y: 0 };
    const a = keys[i - 1];
    const b = keys[i + 1];
    return { x: (b.p.x - a.p.x) / (b.t - a.t), y: (b.p.y - a.p.y) / (b.t - a.t) };
  };
  let i = 0;
  while (keys[i + 1].t < t) i++;
  const k0 = keys[i];
  const k1 = keys[i + 1];
  const span = k1.t - k0.t;
  const s = (t - k0.t) / span;
  const m0 = tangent(i);
  const m1 = tangent(i + 1);
  const h00 = 2 * s ** 3 - 3 * s ** 2 + 1;
  const h10 = s ** 3 - 2 * s ** 2 + s;
  const h01 = -2 * s ** 3 + 3 * s ** 2;
  const h11 = s ** 3 - s ** 2;
  return {
    x: h00 * k0.p.x + h10 * span * m0.x + h01 * k1.p.x + h11 * span * m1.x,
    y: h00 * k0.p.y + h10 * span * m0.y + h01 * k1.p.y + h11 * span * m1.y,
  };
}

function textBox(selector: string, from = 0, to?: number) {
  const node = document.querySelector(selector)?.firstChild;
  if (!node?.textContent) throw new Error(`promo: no text in ${selector}`);
  const range = document.createRange();
  range.setStart(node, from);
  range.setEnd(node, to ?? node.textContent.length);
  const r = range.getBoundingClientRect();
  const k = scale();
  const size = FONT_SIZE * k;
  const baseline = r.bottom - 0.2421875 * size;
  return { left: r.left / k, right: r.right / k, mid: (baseline - 0.31 * size) / k };
}

let path: Key[] | null = null;
function lensPath(): Key[] {
  if (path) return path;
  const one = textBox(".s01-line-1");
  const two = textBox(".s01-line-2");
  const glass = textBox(".s01-line-3", 4, 9);
  const glassMid = (glass.left + glass.right) / 2;
  path = [
    { t: DOWN, p: { x: one.left + 70, y: one.mid + 6 } },
    { t: 0, p: { x: one.left + 215, y: one.mid } },
    { t: 50, p: { x: one.right - 150, y: one.mid + 14 } },
    { t: 80, p: { x: two.right - 330, y: (one.mid + two.mid) / 2 + 40 } },
    { t: 110, p: { x: two.left + 230, y: two.mid } },
    { t: 145, p: { x: glass.left - 10, y: (two.mid + glass.mid) / 2 + 60 } },
    { t: 180, p: { x: glassMid - 24, y: glass.mid } },
    { t: UP, p: { x: glassMid, y: glass.mid } },
  ];
  return path;
}

const fingerAt = (t: number): Point => {
  const c = hermite(lensPath(), t);
  const k = scale();
  return { x: (c.x + GRAB.x) * k, y: (c.y + GRAB.y) * k };
};

const snap = (v: number) => {
  const dpr = window.devicePixelRatio || 1;
  return Math.round(v * dpr) / dpr;
};

function placeLens(el: HTMLElement, left: number, top: number) {
  el.style.left = `${snap(left)}px`;
  el.style.top = `${snap(top)}px`;
}

const show = (selector: string) => {
  const el = document.querySelector<HTMLElement>(selector);
  if (el) el.style.visibility = "visible";
};

const timeline = new Timeline();
const at = (frame: number, run: Parameters<Timeline["at"]>[1]) => timeline.at(frame + LEAD, run);
at(-LEAD, () => {
  const el = document.querySelector<HTMLElement>(".s01-lens");
  const c = hermite(lensPath(), DOWN);
  const k = scale();
  if (el) placeLens(el, (c.x - LENS.width / 2) * k, (c.y - LENS.height / 2) * k);
});
at(DOWN, ({ pointer }) => {
  const p = fingerAt(DOWN);
  pointer("pointerdown", p.x, p.y);
});
for (let f = DOWN + 1; f < UP; f++)
  at(f, ({ pointer }) => {
    const p = fingerAt(f);
    pointer("pointermove", p.x, p.y);
  });
at(UP, ({ pointer }) => {
  const p = fingerAt(UP);
  pointer("pointerup", p.x, p.y);
});
at(60, () => show(".s01-line-2"));
at(120, () => show(".s01-line-3"));

/** Scene frame = film frame + LEAD: the press starts before film frame 0, and cues only run from scene frame 0. Render with --from 40. */
export const scene = { ...timeline.scene(PREROLL, LEAD + FRAMES, 1), viewport: { width: 1920, height: 1080, scale: 3 } };

function useDrift(refs: { disc: HTMLElement | null; block: HTMLElement | null; stripes: HTMLElement | null }) {
  useEffect(() => {
    let frame = 0;
    const tick = (now: number) => {
      const f = filmFrame(now);
      const k = scale();
      if (refs.disc) refs.disc.style.transform = `translate(${-0.16 * f * k}px, ${-0.07 * f * k}px)`;
      if (refs.block) refs.block.style.transform = `translate(${0.1 * f * k}px, 0px)`;
      if (refs.stripes) refs.stripes.style.backgroundPositionY = `${0.22 * f * k}px`;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [refs]);
}

function useLensDrag() {
  const lens = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = lens.current;
    if (!el) return;
    const down = (event: PointerEvent) => {
      const id = event.pointerId;
      const box = el.getBoundingClientRect();
      const grab = { x: event.clientX - box.left, y: event.clientY - box.top };
      placeLens(el, event.clientX - grab.x, event.clientY - grab.y);
      const move = (e: PointerEvent) => {
        if (e.pointerId === id) placeLens(el, e.clientX - grab.x, e.clientY - grab.y);
      };
      const up = (e: PointerEvent) => {
        if (e.pointerId !== id) return;
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", up);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", up);
    };
    el.addEventListener("pointerdown", down);
    return () => el.removeEventListener("pointerdown", down);
  }, []);
  return lens;
}

export function ColdOpen() {
  loadFont();
  const refs = useRef({ disc: null as HTMLElement | null, block: null as HTMLElement | null, stripes: null as HTMLElement | null }).current;
  useDrift(refs);
  const lens = useLensDrag();
  const k = scale();
  const px = (v: number) => v * k;
  const shape = { position: "absolute", display: "block" } as const;
  const line = { display: "block", whiteSpace: "pre" } as const;

  return (
    <GlassProvider scheme="light">
      <main style={{ position: "fixed", inset: 0, overflow: "hidden", background: PAPER, colorScheme: "light" }}>
        <div aria-hidden="true" style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
          <span ref={(el) => void (refs.disc = el)} style={{ ...shape, left: px(1250), top: px(452), width: px(560), height: px(560), borderRadius: "50%", background: ORANGE }} />
          <span ref={(el) => void (refs.block = el)} style={{ ...shape, left: px(1200), top: 0, width: px(214), height: px(640), background: BLUE }} />
          <span
            ref={(el) => void (refs.stripes = el)}
            style={{
              ...shape,
              left: px(1414),
              top: px(150),
              width: px(382),
              height: px(380),
              background: `repeating-linear-gradient(0deg, ${INK} 0 ${px(8)}px, transparent ${px(8)}px ${px(19)}px)`,
            }}
          />
        </div>
        <h1
          style={{
            position: "absolute",
            left: px(120),
            top: 0,
            bottom: 0,
            margin: 0,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems: "flex-start",
            fontFamily: `"${FAMILY}", Inter, sans-serif`,
            fontWeight: 700,
            fontSize: px(FONT_SIZE),
            lineHeight: 0.88,
            letterSpacing: "-0.058em",
            color: INK,
            fontKerning: "normal",
          }}
        >
          <span className="s01-line-1" style={line}>
            Read it
          </span>
          <span className="s01-line-2" style={{ ...line, marginLeft: "0.62em", visibility: "hidden" }}>
            through
          </span>
          <span className="s01-line-3" style={{ ...line, visibility: "hidden" }}>
            the glass.
          </span>
        </h1>
        <div ref={lens} className="s01-lens" style={{ position: "absolute", left: 0, top: 0, touchAction: "none", borderRadius: 999 }}>
          <GlassEffect glass={{ variant: "clear", interactive: true }} shape={{ type: "capsule" }} width={px(LENS.width)} height={px(LENS.height)} margin={px(40)} />
        </div>
      </main>
    </GlassProvider>
  );
}
