/** An underdamped spring's progress `ms` after it starts (spring.ts; node runs this file for the fit, without it). */
function progress(ms: number, response: number, damping: number) {
  if (ms <= 0) return 0;
  const t = ms / 1000;
  const w0 = (2 * Math.PI) / response;
  const wd = w0 * Math.sqrt(1 - damping * damping);
  return 1 - Math.exp(-damping * w0 * t) * (Math.cos(wd * t) + ((damping * w0) / wd) * Math.sin(wd * t));
}

/**
 * The iPhone Duo's strip while touched (iOS trace, 14 gestures on both screens, web/scripts/duo-fit.mjs). Past the
 * touch's first swell (DUO_DRAG's platter) it widens: `delay` ms after touch-down, or as soon as the finger is
 * `early` pt down the strip (not up it), on a spring with an overshoot, and lets go `fallDelay` ms after lift-off.
 * A touch up before the delay never widens. The strip, lens and icons take it (pt at full); titles come in under the icons.
 * `stretchShift`: the stretched lens's center moves down the strip by this per pt of stretch, whichever way it travels.
 */
export const STRIP_EXPAND = {
  delay: 283.8657,
  early: 14.0625,
  response: 0.3298,
  damping: 0.4866,
  fallDelay: 57.7784,
  fallResponse: 0.3758,
  fallDamping: 0.6481,
  width: 23.6259,
  height: 7.2471,
  shift: -1.7641,
  stretchShift: 1.1125,
  lensWidth: 15.4026,
  iconRise: 7.3,
  titleDrop: 14.7,
  titleSize: 11,
  titleBlur: 3,
};

/** A touch on the strip: when it came down, when (if) it lifted, when (if) it first went `early` pt down the strip. */
export type StripClock = { down: number; up?: number; early?: number };

export function stripExpandAt(clock: StripClock | null, time: number, params: typeof STRIP_EXPAND = STRIP_EXPAND) {
  if (!clock) return 0;
  const start = Math.min(clock.down + params.delay, clock.early ?? Infinity);
  if (clock.up !== undefined && clock.up < start) return 0;
  if (time <= start) return 0;
  const rise = (t: number) => progress(t - start, params.response, params.damping);
  const fallAt = clock.up === undefined ? Infinity : clock.up + params.fallDelay;
  if (time <= fallAt) return rise(time);
  return rise(fallAt) * (1 - progress(time - fallAt, params.fallResponse, params.fallDamping));
}
