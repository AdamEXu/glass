// Stills of the menu fixture in headed real Chrome on the display's own colour profile, for the research fixture and this
// lab alike, so two output directories compare with static_diff.py. A job is a scene and either nothing (a rest shot: the
// menu opens by itself, or by a real touch for pickers and context menus, then `then` taps rows by title) or `touches` run
// on a virtual clock, with timers and frames stepped 4 ms at a time, shot at `at` ms.
//
//   node scripts/menu-shots.mjs JOBS.json OUT_DIR [--research] [--base URL] [--prefix /lab] [--query ?nowarm=1] [--only a,b]
//
// Touches: [ms, target, phase], target [x, y] | { source: true } | { row: TITLE, dx?, dy? } | { panel: [u, v], dx?, dy? }
// | { from: target, to: target, u }; phase began | moved | ended. Targets resolve in the page when they're dispatched.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : fallback);
const research = args.includes("--research") ? (args.splice(args.indexOf("--research"), 1), true) : false;
const base = flag("--base", research ? "http://localhost:3000" : "http://127.0.0.1:3271");
const prefix = flag("--prefix", research ? "" : "/lab");
const query = flag("--query", research ? "?nowarm=1" : "");
const only = flag("--only", null)?.split(",");
const [jobsFile, out] = args;
mkdirSync(out, { recursive: true });
const SIZES = { phone: [402, 874], pad: [1032, 1376] };
const P = research ? "menu" : "glass-menu";
const all = JSON.parse(readFileSync(jobsFile, "utf8")).filter((j) => !only || only.some((o) => j.name.startsWith(o)));

const browser = await chromium.launch({ channel: "chrome", headless: false, ignoreDefaultArgs: ["--force-color-profile=srgb"], args: ["--window-position=-3000,-3000", "--window-size=600,1000"] });

const init = () => {
  const realNow = performance.now.bind(performance);
  const realRaf = window.requestAnimationFrame.bind(window);
  const realCaf = window.cancelAnimationFrame.bind(window);
  const realSet = window.setTimeout.bind(window);
  const realClear = window.clearTimeout.bind(window);
  const vt = { on: false, now: 0, id: 1e6, raf: new Map(), timers: new Map(), realRaf, realSet };
  window.__vt = vt;
  // The synthetic pointer isn't one the browser knows: capture would throw and cut a press handler short.
  const capture = Element.prototype.setPointerCapture;
  Element.prototype.setPointerCapture = function (id) {
    try {
      capture.call(this, id);
    } catch {}
  };
  performance.now = () => (vt.on ? vt.now : realNow());
  window.requestAnimationFrame = (cb) => {
    if (!vt.on) return realRaf(cb);
    const id = ++vt.id;
    vt.raf.set(id, cb);
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    if (vt.raf.has(id)) vt.raf.delete(id);
    else realCaf(id);
  };
  window.setTimeout = (cb, ms, ...rest) => {
    if (!vt.on || !ms || typeof cb !== "function") return realSet(cb, ms, ...rest);
    const id = ++vt.id;
    vt.timers.set(id, { at: vt.now + ms, cb: () => cb(...rest) });
    return id;
  };
  window.clearTimeout = (id) => {
    if (vt.timers.has(id)) vt.timers.delete(id);
    else realClear(id);
  };
  const flush = () => new Promise((r) => realSet(() => realSet(r, 0), 0));
  vt.enable = () => {
    vt.now = realNow();
    vt.on = true;
  };
  vt.disable = () => {
    vt.on = false;
    for (const cb of vt.raf.values()) realRaf(cb);
    vt.raf.clear();
    for (const t of vt.timers.values()) realSet(t.cb, 0);
    vt.timers.clear();
  };
  vt.frame = async () => {
    for (;;) {
      const due = [...vt.timers].filter(([, t]) => t.at <= vt.now).sort((a, b) => a[1].at - b[1].at);
      if (!due.length) break;
      for (const [id, t] of due) {
        if (!vt.timers.has(id)) continue;
        vt.timers.delete(id);
        t.cb();
      }
      await flush();
    }
    const callbacks = [...vt.raf.values()];
    vt.raf.clear();
    for (const cb of callbacks) cb(vt.now);
    await flush();
  };
  const center = (el) => {
    const r = el.getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2, r];
  };
  vt.resolve = (spec, p) => {
    if (Array.isArray(spec)) return spec;
    if (spec.from) {
      const a = vt.resolve(spec.from, p);
      const b = vt.resolve(spec.to, p);
      return [a[0] + (b[0] - a[0]) * spec.u, a[1] + (b[1] - a[1]) * spec.u];
    }
    let at = [0, 0];
    if (spec.source) at = center(document.querySelector("[data-source] [data-menu-source]") ?? document.querySelector("[data-source] > :not([aria-hidden])")).slice(0, 2);
    else if (spec.row) {
      const row = [...document.querySelectorAll(`.${p}-panel [data-menu-row]`)].filter((e) => e.dataset.title === spec.row).pop();
      if (row) at = center(row).slice(0, 2);
    } else if (spec.panel) {
      // Its laid-out box, not its transformed one: the panel leans after the finger being placed.
      const el = document.querySelector(`.${p}-panel[data-menu-level="0"]`);
      at = [el.offsetLeft + el.offsetWidth * spec.panel[0], el.offsetTop + el.offsetHeight * spec.panel[1]];
    }
    return [at[0] + (spec.dx ?? 0), at[1] + (spec.dy ?? 0)];
  };
  vt.touch = async ([, spec, phase], p) => {
    const [x, y] = vt.resolve(spec, p);
    const type = phase === "began" ? "pointerdown" : phase === "moved" ? "pointermove" : phase === "cancelled" ? "pointercancel" : "pointerup";
    if (phase === "began") vt.target = document.elementFromPoint(x, y);
    const event = new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: "touch", isPrimary: true, clientX: x, clientY: y, button: type === "pointermove" ? -1 : 0, buttons: type === "pointerup" ? 0 : 1 });
    (type === "pointerdown" ? vt.target : document.elementFromPoint(x, y) ?? vt.target).dispatchEvent(event);
    await flush();
  };
};

