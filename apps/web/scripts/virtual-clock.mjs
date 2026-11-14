// A virtual clock for filming motion in a page: performance.now, requestAnimationFrame and setTimeout run on virtual time
// while it's on, so both sides of a comparison draw the same frames whatever the machine's load.
import { join } from "node:path";

/** Next's dev overlay badge appears after any page error and would be in the frames. */
export const hideDevOverlay = (page) =>
  page.addInitScript(() => {
    const style = document.createElement("style");
    style.textContent = "nextjs-portal { display: none !important; }";
    document.addEventListener("DOMContentLoaded", () => document.head.append(style));
  });

export const installVirtualClock = (page) =>
  page.addInitScript(() => {
  const realNow = performance.now.bind(performance);
  const realRaf = window.requestAnimationFrame.bind(window);
  const realCaf = window.cancelAnimationFrame.bind(window);
  const realSet = window.setTimeout.bind(window);
  const realClear = window.clearTimeout.bind(window);
  const vt = { on: false, now: 0, id: 1e6, raf: new Map(), timers: new Map(), realRaf, realSet };
  window.__vt = vt;
  performance.now = () => (vt.on ? vt.now : realNow());
  window.requestAnimationFrame = (cb) => {
    if (!vt.on) return realRaf(cb);
    const id = ++vt.id;
    vt.raf.set(id, cb);
    return id;
  };
  window.cancelAnimationFrame = (id) => (vt.raf.has(id) ? vt.raf.delete(id) : realCaf(id));
  window.setTimeout = (cb, ms = 0, ...rest) => {
    if (!vt.on || typeof cb !== "function") return realSet(cb, ms, ...rest);
    const id = ++vt.id;
    vt.timers.set(id, { at: vt.now + ms, cb: () => cb(...rest) });
    return id;
  };
  window.clearTimeout = (id) => (vt.timers.has(id) ? vt.timers.delete(id) : realClear(id));
  const flush = () => new Promise((r) => realSet(r, 0));
  vt.enable = () => {
    vt.now = realNow();
    vt.on = true;
  };
  vt.disable = () => {
    vt.on = false;
    for (const [, cb] of vt.raf) realRaf(cb);
    vt.raf.clear();
    for (const [, t] of vt.timers) realSet(t.cb, 0);
    vt.timers.clear();
  };
  vt.step = async (to) => {
    for (;;) {
      const due = [...vt.timers].filter(([, t]) => t.at <= to).sort((a, b) => a[1].at - b[1].at);
      if (!due.length) break;
      for (const [id, t] of due) {
        vt.timers.delete(id);
        vt.now = Math.max(vt.now, t.at);
        t.cb();
        await flush();
      }
    }
    vt.now = to;
    const callbacks = [...vt.raf.values()];
    vt.raf.clear();
    for (const cb of callbacks) cb(vt.now);
    await flush();
  };
  vt.touch = async (x, y, phase) => {
    const type = phase === "began" ? "pointerdown" : phase === "moved" ? "pointermove" : "pointerup";
    if (phase === "began") vt.target = document.elementFromPoint(x, y);
    const event = new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: "touch", isPrimary: true, clientX: x, clientY: y, button: type === "pointermove" ? -1 : 0, buttons: type === "pointerup" ? 0 : 1 });
    Object.defineProperty(event, "timeStamp", { value: vt.now });
    vt.target.dispatchEvent(event);
    await flush();
  };
});

/**
 * Web Animations on the virtual clock too (call after installVirtualClock): an animation started while the clock is on is
 * paused and stepped to the clock's time, so effects animated with element.animate() film the same on both sides.
 */
export const installVirtualAnimations = (page) =>
  page.addInitScript(() => {
    const real = Element.prototype.animate;
    const running = new Set();
    Element.prototype.animate = function (keyframes, options) {
      const animation = real.call(this, keyframes, options);
      const vt = window.__vt;
      if (vt?.on) {
        animation.pause();
        animation.currentTime = 0;
        running.add({ animation, start: vt.now });
      }
      return animation;
    };
    const install = () => {
      const vt = window.__vt;
      if (!vt) return void setTimeout(install, 0);
      const step = vt.step;
      vt.step = async (to) => {
        await step(to);
        for (const entry of [...running]) {
          const { animation, start } = entry;
          if (animation.playState === "idle") {
            running.delete(entry);
            continue;
          }
          const end = animation.effect?.getComputedTiming().endTime ?? 0;
          if (vt.now - start >= end) {
            running.delete(entry);
            animation.finish();
          } else animation.currentTime = vt.now - start;
        }
        await new Promise((r) => vt.realSet(r, 0));
      };
      const disable = vt.disable;
      vt.disable = () => {
        for (const { animation } of running) if (animation.playState === "paused") animation.play();
        running.clear();
        disable();
      };
    };
    install();
  });

/**
 * Runs `actions` ([ms, kind, ...args]) on the virtual clock and shoots at each of `shots` (virtual ms from the start).
 * `act(kind, args)` runs in the page for kinds other than "touch" ([ms, "touch", x, y, phase]).
 */
export async function film(page, { name, actions, shots }, out, act) {
  await page.evaluate(() => window.__vt.enable());
  const t0 = await page.evaluate(() => window.__vt.now);
  let from = 0;
  const frames = [];
  for (const at of [...shots].sort((a, b) => a - b)) {
    await page.evaluate(
      async ({ t0, from, to, actions, act }) => {
        const vt = window.__vt;
        const run = new Function("kind", "args", `return (${act})(kind, args)`);
        let k = 0;
        for (let t = from; t <= to; t += 4) {
          while (k < actions.length && actions[k][0] <= t) {
            const [, kind, ...rest] = actions[k++];
            vt.now = t0 + t;
            if (kind === "touch") await vt.touch(...rest);
            else {
              await run(kind, rest);
              // A state change from outside React renders in scheduler tasks that may yield past one flush: let it finish at this time.
              await new Promise((r) => vt.realSet(r, 40));
            }
          }
          await vt.step(t0 + t);
        }
      },
      { t0, from, to: at, actions: actions.filter(([ms]) => ms >= from && ms <= at), act: act.toString() },
    );
    from = at + 4;
    await page.evaluate(() => new Promise((r) => window.__vt.realRaf(() => window.__vt.realRaf(() => window.__vt.realRaf(r)))));
    await page.waitForTimeout(150);
    const frame = `${name}-${at}`;
    await page.screenshot({ path: join(out, `${frame}.png`) });
    frames.push(frame);
  }
  await page.evaluate(() => window.__vt.disable());
  return frames;
}
