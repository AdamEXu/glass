// Jobs for controls-shots.mjs: rest scenes of every control in light and dark, and scripted touches with shots along them.
//
//   node scripts/control-jobs.mjs OUT.json
import { writeFileSync } from "node:fs";

const out = process.argv[2];
const jobs = [];
const SCHEMES = { light: "#FFFFFF", dark: "#000000" };

const hold = (x, y, ms) => [
  [0, x, y, "began"],
  ...Array.from({ length: Math.floor(ms / 16) }, (_, i) => [16 * (i + 1), x, y, "stationary"]),
  [ms, x, y, "ended"],
];
const drag = (x0, y, x1, start, ms, end = ms + 120, step = 8) => {
  const touches = [[0, x0, y, "began"]];
  for (let t = start; t <= start + ms; t += step) touches.push([t, x0 + ((x1 - x0) * (t - start)) / ms, y, "moved"]);
  touches.push([end, x1, y, "ended"]);
  return touches;
};
const add = (page, name, scene, touches, shots) => {
  if (!touches) return jobs.push({ name, page, scene, settle: 700 });
  for (const at of shots) jobs.push({ name: `${name}-${at}`, page, scene, touches, at });
};

for (const [scheme, white] of Object.entries(SCHEMES)) {
  const s = scheme[0];
  // Switch
  const switches = [];
  [0, 1].forEach((on, row) =>
    [{}, { tint: "#FF2D55" }, { disabled: 1 }].forEach((extra, col) => switches.push({ id: `s${row}${col}`, x: 80 + 120 * col, y: 120 + 60 * row, on, ...extra })),
  );
  for (const backdrop of [white, "stripes"]) add("switch", `switch-rest-${s}-${backdrop.replace("#", "")}`, { scheme, backdrop, items: switches }, null);
  const one = (on, backdrop) => ({ scheme, backdrop, items: [{ id: "a", x: 201, y: 300, on }] });
  add("switch", `switch-press-${s}`, one(0, "stripes"), hold(190, 300, 420), [60, 160, 320, 470, 620, 900]);
  add("switch", `switch-drag-${s}`, one(0, "dots"), drag(190, 300, 230, 120, 220, 420), [100, 200, 300, 380, 500, 640]);
  add("switch", `switch-back-${s}`, one(1, white), drag(212, 300, 160, 100, 300, 600), [150, 300, 450, 700]);

  // Slider
  const sliders = [];
  let y = 40;
  const row = (c) => {
    sliders.push({ id: `r${sliders.length}`, x: 201, y, width: 300, ...c });
    y += 46;
  };
  row({ value: 0.5 });
  row({ value: 0 });
  row({ value: 1 });
  row({ value: 0.3, tint: "#FF2D55" });
  row({ value: 0.3, disabled: 1 });
  row({ value: 0.5, step: 0.1 });
  row({ value: 0.5, step: 0.25 });
  row({ value: 0.5, ticks: [0, 0.25, 0.5, 0.75, 1] });
  row({ value: 0.7, neutral: 0.5 });
  row({ value: 0.5, thumbHidden: 1 });
  row({ value: 0.5, minLabel: "0", maxLabel: "100" });
  row({ value: 0.5, minIcon: "volume", maxIcon: "volume-2" });
  for (const backdrop of [white, "stripes"]) add("slider", `slider-rest-${s}-${backdrop.replace("#", "")}`, { scheme, backdrop, items: sliders }, null);
  const thumb = 201 - 150 + 18.5 + (300 - 37) * 0.5;
  const slider = (backdrop, extra = {}) => ({ scheme, backdrop, items: [{ id: "a", x: 201, y: 300, width: 300, value: 0.5, ...extra }] });
  add("slider", `slider-press-${s}`, slider("stripes"), hold(thumb, 300, 400), [80, 200, 380, 520, 700]);
  add("slider", `slider-drag-${s}`, slider("dots"), drag(thumb, 300, thumb + 90, 60, 300, 360), [100, 200, 300, 400, 480, 600, 900]);
  add("slider", `slider-fling-${s}`, slider("lines"), drag(thumb, 300, thumb + 120, 60, 80, 140, 4), [120, 180, 240, 320, 450, 700]);
  add("slider", `slider-ends-${s}`, slider(white, { value: 0.9 }), drag(201 - 150 + 18.5 + 263 * 0.9, 300, 400, 60, 260, 420), [200, 330, 480, 600, 900]);
  add("slider", `slider-ticks-${s}`, slider(white, { ticks: [0, 0.25, 0.5, 0.75, 1] }), drag(thumb, 300, thumb - 70, 60, 200, 300), [150, 260, 400, 600]);

  // Segmented
  const seg = [];
  y = 50;
  const srow = (c, h = 32) => {
    seg.push({ id: `g${seg.length}`, x: 201, y, ...c });
    y += h + 22;
  };
  srow({ labels: ["One", "Two", "Three"] });
  srow({ labels: ["Day", "Week", "Month", "Year"], selection: 2 });
  srow({ icons: ["sun", "moon", "star"], selection: 1 });
  srow({ labels: ["Small", "Mini"], size: "mini", width: 200 });
  srow({ labels: ["Large", "Extra"], size: "large", selection: 1 }, 49);
  srow({ labels: ["Fixed", "Hug", "Width"], fixed: 1 });
  srow({ labels: ["Off", "On", "Maybe"], off: [2] });
  srow({ labels: ["Dis", "Abled"], disabled: 1 });
  for (const backdrop of [white, "stripes"]) add("segmented", `segmented-rest-${s}-${backdrop.replace("#", "")}`, { scheme, backdrop, items: seg }, null);
  const segOne = (backdrop, extra = {}) => ({ scheme, backdrop, items: [{ id: "a", x: 201, y: 300, width: 354, labels: ["One", "Two", "Three"], ...extra }] });
  const left = 201 - 177;
  const pitch = 354 / 3;
  add("segmented", `segmented-press-${s}`, segOne("stripes"), hold(left + pitch / 2, 300, 450), [80, 200, 400, 520, 700]);
  add("segmented", `segmented-drag-${s}`, segOne("dots"), drag(left + pitch / 2, 300, left + pitch * 2.4, 60, 360, 520), [120, 240, 360, 460, 560, 680, 900]);
  add("segmented", `segmented-tap-${s}`, segOne(white), hold(left + pitch * 2.5, 300, 90), [40, 160, 260, 380, 600]);

  // Buttons
  const buttons = [];
  const variants = ["glass", "glassProminent", "bordered", "borderedProminent", "borderless", "plain"];
  variants.forEach((style, i) => {
    buttons.push({ id: `v${i}`, x: 100, y: 50 + 52 * i, style, label: "Button" });
    buttons.push({ id: `t${i}`, x: 300, y: 50 + 52 * i, style, label: "Tinted", tint: "#FF2D55" });
  });
  ["mini", "small", "regular", "large", "extraLarge"].forEach((size, i) => buttons.push({ id: `z${i}`, x: 100, y: 380 + 60 * i, style: "glass", size, label: size }));
  buttons.push({ id: "c1", x: 260, y: 380, style: "glass", shape: "circle", icon: "plus", iconOnly: 1, label: "Add" });
  buttons.push({ id: "c2", x: 330, y: 380, style: "glassProminent", shape: "circle", icon: "check", label: "Done" });
  buttons.push({ id: "r1", x: 290, y: 450, style: "bordered", shape: "rect", radius: 8, icon: "download", label: "Get" });
  buttons.push({ id: "d1", x: 290, y: 510, style: "glass", role: "destructive", icon: "trash-2", label: "Delete" });
  buttons.push({ id: "x1", x: 290, y: 570, style: "glassProminent", disabled: 1, label: "Off" });
  buttons.push({ id: "x2", x: 290, y: 630, style: "bordered", disabled: 1, label: "Off" });
  buttons.push({ id: "x3", x: 290, y: 690, style: "glass", disabled: 1, label: "Off" });
  for (const backdrop of [white, "stripes"]) add("buttons", `buttons-rest-${s}-${backdrop.replace("#", "")}`, { scheme, backdrop, items: buttons }, null);
  const btn = (style, backdrop) => ({ scheme, backdrop, items: [{ id: "a", x: 201, y: 300, style, label: "Continue", size: "large" }] });
  add("buttons", `buttons-glass-press-${s}`, btn("glass", "stripes"), hold(215, 304, 500), [80, 200, 450, 620, 900]);
  add("buttons", `buttons-prominent-press-${s}`, btn("glassProminent", "dots"), hold(190, 296, 300), [120, 260, 420, 700]);
  add("buttons", `buttons-bordered-press-${s}`, btn("bordered", white), hold(201, 300, 200), [100, 260, 330, 600]);
  for (const style of ["bordered", "borderedProminent", "borderless", "plain"]) jobs.push({ name: `buttons-${style}-held-${s}`, page: "buttons", scene: btn(style, white), mouse: [201, 300], at: 400 });
}

writeFileSync(out, JSON.stringify(jobs));
console.log(jobs.length, "jobs");
