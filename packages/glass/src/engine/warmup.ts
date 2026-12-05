/**
 * The first touch in a browser process waits on the GPU process while Dawn and Metal build the pipelines of the states a
 * touch brings (chrome-filter-perf notes). So once the page is idle, what a component draws under a finger runs where nobody
 * sees it: a whole touch at about one level of opacity per layer, then opaque through one device pixel (Skia's draws at
 * opacity exactly 1 are others). Passes repeat until one had no stall.
 *
 * Everything a component needs goes through here, one rehearsal at a time, those for controls on or near the screen first: two at once
 * would stall on each other and neither would know when it was done. What a rehearsal can't reach: pipelines depend on the whole draw, so a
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
  /**
   * The control it is for. A rehearsal draws over whatever is on screen, so one for a control on or near the screen goes first,
   * and the others wait for the page to have been left alone a while (FAR_AFTER).
   */
  near?: Element | null;
};

const NEAR_MARGIN = "50% 0px";

type Watch = { el: Element; targets: Element[]; changed: (near: boolean) => void; near: boolean };

const watches = new Map<Element, Set<Watch>>();
const nearNow = new Set<Element>();
let nearObserver: IntersectionObserver | null = null;

function scrollerOf(el: Element): Element | null {
  for (let at = el.parentElement; at && at !== document.body && at !== document.documentElement; at = at.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(at);
    if (/auto|scroll/.test(`${overflowX} ${overflowY}`)) return at;
  }
  return null;
}

/** A control in a tab not shown (`content-visibility: hidden`) or past its scroller's fold never intersects the viewport's margin, so its tab view and its scroller stand in for it. */
function standIns(el: Element): Element[] {
  const targets = [el];
  for (const other of [el.closest(".tab-view"), scrollerOf(el)]) if (other && !targets.includes(other)) targets.push(other);
  return targets;
}

function refresh(watch: Watch) {
  const near = watch.targets.some((target) => nearNow.has(target));
  if (near === watch.near) return;
  watch.near = near;
  watch.changed(near);
}

function unwatch(watch: Watch) {
  for (const target of watch.targets) {
    const set = watches.get(target);
    if (!set?.delete(watch) || set.size) continue;
    watches.delete(target);
    nearNow.delete(target);
    nearObserver?.unobserve(target);
  }
}

function observed(entries: IntersectionObserverEntry[]) {
  const affected = new Set<Watch>();
  for (const { target, isIntersecting } of entries) {
    if (isIntersecting && target.isConnected) nearNow.add(target);
    else nearNow.delete(target);
    for (const watch of watches.get(target) ?? []) affected.add(watch);
  }
  for (const watch of affected) {
    if (watch.el.isConnected) refresh(watch);
    else {
      unwatch(watch);
      watch.near = false;
      watch.changed(false);
    }
  }
}

/** Calls `changed` as `el` (or the tab view or scroller it is in) comes within half a viewport of the screen and goes. */
export function watchNear(el: Element, changed: (near: boolean) => void): () => void {
  nearObserver ??= new IntersectionObserver(observed, { rootMargin: NEAR_MARGIN });
  const watch: Watch = { el, targets: standIns(el), changed, near: false };
  for (const target of watch.targets) {
    let set = watches.get(target);
    if (!set) {
      watches.set(target, (set = new Set()));
      nearObserver.observe(target);
    }
    set.add(watch);
  }
  refresh(watch);
  return () => unwatch(watch);
}

/** One control's ask. Controls that draw alike share a key, and each keeps its own rehearsal: the one that runs must be a live control's. */
type Caller = { rehearsal: Rehearsal; near: boolean; unwatch: () => void };
type Queued = { key: string; callers: Caller[] };

const finished = new Set<string>();
const queue: Queued[] = [];
let running: { entry: Queued; caller: Caller; stop: () => void; drewAll: () => boolean } | null = null;
let idleTimer = 0;
let idleAt = 0;
/** A finger is down. */
let held = false;

const ready = (caller: Caller) => !caller.rehearsal.near || caller.near;
const alive = (caller: Caller) => !caller.rehearsal.near || caller.rehearsal.near.isConnected;

