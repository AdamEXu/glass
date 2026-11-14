/**
 * Progress (0 → 1) of a SwiftUI spring `.spring(response:dampingFraction:)`
 * released from rest, `elapsed` ms after it starts (0 before).
 */
export function springProgress(elapsed: number, response: number, damping: number): number {
  if (elapsed <= 0) return 0;
  const t = elapsed / 1000;
  const w0 = (2 * Math.PI) / response;
  if (damping < 1) {
    const wd = w0 * Math.sqrt(1 - damping * damping);
    return 1 - Math.exp(-damping * w0 * t) * (Math.cos(wd * t) + ((damping * w0) / wd) * Math.sin(wd * t));
  }
  if (damping === 1) return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
  // Overdamped: two real roots.
  const s = w0 * Math.sqrt(damping * damping - 1);
  const r1 = -damping * w0 + s;
  const r2 = -damping * w0 - s;
  return 1 - (r2 * Math.exp(r1 * t) - r1 * Math.exp(r2 * t)) / (r2 - r1);
}

/** Whether a spring is within `epsilon` of rest at `elapsed` ms (conservatively: its envelope). */
export function springSettled(elapsed: number, response: number, damping: number, epsilon = 0.001): boolean {
  if (elapsed <= 0) return false;
  const w0 = (2 * Math.PI) / response;
  const rate = damping <= 1 ? damping * w0 : w0 * (damping - Math.sqrt(damping * damping - 1));
  return Math.exp((-rate * elapsed) / 1000) * (1 + (w0 * elapsed) / 1000) < epsilon;
}
