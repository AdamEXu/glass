// Films of the input fixture on a virtual clock, for the research fixture and this lab alike: performance.now, rAF and
// setTimeout run on virtual time (virtual-clock.mjs), and so do CSS animations (the caret's blink, transitions): each is
// paused and its currentTime set from the virtual clock every 4 ms step, rebased when the page itself restarts it.
//
//   node scripts/input-film.mjs OUT_DIR [--research] [--base URL] [--only blink,type] [--scheme light|dark]
//
// Cases: blink (one full cycle after the caret appears), type (vertical field and editor growing), secure (the 2 s reveal),
// select (selection menu opening), caret (caret menu after its 305 ms), more (the chevron's morph into a menu).
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { installVirtualClock } from "./virtual-clock.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : fallback);
const research = args.includes("--research") ? (args.splice(args.indexOf("--research"), 1), true) : false;
const base = flag("--base", research ? "http://localhost:3000" : "http://127.0.0.1:3341");
const url = research ? `${base}/input?nowarm=1` : `${base}/lab/input`;
const only = flag("--only", null)?.split(",");
const schemes = flag("--scheme", "light,dark").split(",");
const [out] = args;
mkdirSync(out, { recursive: true });

const R = (kind, title, k = {}) => ({ kind, title, ...k });
const SCENE = (scheme) => ({
  title: "Input",
  container: "none",
  nav: 0,
  scheme,
  sections: [{ rows: [R("field", "Name", { text: "Ada Lovelace Byron" }), R("secure", "Password"), R("multi", "Bio", { lineMin: 3, lineMax: 6 }), R("editor", "", { minHeight: 120 }), R("field", "Low", { text: "Lower field text" })] }],
});
const range = (from, to, step) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
const typing = (row, text, from, every) => [...text].map((c, i) => [from + i * every, "type", row, c]);

const CASES = {
  blink: { actions: [[0, "focus", 0, 5]], shots: [0, 170, 190, ...range(200, 1240, 20)] },
  type: { actions: [[0, "focus", 2, 0], ...typing(2, "a\nb\nc\nd\ne\nf\ng", 300, 150), [1500, "focus", 3, 0], ...typing(3, "one\ntwo\nthree\nfour\nfive\nsix\nseven", 1700, 60)], shots: [...range(0, 1450, 150), ...range(1700, 4000, 120)] },
  secure: { actions: [[0, "focus", 1, 0], [300, "type", 1, "a"], [600, "type", 1, "b"], [3000, "type", 1, "c"], [3400, "backspace", 1]], shots: [290, 310, 590, 610, 1000, 2000, 2590, 2610, 3010, 3390, 3410, 3700] },
  select: { actions: [[0, "focus", 0, 0], [300, "press", 0, 0, 4]], shots: [296, ...range(304, 520, 12), 700] },
  caret: { actions: [[0, "focus", 0, 4], [400, "press", 0, 4, 4]], shots: [404, 600, 700, ...range(704, 960, 16), 1100] },
  more: { actions: [[0, "focus", 4, 0], [100, "press", 4, 0, 5], [800, "chevron", "began"], [860, "chevron", "ended"]], shots: [790, 1100, 1200, ...range(1220, 1700, 20), 1900] },
};

