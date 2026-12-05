import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

let clock;
let timers;
let nextId;
let listeners;
let observers;
let fresh = 0;
const realNow = performance.now;

const later = (fn, ms = 0) => {
  const id = nextId++;
  timers.push({ id, at: clock + Math.max(0, ms), fn });
  return id;
};
const cancel = (id) => {
  timers = timers.filter((timer) => timer.id !== id);
};

function advance(ms) {
  const end = clock + ms;
  for (;;) {
    timers.sort((a, b) => a.at - b.at || a.id - b.id);
    const timer = timers[0];
    if (!timer || timer.at > end) break;
    timers.shift();
    clock = timer.at;
    timer.fn();
  }
  clock = end;
}

class Node {
  constructor(parent = null, { tabView = false, scroller = false } = {}) {
    this.parentElement = parent;
    this.tabView = tabView;
    this.overflowY = scroller ? "auto" : "visible";
    this.attached = true;
  }
  get isConnected() {
    return this.attached && (!this.parentElement || this.parentElement.isConnected);
  }
  closest(selector) {
    assert.equal(selector, ".tab-view");
    for (let at = this; at; at = at.parentElement) if (at.tabView) return at;
    return null;
  }
  appendChild() {}
  remove() {
    this.attached = false;
  }
}

let body;

class FakeObserver {
  constructor(callback) {
    this.callback = callback;
    this.targets = new Set();
    observers.push(this);
  }
  observe(target) {
    this.targets.add(target);
  }
  unobserve(target) {
    this.targets.delete(target);
  }
}

const observing = (target) => observers.some((observer) => observer.targets.has(target));

function intersect(target, isIntersecting) {
  for (const observer of observers) if (observer.targets.has(target)) observer.callback([{ target, isIntersecting }]);
}

function dispatch(type) {
  for (const listener of listeners.get(type) ?? []) listener();
}

beforeEach(() => {
  clock = 0;
  timers = [];
  nextId = 1;
  listeners = new Map();
  observers = [];
  body = new Node();
  globalThis.window = {
    location: { search: "" },
    setTimeout: later,
    addEventListener: (type, listener) => listeners.set(type, [...(listeners.get(type) ?? []), listener]),
    removeEventListener: (type, listener) => listeners.set(type, (listeners.get(type) ?? []).filter((l) => l !== listener)),
  };
  globalThis.document = { body, documentElement: { hasAttribute: () => false } };
  globalThis.clearTimeout = cancel;
  globalThis.requestAnimationFrame = (fn) => later(() => fn(clock), 16);
  globalThis.cancelAnimationFrame = cancel;
  globalThis.getComputedStyle = (el) => ({ overflowX: "visible", overflowY: el.overflowY });
  globalThis.IntersectionObserver = FakeObserver;
  performance.now = () => clock;
});

afterEach(() => {
  performance.now = realNow;
});

const load = () => import(`../dist/engine/warmup.js?fresh=${fresh++}`);

function rehearsal(key, log, near, name = key) {
  return {
    key,
    near,
    frames: 2,
    build: () => {
      log.push({ name, at: clock });
      return new Node();
    },
    frame: () => {},
  };
}

test("rehearsals for controls near the screen run before those asked for earlier", async () => {
  const { rehearse, FAR_AFTER } = await load();
  const log = [];
  const far = new Node(body);
  const near = new Node(body);
  rehearse(rehearsal("far", log, far));
  rehearse(rehearsal("near", log, near));
  intersect(near, true);
  advance(FAR_AFTER - 100);
  assert.deepEqual(log.map((e) => e.name), ["near"]);
  advance(2000);
  assert.deepEqual(log.map((e) => e.name), ["near", "far"]);
  assert.ok(log[1].at >= FAR_AFTER);
});

