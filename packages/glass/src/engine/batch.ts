import type { Material } from "../material";
import type { Rgba } from "./color";
import type { Box, ChannelMap, MaterialMaps } from "./maps";

/**
 * Glass of a GlassGroup, as stacks of filter layers. A filter's kernels are one for all it draws, so a stack holds glass of
 * one key (material and kernels), each with the maps it would draw alone.
 *
 * A stack costs ~65 render passes (~2.5 ms) wherever its glass is, and ~5 ms per megapixel of its box: bands of glass close
 * enough that their box costs less than another stack share one.
 */
export type BatchEntry<T> = { item: T; x: number; y: number; width: number; height: number; key: string };
export type BatchStack<T> = { entries: BatchEntry<T>[]; layer: Box };

/** How far a stack's layer reaches past its glass (pt): as far as a glass's own, for its blurs to read the same backdrop. */
export const BATCH_MARGIN = 40;
/** Maps of two members in a stack must not touch: each is an opaque image over this much around its glass. */
const mapReach = 10;
/** The most box (pt²) that sharing a stack may add to two bands of glass: what a stack's passes cost in pixels. */
const WORTH_MERGING = 110_000;
/** A stack's tallest box (pt). Taller, and off-screen glass would be re-sent with every frame (maps travel with the filter). */
const TALLEST = 520;

const clash = <T,>(a: BatchEntry<T>, b: BatchEntry<T>) => a.x - mapReach < b.x + b.width + mapReach && b.x - mapReach < a.x + a.width + mapReach && a.y - mapReach < b.y + b.height + mapReach && b.y - mapReach < a.y + a.height + mapReach;

type Band<T> = { entries: BatchEntry<T>[]; x: number; y: number; right: number; bottom: number };

const bandBox = <T,>(band: Band<T>): Box => ({ x: band.x, y: band.y, width: band.right - band.x, height: band.bottom - band.y });

const area = (b: Box) => (b.width + 2 * BATCH_MARGIN) * (b.height + 2 * BATCH_MARGIN);

export function batchStacks<T>(entries: BatchEntry<T>[]): BatchStack<T>[] {
  const byKey = new Map<string, BatchEntry<T>[]>();
  for (const e of entries) {
    const bucket = byKey.get(e.key);
    if (bucket) bucket.push(e);
    else byKey.set(e.key, [e]);
  }
  const out: Band<T>[] = [];
  for (const list of byKey.values()) {
    // Rows first: top to bottom, each glass joins the band it can.
    const sorted = [...list].sort((a, b) => a.y - b.y || a.x - b.x);
    const bands: Band<T>[] = [];
    for (const e of sorted) {
      let found: Band<T> | undefined;
      const alone = { x: e.x, y: e.y, width: e.width, height: e.height };
      for (const band of bands) {
        if (band.entries.some((o) => clash(o, e))) continue;
        const x = Math.min(band.x, e.x);
        const y = Math.min(band.y, e.y);
        const right = Math.max(band.right, e.x + e.width);
        const bottom = Math.max(band.bottom, e.y + e.height);
        const merged = { x, y, width: right - x, height: bottom - y };
        if (merged.height > TALLEST) continue;
        if (area(merged) - area(bandBox(band)) - area(alone) > WORTH_MERGING) continue;
        band.x = x;
        band.y = y;
        band.right = right;
        band.bottom = bottom;
        found = band;
        break;
      }
      if (found) found.entries.push(e);
      else bands.push({ entries: [e], x: e.x, y: e.y, right: e.x + e.width, bottom: e.y + e.height });
    }
    out.push(...bands);
  }
  return out.map((group) => {
    const b = bandBox(group);
    const x0 = Math.floor(b.x - BATCH_MARGIN);
    const y0 = Math.floor(b.y - BATCH_MARGIN);
    return { entries: group.entries, layer: { x: x0, y: y0, width: Math.ceil(b.x + b.width + BATCH_MARGIN) - x0, height: Math.ceil(b.y + b.height + BATCH_MARGIN) - y0 } };
  });
}

/** A member's maps on its stack's layer (their top-left, on the device's pixels as the glass is). */
export function batchPlacement<T>(entry: BatchEntry<T>, layer: Box, material: Material, dpr: number) {
  const reach = Math.ceil(material.outside) + 2;
  const snap = (v: number) => Math.round(v * dpr) / dpr;
  return { x: snap(entry.x - layer.x) - reach, y: snap(entry.y - layer.y) - reach, width: entry.width + 2 * reach, height: entry.height + 2 * reach };
}

const moved = (box: Box, x: number, y: number): Box => ({ ...box, x: box.x + x, y: box.y + y });

type Entry = { maps: MaterialMaps; x: number; y: number; width: number; height: number; tint: Rgba | null };

/** The filter's maps: every member's pieces where it is, over the constants they share. */
export function batchMaps(entries: Entry[]): MaterialMaps {
  const base = entries[0].maps;
  const channels: Record<string, ChannelMap> = {};
  for (const name of Object.keys(base.channels)) {
    channels[name] = {
      fill: base.channels[name].fill,
      interiors: entries.flatMap((e) => e.maps.channels[name].interiors.map((interior) => ({ ...interior, box: moved(interior.box, e.x, e.y) }))),
      pieces: entries.flatMap((e) => e.maps.channels[name].pieces.map((piece) => ({ ...piece, box: moved(piece.box, e.x, e.y), tile: piece.tile && moved(piece.tile, e.x, e.y) }))),
    };
  }
  return { ...base, channels: channels as MaterialMaps["channels"], tints: 0 };
}

/** The maps of one tint's layer: coverage everywhere, and a weight of 1 on the members of that tint. */
export function tintLayerMaps(base: MaterialMaps, entries: Entry[], tint: Rgba): MaterialMaps {
  const same = entries.filter((e) => e.tint && e.tint.r === tint.r && e.tint.g === tint.g && e.tint.b === tint.b && e.tint.a === tint.a);
  const tint0: ChannelMap = { fill: 0, interiors: same.map((e) => ({ box: { x: e.x, y: e.y, width: e.width, height: e.height }, level: 255 })), pieces: [] };
  return { ...base, channels: { ...base.channels, tint0 } as MaterialMaps["channels"], tints: 1, tintLayer: true };
}
