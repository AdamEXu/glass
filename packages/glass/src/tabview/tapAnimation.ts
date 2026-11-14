import table from "./tap-animation.json";
import padTable from "./tap-animation-pad.json";

// Measured on iOS: the selection morph after a tap. The lens center follows one curve for every distance, its size
// stretches with the distance travelled, and the selection fill fades out as the lens lifts and back in as it settles.
export const TAP_DURATION = table.progress.length * table.step;

export type Rect = { x: number; y: number; width: number; height: number };

const DISTANCES = Object.keys(table.sizes)
  .map(Number)
  .sort((a, b) => a - b);
/** The resting button size the curves were measured on. */
const MEASURED = { width: 95, height: 54 };

export type TapState = {
  lens: Rect;
  pillAlpha: number;
  platter: { dw: number; dh: number };
};

export function sampleTap(from: Rect, to: Rect, elapsed: number): TapState {
  const at = Math.max(0, elapsed) / table.step;
  const read = (values: number[]) => {
    const i = Math.min(Math.floor(at), values.length - 1);
    const next = Math.min(i + 1, values.length - 1);
    return values[i] + (values[next] - values[i]) * Math.min(1, at - i);
  };
  const progress = read(table.progress);
  const fromCenter = from.x + from.width / 2;
  const toCenter = to.x + to.width / 2;
  const distance = Math.abs(toCenter - fromCenter);

  const upper = DISTANCES.find((d) => d >= distance) ?? DISTANCES[DISTANCES.length - 1];
  const lower = [...DISTANCES].reverse().find((d) => d <= distance) ?? DISTANCES[0];
  const mix = upper === lower ? 0 : (distance - lower) / (upper - lower);
  // iOS stretches the lens less moving left than right over the same distance, so a measured leftward curve wins.
  const leftward = toCenter < fromCenter;
  const curve = (key: "w" | "h") => {
    const sizes = table.sizes as Record<string, { w: number[]; h: number[] }>;
    const left = (table as { sizesLeft?: Record<string, { w: number[]; h: number[] }> }).sizesLeft ?? {};
    const pick = (d: number) => (leftward && left[String(d)]) || sizes[String(d)];
    const a = read(pick(lower)[key]);
    const b = read(pick(upper)[key]);
    return a + (b - a) * mix;
  };
  const restWidth = from.width + (to.width - from.width) * Math.min(1, progress);
  const restHeight = from.height + (to.height - from.height) * Math.min(1, progress);
  const width = restWidth + (curve("w") - MEASURED.width) * (to.height / MEASURED.height);
  const height = restHeight + (curve("h") - MEASURED.height) * (to.height / MEASURED.height);
  const centerX = fromCenter + (toCenter - fromCenter) * progress;
  const centerY = to.y + to.height / 2 + read(table.centerY);

  return {
    lens: { x: centerX - width / 2, y: centerY - height / 2, width, height },
    pillAlpha: read(table.pillAlpha),
    platter: { dw: read(table.platter.dw), dh: read(table.platter.dh) },
  };
}

// Measured on iPad: a quick tap slides the opaque selection fill on a critically damped spring and lifts no lens;
// only a press does.
export const PAD_TAP_LATENCY = 0;
const PAD_TAP = { delay: 95, omega: 19, growWidth: 1.3, growHeight: 0.6 };
export const PAD_TAP_DURATION = PAD_TAP.delay + 520;

export function samplePadTap(from: Rect, to: Rect, elapsed: number): TapState {
  const t = Math.max(0, elapsed - PAD_TAP.delay) / 1000;
  const p = 1 - (1 + PAD_TAP.omega * t) * Math.exp(-PAD_TAP.omega * t);
  const bump = 4 * p * (1 - p);
  const fromCenter = from.x + from.width / 2;
  const toCenter = to.x + to.width / 2;
  const width = from.width + (to.width - from.width) * p + PAD_TAP.growWidth * bump;
  const height = from.height + (to.height - from.height) * p + PAD_TAP.growHeight * bump;
  const centerX = fromCenter + (toCenter - fromCenter) * p;
  const centerY = from.y + from.height / 2 + (to.y + to.height / 2 - from.y - from.height / 2) * p;
  const at = Math.max(0, elapsed) / padTable.step;
  const read = (values: number[]) => {
    const i = Math.min(Math.floor(at), values.length - 1);
    const next = Math.min(i + 1, values.length - 1);
    return values[i] + (values[next] - values[i]) * Math.min(1, at - i);
  };
  return {
    lens: { x: centerX - width / 2, y: centerY - height / 2, width, height },
    pillAlpha: 1,
    platter: { dw: read(padTable.platter.dw), dh: read(padTable.platter.dh) },
  };
}