function release(entry: Queued) {
  for (const caller of entry.callers.splice(0)) caller.unwatch();
}

function leave(entry: Queued, caller: Caller) {
  const at = entry.callers.indexOf(caller);
  if (at < 0) return;
  entry.callers.splice(at, 1);
  caller.unwatch();
  if (running?.caller === caller) {
    running.stop();
    if (entry.callers.length) queue.unshift(entry);
  } else if (!entry.callers.length && queue.includes(entry)) queue.splice(queue.indexOf(entry), 1);
}

/** Controls unmounted without their cleanup. */
function prune() {
  for (const entry of [...queue]) for (const caller of [...entry.callers]) if (!alive(caller)) leave(entry, caller);
}

/** Rehearse when the page is next idle. Returns its cancel, for when the control goes. */
export function rehearse(rehearsal: Rehearsal): () => void {
  const { key } = rehearsal;
  if (finished.has(key)) return () => {};
  if (new URLSearchParams(window.location.search).has("nowarm")) return () => {};
  let entry = running?.entry.key === key ? running.entry : queue.find((q) => q.key === key);
  if (!entry) {
    entry = { key, callers: [] };
    queue.push(entry);
    lastAdded = performance.now();
  }
  const joined = entry;
  const caller: Caller = { rehearsal, near: false, unwatch: () => {} };
  joined.callers.push(caller);
  if (rehearsal.near) {
    caller.unwatch = watchNear(rehearsal.near, (near) => {
      caller.near = near;
      schedule();
    });
  }
  listen();
  schedule();
  return () => {
    leave(joined, caller);
    schedule();
  };
}

/** Stops what's rehearsing. One whole pass drew everything it had to: that's done; less goes round again. */
function interrupt() {
  const current = running;
  if (!current) return;
  const done = current.drewAll() && alive(current.caller);
  current.stop();
  if (done) {
    finished.add(current.entry.key);
    release(current.entry);
  } else queue.unshift(current.entry);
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
/** Controls far from the screen: after the first screen has had the page to itself (load, a scheme change) and nobody has touched it for a while. */
export const FAR_AFTER = 8000;
let lastUse = 0;
let lastAdded = 0;

const farFrom = () => Math.max(lastUse, lastAdded) + FAR_AFTER;

function schedule() {
  if (running || held) return;
  prune();
  if (!queue.length) {
    clearTimeout(idleTimer);
    idleTimer = 0;
    return;
  }
  const now = performance.now();
  const at = Math.max(now + WARM.delay, queue.some((entry) => entry.callers.some(ready)) ? lastUse + AFTER_USE : farFrom());
  if (idleTimer && idleAt <= at) return;
  clearTimeout(idleTimer);
  idleAt = at;
  idleTimer = window.setTimeout(() => {
    idleTimer = 0;
    // Something's up over the page (a sheet, an alert: their springs and glass are what's on screen): not now.
    if (document.documentElement.hasAttribute("data-tint-dimmed")) return schedule();
    const next = pick();
    if (next) start(...next);
    else schedule();
  }, at - now);
}

function pick(): [Queued, Caller] | null {
  prune();
  for (const [at, entry] of queue.entries()) {
    const caller = entry.callers.find(ready);
    if (!caller) continue;
    queue.splice(at, 1);
    return [entry, caller];
  }
  // (A timer can land a hair before the clock it was set by.)
  if (performance.now() + 50 < farFrom()) return null;
  const entry = queue.shift();
  return entry ? [entry, entry.callers[0]] : null;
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

function start(entry: Queued, caller: Caller) {
  const { rehearsal } = caller;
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
  running = { entry, caller, stop, drewAll: () => passes > 0 };
  const tick = (now: number) => {
    stalled ||= last > 0 && now - last > WARM.stall;
    first ||= now;
    last = now;
    count += 1;
    if (count > frames * WARM.pace) {
      passes += 1;
      if (now - first > WARM.budget || !stalled || passes >= WARM.passes) {
        stop();
        // A control gone mid-rehearsal drew nothing: the key stays for the others.
        if (alive(caller)) {
          finished.add(entry.key);
          release(entry);
        } else {
          leave(entry, caller);
          if (entry.callers.length) queue.unshift(entry);
        }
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
