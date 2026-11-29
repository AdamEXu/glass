import type { Material } from "../material";
import { buildMaps, type MapPriority } from "./mapBuilder";
import type { MaterialMaps } from "./maps";
import type { MapRequest } from "./rasterize";

/**
 * Maps, shared by every glass of the same material, shape and margins, and
 * built off the main thread (engine/mapBuilder.ts): a glass that comes back
 * to a size it had, or a second one of a size already on screen, gets them at
 * once. Kept while in use, and the last `MAP_CACHE_SIZE` unused ones after
 * that; maps nobody waits for any more are not built (a glass resizing every
 * frame only builds the sizes it rests at long enough for a worker).
 */
type CachedMaps = { maps: Promise<MaterialMaps>; users: number; cancel: () => boolean; promote: () => void };
const mapCache = new WeakMap<Material, Map<string, CachedMaps>>();
const unused: { material: Material; key: string }[] = [];
const MAP_CACHE_SIZE = 48;

/**
 * Hold the maps for `request` (built if new); `ready` gets them once built.
 * Returns the release.
 */
export function acquireMaps(material: Material, request: MapRequest, ready: (maps: MaterialMaps) => void, need: MapPriority = "visible"): () => void {
  const key = JSON.stringify(request);
  let byKey = mapCache.get(material);
  if (!byKey) mapCache.set(material, (byKey = new Map()));
  let entry = byKey.get(key);
  if (!entry) {
    entry = { ...buildMaps(material, request, need), users: 0 };
    byKey.set(key, entry);
  }
  const at = unused.findIndex((u) => u.material === material && u.key === key);
  if (at >= 0) unused.splice(at, 1);
  if (need === "visible") entry.promote();
  entry.users += 1;
  const held = entry;
  let live = true;
  held.maps.then(
    (maps) => live && ready(maps),
    (error) => {
      if (byKey.get(key) === held) byKey.delete(key);
      console.error("glass maps:", error);
    },
  );
  return () => {
    live = false;
    held.users -= 1;
    if (held.users > 0) return;
    // Not started yet: drop it rather than build maps nobody waits for.
    if (held.cancel()) {
      byKey.delete(key);
      return;
    }
    unused.push({ material, key });
    while (unused.length > MAP_CACHE_SIZE) {
      const old = unused.shift()!;
      const gone = mapCache.get(old.material)?.get(old.key);
      if (gone && gone.users === 0) mapCache.get(old.material)!.delete(old.key);
    }
  };
}

/** Move a queued build of `request` up to visible need (its glass is about to be shown). */
export function promoteMaps(material: Material, request: MapRequest) {
  mapCache.get(material)?.get(JSON.stringify(request))?.promote();
}
