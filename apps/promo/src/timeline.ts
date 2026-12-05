export type Point = { x: number; y: number };
export type Target = Point | (() => Point);
export type Ease = (t: number) => number;

type Pointer = (type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel", x: number, y: number, id?: number) => void;
type CueApi = { pointer: Pointer };

export type Scene = {
  /** Frames stepped before frame 0 and not captured: mount, maps, first springs. */
  preroll: number;
  frames: number;
  /** Magnification of the whole frame, rendered natively: a 1920/m x 1080/m viewport at device scale 2m. */
  magnify: number;
  /** Overrides `magnify` with any viewport and device scale (the frame is then width x scale by height x scale). */
  viewport?: { width: number; height: number; scale: number };
  cue: (frame: number, api: CueApi) => void;
};

declare global {
  interface Window {
    __promoScene?: Scene;
  }
}

export const ease = {
  linear: (t: number) => t,
  inOut: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  inOutSine: (t: number) => -(Math.cos(Math.PI * t) - 1) / 2,
  out: (t: number) => 1 - (1 - t) ** 3,
} satisfies Record<string, Ease>;

const resolve = (target: Target): Point => (typeof target === "function" ? target() : target);

/** A point inside the first element matching `selector`, at fractions of its box. */
export const on =
  (selector: string, fx = 0.5, fy = 0.5, dx = 0, dy = 0): (() => Point) =>
  () => {
    const el = document.querySelector(selector);
    if (!el) throw new Error(`promo: nothing matches ${selector}`);
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width * fx + dx, y: r.top + r.height * fy + dy };
  };

/** Pointer actions keyed by frame; a finger keeps its position between them. */
export class Timeline {
  private readonly cues = new Map<number, ((api: CueApi) => void)[]>();

  at(frame: number, run: (api: CueApi) => void) {
    const list = this.cues.get(frame) ?? [];
    list.push(run);
    this.cues.set(frame, list);
    return this;
  }

  finger(id = 1) {
    return new Finger(this, id);
  }

  /** Down at `frame`, up `hold` frames later, without moving. */
  tap(target: Target, frame: number, hold = 6, id = 1) {
    this.finger(id).down(frame, target).up(frame + hold);
    return this;
  }

  scene(preroll: number, frames: number, magnify = 1): Scene {
    return { preroll, frames, magnify, cue: (frame, api) => this.cues.get(frame)?.forEach((run) => run(api)) };
  }
}

export class Finger {
  private at: Point = { x: 0, y: 0 };
  constructor(
    private readonly timeline: Timeline,
    private readonly id: number,
  ) {}

  down(frame: number, target: Target) {
    this.timeline.at(frame, ({ pointer }) => {
      this.at = resolve(target);
      pointer("pointerdown", this.at.x, this.at.y, this.id);
    });
    return this;
  }

  /** One move per frame from wherever the finger is at `from` to `target` at `to`. */
  move(from: number, to: number, target: Target, curve: Ease = ease.inOut) {
    let start: Point | null = null;
    let end: Point | null = null;
    for (let frame = from + 1; frame <= to; frame++) {
      this.timeline.at(frame, ({ pointer }) => {
        start ??= { ...this.at };
        end ??= resolve(target);
        const t = curve((frame - from) / (to - from));
        const x = start.x + (end.x - start.x) * t;
        const y = start.y + (end.y - start.y) * t;
        pointer("pointermove", x, y, this.id);
        if (frame === to) this.at = { x, y };
      });
    }
    return this;
  }

  /** Small moves in place, as a resting finger makes (deterministic). */
  hold(from: number, to: number, jitter = 0.35) {
    for (let frame = from + 1; frame <= to; frame++) {
      this.timeline.at(frame, ({ pointer }) => {
        pointer("pointermove", this.at.x + jitter * Math.sin(frame * 1.7), this.at.y + jitter * Math.cos(frame * 1.3), this.id);
      });
    }
    return this;
  }

  up(frame: number) {
    this.timeline.at(frame, ({ pointer }) => pointer("pointerup", this.at.x, this.at.y, this.id));
    return this;
  }
}
