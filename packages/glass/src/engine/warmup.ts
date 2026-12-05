/**
 * The first touch in a browser process waits on the GPU process while Dawn and Metal build the pipelines of the states a
 * touch brings (chrome-filter-perf notes). So once the page is idle, what a component draws under a finger runs where nobody
 * sees it: a whole touch at about one level of opacity per layer, then opaque through one device pixel (Skia's draws at
 * opacity exactly 1 are others). Passes repeat until one had no stall.
 *
 * Everything a component needs goes through here, one rehearsal at a time, in the order asked: two at once would stall on
 * each other and neither would know when it was done. What a rehearsal can't reach: pipelines depend on the whole draw, so a
 * component's own touch must be its own rehearsal (its layers, its masks); a touch before it has finished pays for what's left; and a
 * container's first drag (~350 ms cold): rehearsing its stacks halved the pipelines left and not the stall, and a press landing during
 * that rehearsal lost ~240 ms with Metal's cache warm, the usual case. So it has none.
 */
export const WARM = { alpha: 0.004, frames: 72, pace: 2, passes: 4, stall: 40, budget: 6000, delay: 800 };

export type Rehearsal = {
  /** Once only: the same key isn't rehearsed again, unless a touch cut it short. */
  key: string;
  /** What it draws, on the body: its root, and the layers that go faint. */
  build: () => HTMLElement;
  /** Frames of a touch (default WARM.frames), half faint, half opaque. */
  frames?: number;
  /** Draw frame `u` (0..1), `opaque` or faint at WARM.alpha per layer; `step` counts frames. */
  frame: (u: number, opaque: boolean, step: number) => void;
  /** Taken down. */
  done?: () => void;
  /** The control it is for: rehearsed only while that is on or near the screen, since a rehearsal draws over whatever is on screen. */
  near?: Element | null;
};

const NEAR_MARGIN = "50% 0px";

const nearListeners = new Map<Element, Set<(near: boolean) => void>>();
const nearNow = new Set<Element>();
let nearObserver: IntersectionObserver | null = null;

export function watchNear(el: Element, changed: (near: boolean) => void): () => void {
  nearObserver ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) nearNow.add(entry.target);
        else nearNow.delete(entry.target);
        for (const listener of nearListeners.get(entry.target) ?? []) listener(entry.isIntersecting);
      }
    },
    { rootMargin: NEAR_MARGIN },
  );
  let listeners = nearListeners.get(el);
  if (!listeners) {
    nearListeners.set(el, (listeners = new Set()));
    nearObserver.observe(el);
  } else if (nearNow.has(el)) changed(true);
  listeners.add(changed);
  return () => {
    listeners.delete(changed);
    if (listeners.size) return;
    nearListeners.delete(el);
    nearNow.delete(el);
    nearObserver?.unobserve(el);
  };
}

type Queued = { rehearsal: Rehearsal; near: Map<Element, () => void> | null };

const finished = new Set<string>();
const queue: Queued[] = [];
let running: { entry: Queued; stop: () => void; drewAll: () => boolean } | null = null;
let idleTimer = 0;
/** A finger is down. */
let held = false;

const ready = (entry: Queued) => !entry.near || [...entry.near.keys()].some((el) => nearNow.has(el));

function follow(entry: Queued, el: Element) {
  entry.near?.set(
    el,
    watchNear(el, (near) => {
      if (near) schedule();
    }),
  );
}

function release(entry: Queued) {
  for (const unwatch of entry.near?.values() ?? []) unwatch();
  entry.near = null;
}

/** Rehearse when the page is next idle. */
export function rehearse(rehearsal: Rehearsal) {
  if (finished.has(rehearsal.key)) return () => {};
  if (new URLSearchParams(window.location.search).has("nowarm")) return () => {};
  const near = rehearsal.near ?? null;
  const same = running?.entry.rehearsal.key === rehearsal.key ? running.entry : queue.find((q) => q.rehearsal.key === rehearsal.key);
  if (same) {
    // Shared by controls that draw alike: near any of them is enough, and one that names none makes it ungated.
    if (!same.near) return () => {};
    if (!near) {
      release(same);
      schedule();
      return () => {};
    }
    if (same.near.has(near)) return () => {};
    follow(same, near);
    return () => {
      same.near?.get(near)?.();
      same.near?.delete(near);
    };
  }
  const entry: Queued = { rehearsal, near: near ? new Map() : null };
  if (near) follow(entry, near);
  queue.push(entry);
  listen();
  schedule();
  return () => {
    const at = queue.indexOf(entry);
    if (at >= 0) {
      queue.splice(at, 1);
      release(entry);
    }
    if (running?.entry !== entry) return;
    running.stop();
    release(entry);
    schedule();
  };
}

/** Stops what's rehearsing. One whole pass drew everything it had to: that's done; less goes round again. */
function interrupt() {
  const current = running;
  if (!current) return;
  if (current.drewAll()) {
    finished.add(current.entry.rehearsal.key);
    release(current.entry);
  } else queue.unshift(current.entry);
  current.stop();
}

/** The page is being used: what a rehearsal costs (a whole glass stack a frame) goes to it. Any touch and any scroll, not only a control's own `touched()`: a list that scrolls in the first seconds of a page with a dozen rehearsals ahead was paying for them. */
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

/** Used a moment ago, the page may be used again at once: only a real pause is idle. */
const AFTER_USE = 2500;
let lastUse = 0;

function schedule() {
  if (running || idleTimer || held || !queue.some(ready)) return;
  const wait = Math.max(WARM.delay, lastUse + AFTER_USE - performance.now());
  idleTimer = window.setTimeout(() => {
    idleTimer = 0;
    // Something's up over the page (a sheet, an alert: their springs and glass are what's on screen): not now.
    if (document.documentElement.hasAttribute("data-tint-dimmed")) return schedule();
    const at = queue.findIndex(ready);
    if (at >= 0) start(queue.splice(at, 1)[0]);
  }, wait);
}

/** A touch came first: it pays for what it finds, and another idle moment, once it has lifted, runs the rest. */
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

function start(entry: Queued) {
  const { rehearsal } = entry;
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
  running = { entry, stop, drewAll: () => passes > 0 };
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
        release(entry);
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
