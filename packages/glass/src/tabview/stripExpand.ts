function progress(ms: number, response: number, damping: number) {
  if (ms <= 0) return 0;
  const t = ms / 1000;
  const w0 = (2 * Math.PI) / response;
  const wd = w0 * Math.sqrt(1 - damping * damping);
  return 1 - Math.exp(-damping * w0 * t) * (Math.cos(wd * t) + ((damping * w0) / wd) * Math.sin(wd * t));
}

/**
 * Measured on iOS: the iPhone Duo's strip widens `delay` ms after touch-down, or once the finger is `early` pt down
 * the strip (not up it), and lets go `fallDelay` ms after lift-off. A touch lifted before then never widens.
 * `stretchShift`: the stretched lens's center moves down the strip by this per pt of stretch, either direction.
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