const pages = {};
async function pageFor(dsf) {
  if (pages[dsf]) return pages[dsf];
  const page = await browser.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: dsf });
  page.on("pageerror", (e) => console.log("pageerror", e.message));
  await page.addInitScript(init);
  await page.goto(`${base}${prefix}/menu${query}`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
  await page.waitForFunction(() => typeof window.__setMenuScene === "function");
  pages[dsf] = page;
  return page;
}

const quiet = (page) =>
  page.evaluate(
    (p) =>
      new Promise((resolve) => {
        let calm = 0;
        const check = () => {
          calm = document.querySelector(`.${p}-layer[data-phase="rehearsing"]`) ? 0 : calm + 100;
          if (calm >= 1200) resolve();
          else setTimeout(check, 100);
        };
        check();
      }),
    P,
  );

const boxes = {};
for (const job of all) {
  const device = job.scene.device ?? "phone";
  const page = await pageFor(device === "pad" ? 2 : 3);
  const [w, h] = SIZES[device];
  await page.setViewportSize({ width: w, height: h });
  await page.mouse.move(2, 2);
  await page.evaluate((s) => window.__setMenuScene(s), { ...job.scene, open: job.touches ? 0 : (job.scene.kind ?? "menu") === "menu" ? 1 : 0 });
  await page.waitForTimeout(500);
  await page.waitForFunction(() => [...document.querySelectorAll(".glass-effect")].every((el) => el.dataset.ready === "true"), null, { timeout: 30_000 }).catch(() => console.log("glass not ready:", job.name));
  if (job.touches) {
    await quiet(page);
    await page.evaluate(
      async ({ touches, at, p }) => {
        const vt = window.__vt;
        vt.enable();
        const t0 = vt.now;
        let i = 0;
        for (let t = 0; t <= at; t += 4) {
          vt.now = t0 + t;
          while (i < touches.length && touches[i][0] <= t) await vt.touch(touches[i++], p);
          await vt.frame();
        }
      },
      { touches: job.touches, at: job.at, p: P },
    );
    await page.evaluate(() => new Promise((r) => window.__vt.realRaf(() => window.__vt.realRaf(() => window.__vt.realRaf(r)))));
    await page.waitForTimeout(150);
  } else {
    const k = job.scene.kind ?? "menu";
    if (k !== "menu") {
      await quiet(page);
      const at = await page.evaluate((n) => {
        const el = document.querySelector(n === "picker" ? "[data-source] [data-menu-source]" : "[data-source] > span");
        const r = el?.getBoundingClientRect();
        return r ? [r.x + r.width / 2, r.y + r.height / 2] : null;
      }, k);
      if (at) {
        await page.mouse.move(...at);
        await page.mouse.down();
        await page.waitForTimeout(k === "context" ? 900 : 60);
        await page.mouse.up();
      }
    }
    for (const label of job.scene.then ?? []) {
      await page.waitForFunction((p) => document.querySelector(`.${p}-layer[data-phase=open]`), P, { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(150);
      const at = await page.evaluate(
        ([t, p]) => {
          const r = [...document.querySelectorAll(`.${p}-panel [data-menu-row]`)].filter((e) => e.dataset.title === t).pop()?.getBoundingClientRect();
          return r ? [r.x + r.width / 2, r.y + r.height / 2] : null;
        },
        [label, P],
      );
      if (at) {
        await page.mouse.move(...at);
        await page.mouse.down();
        await page.mouse.up();
        await page.waitForTimeout(900);
      }
    }
    await page.waitForFunction((p) => document.querySelector(`.${p}-layer[data-phase=open]`), P, { timeout: 8000 }).catch(() => console.log("not presented:", job.name));
    await page.mouse.move(2, 2);
    // A context menu opens under the held finger and leans after it: its release spring runs well over a second.
    await page.waitForTimeout(k === "context" ? 2500 : 400);
  }
  await page.screenshot({ path: join(out, `${job.name}.png`) });
  boxes[job.name] = await page.evaluate((p) => {
    const rects = [...document.querySelectorAll(`.${p}-panel, [data-source]`)].map((el) => el.getBoundingClientRect()).filter((r) => r.width);
    const pad = 30;
    if (!rects.length) return [0, 0, innerWidth, innerHeight, innerWidth];
    return [Math.max(0, Math.min(...rects.map((r) => r.left)) - pad), Math.max(0, Math.min(...rects.map((r) => r.top)) - pad), Math.min(innerWidth, Math.max(...rects.map((r) => r.right)) + pad), Math.min(innerHeight, Math.max(...rects.map((r) => r.bottom)) + pad), innerWidth];
  }, P);
  if (job.touches) await page.evaluate(() => window.__vt.disable());
  // Whatever is still open goes before the next scene.
  await page.evaluate((s) => window.__setMenuScene(s), { kind: "menu", items: [] });
}
writeFileSync(join(out, "boxes.json"), JSON.stringify(boxes));
console.log(all.length, "shots", out, browser.version());
await browser.close();
