// Injected before any page script (render.mjs). The page runs on a virtual clock that only moves when the renderer steps it,
// so frame N is the same frame however long the machine took to draw frames 0..N-1.
//
// A step is a browser frame in the order Chrome runs one: tasks (due timers, messages, worker replies), then input, then
// requestAnimationFrame callbacks, then rendering. Chrome renders straight after rAF, but here a screenshot is a round trip,
// so from input until the capture every task the page posts (MessageChannel, which is how React commits, and worker replies)
// is held and delivered at the start of the next step. Without that hold, a commit scheduled in a rAF lands before the
// capture and shows a state no real frame shows.
(() => {
  const FPS = Number(new URLSearchParams(location.search).get("fps") || 60);
  const EPOCH = Date.UTC(2026, 0, 1, 9, 41);

  const real = {
    now: performance.now.bind(performance),
    raf: window.requestAnimationFrame.bind(window),
    Date: window.Date,
    portPost: MessagePort.prototype.postMessage,
  };
  const own = new MessageChannel();
  const macrotasks = [];
  own.port1.onmessage = () => macrotasks.shift()?.();
  const macrotask = () => new Promise((resolve) => (macrotasks.push(resolve), real.portPost.call(own.port2, 0)));
  const realFrame = () => new Promise((resolve) => real.raf(() => resolve()));

  let now = 0;
  let frame = -1;
  let holding = false;
  const held = [];

  performance.now = () => now;

  const RealDate = real.Date;
  function VirtualDate(...args) {
    if (!new.target) return new RealDate(EPOCH + now).toString();
    return args.length ? new RealDate(...args) : new RealDate(EPOCH + now);
  }
  VirtualDate.prototype = RealDate.prototype;
  VirtualDate.now = () => EPOCH + now;
  VirtualDate.parse = RealDate.parse;
  VirtualDate.UTC = RealDate.UTC;
  window.Date = VirtualDate;

  Object.defineProperty(Event.prototype, "timeStamp", { configurable: true, get: () => now });
  Object.defineProperty(DocumentTimeline.prototype, "currentTime", { configurable: true, get: () => now });

  MessagePort.prototype.postMessage = function (...args) {
    if (holding) held.push(() => real.portPost.apply(this, args));
    else real.portPost.apply(this, args);
  };

  let nextId = 1;
  let sequence = 0;
  const timers = new Map();
  const schedule = (fn, delay, args, repeat) => {
    const id = nextId++;
    const wait = Math.max(0, Number(delay) || 0);
    timers.set(id, { at: now + wait, fn, args, every: repeat ? Math.max(1, wait) : 0, seq: sequence++ });
    return id;
  };
  window.setTimeout = (fn, delay, ...args) => schedule(fn, delay, args, false);
  window.setInterval = (fn, delay, ...args) => schedule(fn, delay, args, true);
  window.clearTimeout = window.clearInterval = (id) => void timers.delete(id);
  window.requestIdleCallback = (fn) => schedule(() => fn({ didTimeout: false, timeRemaining: () => 10 }), 1, [], false);
  window.cancelIdleCallback = (id) => void timers.delete(id);

  let rafs = new Map();
  window.requestAnimationFrame = (fn) => {
    const id = nextId++;
    rafs.set(id, fn);
    return id;
  };
  window.cancelAnimationFrame = (id) => void rafs.delete(id);

  const call = (fn, ...args) => {
    try {
      typeof fn === "function" ? fn(...args) : (0, eval)(String(fn));
    } catch (error) {
      console.error("promo clock: callback threw", error);
    }
  };

  const nextTimer = (until) => {
    let next = null;
    for (const entry of timers) if (entry[1].at <= until && (!next || entry[1].at < next[1].at || (entry[1].at === next[1].at && entry[1].seq < next[1].seq))) next = entry;
    return next;
  };

  // Every postMessage to a worker is counted until its reply (each of the library's workers answers each message once).
  // Replies that arrive while holding are kept, re-dispatched when the hold ends.
  let pendingWork = 0;
  const RealWorker = window.Worker;
  const replay = Symbol("replay");
  window.Worker = class extends RealWorker {
    #pending = 0;
    constructor(...args) {
      super(...args);
      this.addEventListener("message", (event) => {
        if (event[replay]) return;
        if (this.#pending > 0) (this.#pending--, pendingWork--);
        if (!holding) return;
        event.stopImmediatePropagation();
        const again = new MessageEvent("message", { data: event.data, ports: [...event.ports] });
        again[replay] = true;
        held.push(() => this.dispatchEvent(again));
      });
      this.addEventListener("error", () => this.#settle());
    }
    #settle() {
      pendingWork -= this.#pending;
      this.#pending = 0;
    }
    postMessage(...args) {
      this.#pending++;
      pendingWork++;
      return super.postMessage(...args);
    }
    terminate() {
      this.#settle();
      return super.terminate();
    }
  };

  // CSS animations and transitions (and element.animate) are taken off the document timeline and seeked to the virtual
  // clock, from the frame they were first seen.
  const owned = new WeakMap();
  function syncAnimations() {
    for (const animation of document.getAnimations()) {
      let state = owned.get(animation);
      if (!state) {
        if (animation.playState !== "running") continue;
        state = { start: now, done: false };
        owned.set(animation, state);
      }
      if (state.done) continue;
      const local = (now - state.start) * animation.playbackRate;
      const end = animation.effect?.getComputedTiming().endTime ?? Infinity;
      if (Number.isFinite(end) && local >= end) {
        state.done = true;
        animation.finish();
      } else {
        animation.pause();
        animation.currentTime = local;
      }
    }
  }

  const captured = new Map();
  const realCapture = Element.prototype.setPointerCapture;
  const realRelease = Element.prototype.releasePointerCapture;
  const realHas = Element.prototype.hasPointerCapture;
  Element.prototype.setPointerCapture = function (id) {
    try {
      return realCapture.call(this, id);
    } catch {
      captured.set(id, this);
    }
  };
  Element.prototype.releasePointerCapture = function (id) {
    if (captured.get(id) === this) return void captured.delete(id);
    return realRelease.call(this, id);
  };
  Element.prototype.hasPointerCapture = function (id) {
    return captured.get(id) === this || realHas.call(this, id);
  };

  const downTargets = new Map();
  function pointer(type, x, y, id = 1) {
    const target = captured.get(id) ?? document.elementFromPoint(x, y) ?? document.body;
    const up = type === "pointerup" || type === "pointercancel";
    const init = {
      bubbles: true,
      cancelable: type !== "pointercancel",
      composed: true,
      clientX: x,
      clientY: y,
      screenX: x,
      screenY: y,
      pointerId: id,
      pointerType: "touch",
      isPrimary: true,
      button: type === "pointermove" ? -1 : 0,
      buttons: up ? 0 : 1,
      pressure: up ? 0 : 0.5,
      width: 20,
      height: 20,
    };
    target.dispatchEvent(new PointerEvent(type, init));
    if (type === "pointerdown") downTargets.set(id, target);
    if (up) {
      const holder = captured.get(id);
      captured.delete(id);
      if (holder) holder.dispatchEvent(new PointerEvent("lostpointercapture", init));
      const down = downTargets.get(id);
      downTargets.delete(id);
      const released = document.elementFromPoint(x, y);
      if (type === "pointerup" && down && released && (down.contains(released) || released.contains(down)))
        (down.contains(released) ? released : down).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, detail: 1 }));
    }
  }

  const busy = () => document.fonts.status !== "loaded" || [...document.images].some((img) => !img.complete);

  /** The tasks between frames: everything held, due timers, worker replies, until nothing is left. */
  async function drain(until, timeout) {
    const started = real.now();
    for (let quiet = 0; quiet < 3; ) {
      let ran = held.length > 0;
      for (const deliver of held.splice(0)) deliver();
      await macrotask();
      const due = nextTimer(until);
      if (due) {
        ran = true;
        const [id, t] = due;
        now = Math.max(now, t.at);
        if (t.every) Object.assign(t, { at: t.at + t.every, seq: sequence++ });
        else timers.delete(id);
        call(t.fn, ...t.args);
        await macrotask();
      }
      if (pendingWork > 0 || busy()) {
        ran = true;
        await realFrame();
      }
      quiet = ran ? 0 : quiet + 1;
      if (real.now() - started > timeout) {
        console.warn(`promo clock: frame ${frame} tasks not drained after ${timeout} ms (workers ${pendingWork})`);
        return false;
      }
    }
    return true;
  }

  async function step(timeout = 30_000) {
    frame++;
    const target = (frame * 1000) / FPS;
    holding = false;
    const drained = await drain(target, timeout);
    now = target;
    holding = true;
    const scene = window.__promoScene;
    if (scene && frame >= scene.preroll) scene.cue?.(frame - scene.preroll, { pointer });
    await macrotask();
    const due = rafs;
    rafs = new Map();
    for (const fn of due.values()) {
      call(fn, now);
      await macrotask();
    }
    syncAnimations();
    // Rendering steps (ResizeObserver, image decodes) run in real frames; their tasks stay held.
    await realFrame();
    await realFrame();
    return { frame, time: now, settled: drained, held: held.length, pendingWork };
  }

  window.__clock = { step, pointer, get now() { return now; }, get frame() { return frame; }, get pendingWork() { return pendingWork; }, fps: FPS };
})();