test("far rehearsals wait for the page to be left alone, then all run", async () => {
  const { rehearse, FAR_AFTER } = await load();
  const log = [];
  for (const key of ["a", "b", "c"]) rehearse(rehearsal(key, log, new Node(body)));
  advance(5000);
  dispatch("pointerdown");
  advance(100);
  dispatch("pointerup");
  advance(FAR_AFTER - 200);
  assert.deepEqual(log, []);
  advance(10000);
  assert.deepEqual(log.map((e) => e.name), ["a", "b", "c"]);
  assert.ok(log[0].at >= 5100 + FAR_AFTER);
});

test("a control in a tab view or scroller near the screen counts as near", async () => {
  const { rehearse } = await load();
  const log = [];
  const tabView = new Node(body, { tabView: true });
  const hiddenPage = new Node(tabView);
  const scroller = new Node(body, { scroller: true });
  rehearse(rehearsal("in-tab", log, new Node(hiddenPage)));
  rehearse(rehearsal("in-scroller", log, new Node(scroller)));
  intersect(tabView, true);
  intersect(scroller, true);
  advance(5000);
  assert.deepEqual(log.map((e) => e.name), ["in-tab", "in-scroller"]);
});

test("a cancelled rehearsal never runs and lets its element go", async () => {
  const { rehearse } = await load();
  const log = [];
  const el = new Node(body);
  const stop = rehearse(rehearsal("gone", log, el));
  intersect(el, false);
  stop();
  assert.equal(observing(el), false);
  advance(60000);
  assert.deepEqual(log, []);
});

test("a key shared with an unmounted control runs the live control's rehearsal", async () => {
  const { rehearse } = await load();
  const log = [];
  const dead = new Node(body);
  const cancelled = new Node(body);
  const live = new Node(body);
  rehearse(rehearsal("shared", log, dead, "dead"));
  const stop = rehearse(rehearsal("shared", log, cancelled, "cancelled"));
  rehearse(rehearsal("shared", log, live, "live"));
  intersect(dead, true);
  intersect(cancelled, true);
  dead.remove();
  stop();
  intersect(live, true);
  advance(3000);
  assert.deepEqual(log.map((e) => e.name), ["live"]);
  rehearse(rehearsal("shared", log, new Node(body), "again"));
  advance(60000);
  assert.deepEqual(log.map((e) => e.name), ["live"]);
});

test("one owner's cancel keeps another caller of the key waiting", async () => {
  const { rehearse } = await load();
  const log = [];
  const first = new Node(body);
  const second = new Node(body);
  const stopFirst = rehearse(rehearsal("pair", log, first, "first"));
  rehearse(rehearsal("pair", log, second, "second"));
  stopFirst();
  intersect(second, true);
  advance(3000);
  assert.deepEqual(log.map((e) => e.name), ["second"]);
});

test("a rehearsal whose control goes mid-way doesn't claim the key", async () => {
  const { rehearse } = await load();
  const log = [];
  const el = new Node(body);
  rehearse({ ...rehearsal("mid", log, el), frames: 72 });
  intersect(el, true);
  advance(3000);
  assert.equal(log.length, 1);
  el.remove();
  advance(10000);
  const other = new Node(body);
  rehearse(rehearsal("mid", log, other, "other"));
  intersect(other, true);
  advance(3000);
  assert.deepEqual(log.map((e) => e.name), ["mid", "other"]);
});

test("a detached element is released by the observer and its ask dropped", async () => {
  const { rehearse, watchNear } = await load();
  const log = [];
  const scroller = new Node(body, { scroller: true });
  const el = new Node(scroller);
  rehearse(rehearsal("detached", log, el));
  const seen = [];
  const watched = new Node(body);
  watchNear(watched, (near) => seen.push(near));
  intersect(watched, true);
  assert.ok(observing(el) && observing(scroller));
  scroller.remove();
  intersect(el, false);
  assert.equal(observing(el), false);
  assert.equal(observing(scroller), false);
  watched.remove();
  intersect(watched, false);
  assert.equal(observing(watched), false);
  assert.deepEqual(seen, [true, false]);
  advance(60000);
  assert.deepEqual(log, []);
});