const browser = await chromium.launch({ channel: "chrome", headless: false, ignoreDefaultArgs: ["--force-color-profile=srgb"], args: ["--window-position=-3000,-3000", "--window-size=600,1000"] });
const page = await browser.newPage({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 3 });
page.on("pageerror", (e) => console.log("pageerror", e.message));
await installVirtualClock(page);
await page.addInitScript(() => {
  const capture = Element.prototype.setPointerCapture;
  Element.prototype.setPointerCapture = function (id) {
    try {
      capture.call(this, id);
    } catch {}
  };
  const anims = new Map();
  window.__animStep = () => {
    const vt = window.__vt;
    for (const a of document.getAnimations()) {
      let s = anims.get(a);
      if (!s) {
        a.pause();
        s = { start: vt.now, set: 0 };
        anims.set(a, s);
      } else if (Math.abs((a.currentTime ?? 0) - s.set) > 0.01) s.start = vt.now - (a.currentTime ?? 0);
      s.set = vt.now - s.start;
      a.currentTime = s.set;
    }
  };
  window.__animReset = () => anims.clear();
});
await page.goto(url, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
await page.waitForFunction(() => typeof window.__setInputScene === "function");

const act = async (kind, args) => {
  const fields = () => document.querySelectorAll(".glass-input__field");
  const f = fields()[args[0]];
  const rect = () => f.getBoundingClientRect();
  const pointer = (type, target, x, y) => target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: "touch", isPrimary: true, clientX: x, clientY: y, button: 0, buttons: type === "pointerup" ? 0 : 1 }));
  if (kind === "focus") {
    f.focus();
    f.setSelectionRange(args[1], args[1]);
  } else if (kind === "type" || kind === "backspace") {
    // Through the value setter and an input event, as a keyboard would land: execCommand drops keys in a window without focus.
    const el = document.activeElement;
    const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set;
    const a = el.selectionStart;
    const b = el.selectionEnd;
    const typed = kind === "type";
    const from = typed || a !== b ? a : Math.max(0, a - 1);
    set.call(el, el.value.slice(0, from) + (typed ? args[1] : "") + el.value.slice(b));
    el.setSelectionRange(from + (typed ? args[1].length : 0), from + (typed ? args[1].length : 0));
    el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: typed ? (args[1] === "\n" ? "insertLineBreak" : "insertText") : "deleteContentBackward", data: typed ? args[1] : null }));
  } else if (kind === "press") {
    f.setSelectionRange(args[1], args[2]);
    const r = rect();
    pointer("pointerdown", f, r.x + 20, r.y + 10);
    pointer("pointerup", f, r.x + 20, r.y + 10);
  } else if (kind === "chevron") {
    const el = [...document.querySelectorAll(".glass-input-menu__more")].find((b) => b.closest("[data-open]"));
    const r = el.getBoundingClientRect();
    const target = args[0] === "began" ? el : document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) ?? el;
    pointer(args[0] === "began" ? "pointerdown" : "pointerup", target, r.x + r.width / 2, r.y + r.height / 2);
  }
};

const quiet = () =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        let calm = 0;
        const check = () => {
          // The lab rehearses each edit menu's glass at idle (research runs with ?nowarm=1): faint frames over the text.
          calm = document.querySelector('[data-phase="rehearsing"], .glass-menu-edit[data-shown="true"]') ? 0 : calm + 100;
          if (calm >= 2500) resolve();
          else setTimeout(check, 100);
        };
        check();
      }),
  );

for (const scheme of schemes) {
  for (const [name, c] of Object.entries(CASES)) {
    if (only && !only.includes(name)) continue;
    await page.evaluate((s) => window.__setInputScene(s), SCENE(scheme));
    await page.waitForTimeout(600);
    // Every field focused once, so each edit menu is mounted and its glass rehearsed before the clock starts.
    await page.evaluate(() => {
      for (const f of document.querySelectorAll(".glass-input__field")) f.focus();
      document.activeElement.blur();
    });
    await page.waitForFunction(() => [...document.querySelectorAll(".glass-effect")].every((el) => el.dataset.ready === "true"), null, { timeout: 30000 }).catch(() => console.log("glass not ready"));
    await quiet();
    await page.evaluate(() => window.__animReset());
    await page.evaluate(() => window.__vt.enable());
    const t0 = await page.evaluate(() => window.__vt.now);
    let from = 0;
    for (const at of c.shots) {
      await page.evaluate(
        async ({ t0, from, to, actions, act }) => {
          const vt = window.__vt;
          const run = new Function("kind", "args", `return (${act})(kind, args)`);
          let k = 0;
          const steps = [];
          for (let t = from; t < to; t += 4) steps.push(t);
          steps.push(to);
          for (const t of steps) {
            while (k < actions.length && actions[k][0] <= t) {
              const [, kind, ...rest] = actions[k++];
              vt.now = t0 + t;
              await run(kind, rest);
              await new Promise((r) => vt.realSet(r, 40));
            }
            await vt.step(t0 + t);
            window.__animStep();
          }
        },
        { t0, from, to: at, actions: c.actions.filter(([ms]) => ms >= from && ms <= at), act: act.toString() },
      );
      from = at + 4;
      await page.evaluate(() => new Promise((r) => window.__vt.realRaf(() => window.__vt.realRaf(() => window.__vt.realRaf(r)))));
      await page.waitForTimeout(120);
      await page.screenshot({ path: join(out, `${name}-${scheme}-${String(at).padStart(4, "0")}.png`) });
    }
    await page.evaluate(() => {
      window.__vt.disable();
      for (const a of document.getAnimations()) a.play();
      document.activeElement?.blur();
    });
    await page.mouse.click(2, 860);
    await page.waitForTimeout(600);
  }
}
writeFileSync(join(out, "done.json"), "{}");
console.log("films", out, browser.version());
await browser.close();
