/** SwiftUI's `.spring(response:dampingFraction:)` released from rest, `elapsed` in ms. */
export function springProgress(elapsed: number, response: number, damping: number): number {
  if (elapsed <= 0) return 0;
  const t = elapsed / 1000;
  const w0 = (2 * Math.PI) / response;
  if (damping < 1) {
    const wd = w0 * Math.sqrt(1 - damping * damping);
    return 1 - Math.exp(-damping * w0 * t) * (Math.cos(wd * t) + ((damping * w0) / wd) * Math.sin(wd * t));
  }
  if (damping === 1) return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
  const s = w0 * Math.sqrt(damping * damping - 1);
  const r1 = -damping * w0 + s;
  const r2 = -damping * w0 - s;
  return 1 - (r2 * Math.exp(r1 * t) - r1 * Math.exp(r2 * t)) / (r2 - r1);
}

/** Conservative: tests the envelope, not the value. */
export function springSettled(elapsed: number, response: number, damping: number, epsilon = 0.001): boolean {
  if (elapsed <= 0) return false;
  const w0 = (2 * Math.PI) / response;
  const rate = damping <= 1 ? damping * w0 : w0 * (damping - Math.sqrt(damping * damping - 1));
  return Math.exp((-rate * elapsed) / 1000) * (1 + (w0 * elapsed) / 1000) < epsilon;
}
