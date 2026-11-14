import { warmupEnabled } from "../internal/testing";
import { isTintDimmed } from "../internal/tint-dim";

/**
 * The first touch in a browser process stalls while the GPU process builds pipelines for the states a touch brings. So once
 * the page is idle, what a component draws under a finger is rehearsed where nobody sees it: a whole touch at about one level
 * of opacity per layer, then opaque through one device pixel (draws at opacity exactly 1 use other pipelines). Passes repeat
 * until one has no stall.
 *
 * One rehearsal at a time: two at once would stall on each other and neither would know when it was done. Pipelines depend
 * on the whole draw, so each component's touch must be its own rehearsal. A container's first drag has none: rehearsing its
 * stacks halved the pipelines left but not the stall, and a press landing during that rehearsal lost ~240 ms.
 */
export const WARM = { alpha: 0.004, frames: 72, pace: 2, passes: 4, stall: 40, budget: 6000, delay: 800 };

export type Rehearsal = {
  /** Not rehearsed again unless a touch cut it short. */
  key: string;
  build: () => HTMLElement;
  frames?: number;
  /** `u` runs 0..1 through each half: faint at WARM.alpha per layer, then `opaque`. */
  frame: (u: number, opaque: boolean, step: number) => void;
  done?: () => void;
};

const finished = new Set<string>();
const queue: Rehearsal[] = [];
let running: { rehearsal: Rehearsal; stop: () => void; drewAll: () => boolean } | null = null;
let idleTimer = 0;
let held = false;

export function rehearse(rehearsal: Rehearsal) {
  if (finished.has(rehearsal.key) || queue.some((r) => r.key === rehearsal.key) || running?.rehearsal.key === rehearsal.key) return;
  if (!warmupEnabled()) return;
  queue.push(rehearsal);
  listen();
  schedule();
}

/** A rehearsal that finished one whole pass counts as done; otherwise it goes round again. */
function interrupt() {
  const current = running;
  if (!current) return;
  if (current.drewAll()) finished.add(current.rehearsal.key);
  else queue.unshift(current.rehearsal);
  current.stop();
}

/** Any touch or scroll interrupts, not only a control's own `touched()`: each rehearsal costs a whole glass stack a frame. */
let listening = false;
function listen() {
  if (listening) return;
  listening = true;
  window.addEventListener("pointerdown", touched, { capture: true, passive: true });
  const scrolled = () => {
    if (held) return;
    clearTimeout(idleTimer);
    idleTimer = 0;
    lastUse = performance.now();
    interrupt();
    schedule();
  };
  window.addEventListener("wheel", scrolled, { capture: true, passive: true });
  window.addEventListener("scroll", scrolled, { capture: true, passive: true });
}

const AFTER_USE = 2500;
let lastUse = 0;

function schedule() {
  if (running || idleTimer || held || !queue.length) return;
  const wait = Math.max(WARM.delay, lastUse + AFTER_USE - performance.now());
  idleTimer = window.setTimeout(() => {
    idleTimer = 0;
    // Not while a sheet or alert is up: its springs and glass are what's on screen.
    if (isTintDimmed()) return schedule();
    start(queue.shift()!);
  }, wait);
}

export function touched() {
  clearTimeout(idleTimer);
  idleTimer = 0;
  lastUse = performance.now();
  interrupt();
  if (held) return;
  held = true;
  const lifted = () => {
    held = false;
    lastUse = performance.now();
    window.removeEventListener("pointerup", lifted, true);
    window.removeEventListener("pointercancel", lifted, true);
    schedule();
  };
  window.addEventListener("pointerup", lifted, true);
  window.addEventListener("pointercancel", lifted, true);
}

function start(rehearsal: Rehearsal) {
  const root = rehearsal.build();
  document.body.appendChild(root);
  let frame = 0;
  let count = 0;
  let passes = 0;
  let first = 0;
  let last = 0;
  let stalled = false;
  const frames = rehearsal.frames ?? WARM.frames;
  const stop = () => {
    cancelAnimationFrame(frame);
    root.remove();
    rehearsal.done?.();
    running = null;
  };
  running = { rehearsal, stop, drewAll: () => passes > 0 };
  const tick = (now: number) => {
    stalled ||= last > 0 && now - last > WARM.stall;
    first ||= now;
    last = now;
    count += 1;
    if (count > frames * WARM.pace) {
      passes += 1;
      if (now - first > WARM.budget || !stalled || passes >= WARM.passes) {
        finished.add(rehearsal.key);
        stop();
        schedule();
        return;
      }
      count = 1;
      stalled = false;
    }
    const step = Math.floor((count - 1) / WARM.pace);
    const opaque = step >= frames / 2;
    rehearsal.frame((opaque ? step - frames / 2 : step) / (frames / 2), opaque, step);
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
}
