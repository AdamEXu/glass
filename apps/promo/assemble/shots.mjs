import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const PROMO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const OUT = join(PROMO, "out", "roughcut");
export const FPS = 60;
export const TOTAL = 2760;
export const BEAT = 30;
export const BAR = 120;

const out = (...p) => join(PROMO, "out", ...p);

// Ranges are [start, end) on the film grid, from section 2 of the treatment.
// `master` is the built shot's deliverable; a shot without one gets a slate.
// `caption` is burned in here only when the shot's master does not already carry it.
export const SHOTS = [
  { id: "S01", name: "Cold open", start: 0, end: 240, master: out("s01-cold-open", "final.mov") },
  { id: "S02", name: "Toggle", tag: "<Toggle />", start: 240, end: 420 },
  { id: "S03", name: "SegmentedPicker", tag: "<SegmentedPicker />", start: 420, end: 540 },
  {
    id: "S04",
    name: "Slider",
    tag: "<Slider />",
    start: 540,
    end: 720,
    master: out("s04-slider-macro", "master.mov"),
    caption: { text: "<Slider />", color: "#b4b3ad" },
  },
  {
    id: "S05",
    name: "ColorPicker",
    tag: "<ColorPicker />",
    start: 720,
    end: 960,
    master: out("s05-colorpicker", "final.mov"),
    caption: { text: "<ColorPicker />", color: "#b4b3ad" },
  },
  { id: "S06", name: "TabView on the phone", tag: "<TabView />", start: 960, end: 1200 },
  { id: "S07a", name: "Menu", tag: "<Menu />", start: 1200, end: 1260 },
  { id: "S07b", name: "Sheet", tag: "<Sheet />", start: 1260, end: 1320 },
  { id: "S07c", name: "GlassEffectContainer", tag: "<GlassEffectContainer />", start: 1320, end: 1380 },
  { id: "S08", name: "The fold", tag: '<TabView idiom="duo" />', start: 1380, end: 1680, master: out("s08-duo-fold", "final.mov") },
  { id: "S09a", name: "The strip", tag: '<TabView idiom="duo" />', start: 1680, end: 1860 },
  { id: "S09b", name: "Fold shut", tag: '<TabView idiom="duo" />', start: 1860, end: 1920 },
  { id: "S10", name: "Code", start: 1920, end: 2400 },
  { id: "S11", name: "End card", start: 2400, end: 2760, endCard: true },
];

// Lockup lines land on these frames (section 4D); each card holds until the next.
export const END_CARD_STEPS = [2400, 2520, 2550, 2580, 2610];

export function shotStatus(shot) {
  if (shot.master && existsSync(shot.master)) return "built";
  if (shot.endCard) return "card";
  return "slate";
}

export const fmtTime = (f) => (f / FPS).toFixed(2);
export const barsOf = (s) => `${Math.floor(s.start / BAR) + 1}-${Math.floor((s.end - 1) / BAR) + 1}`;
export const beatsOf = (s) => `${s.start / BEAT + 1}-${s.end / BEAT}`;
