/**
 * Glass maps built off the main thread: a small pool of workers
 * (engine/maps.worker.ts) rasterizes and PNG-encodes them, so a glass of a
 * new size never stalls a frame. Jobs run in need order (byNeed); one
 * cancelled before a worker takes it (a glass resizing every frame moves on
 * to its next size) is dropped. Without Worker or OffscreenCanvas the maps
 * are built here, as before.
 */
import { isStockMaterial, type Material } from "../material";
import type { GrayImage, MaterialMaps } from "./maps";
import { type MapRequest, rasterize } from "./rasterize";

export type { MapRequest };
export type MapJob = MapRequest & { id: number; materialId: number; material?: Material; stock?: boolean };
export type MapReply = { id: number; maps?: MaterialMaps; error?: string; ms?: number };

type Pending = {
  job: MapJob;
  material: Material;
  resolve: (maps: MaterialMaps) => void;
  reject: (error: Error) => void;
  priority: number;
  sequence: number;
  enqueuedAt: number;
  warmFor?: Slot;
};

type Slot = { worker: Worker; materials: Set<number>; busy: Pending | null };

const materialIds = new WeakMap<Material, number>();
let nextMaterialId = 1;
let nextJobId = 1;
const queue: Pending[] = [];
let nextSequence = 1;
let pool: Slot[] | null | undefined;

export type MapPriority = "visible" | "pressed" | "speculative";
const priorities = { live: 0, visible: 1, pressed: 2, speculative: 3 };
const SPECULATIVE_AGE_MS = 1000;

function enqueue(pending: Pending) {
  queue.push(pending);
  pump();
}

function orderedQueue() {
  const now = performance.now();
  for (const pending of queue) {
    if (pending.priority === priorities.speculative && now - pending.enqueuedAt >= SPECULATIVE_AGE_MS) {
      pending.priority = priorities.pressed;
      pending.sequence = nextSequence++;
      pending.enqueuedAt = now;
    }
  }
  queue.sort(byNeed);
}

// Inside a class: warm-ups, then everything but whole scenes newest first, then scenes oldest first. Newest
// first is the order glass came in before classes existed: at load the tab bar mounts after the page's glass
// and is built first; oldest first put it behind every button on the page.
function byNeed(a: Pending, b: Pending) {
  if (a.priority !== b.priority) return a.priority - b.priority;
  if (!a.warmFor !== !b.warmFor) return a.warmFor ? -1 : 1;
  const aScene = !isLive(a.job);
  if (aScene !== !isLive(b.job)) return aScene ? 1 : -1;
  return aScene || a.warmFor ? a.sequence - b.sequence : b.sequence - a.sequence;
}

/**
 * Build the maps of `material` for a request. `cancel` drops the job if no
 * worker has taken it yet (then `maps` never settles) and says whether it did.
 */
export function buildMaps(material: Material, request: MapRequest, need: MapPriority = "visible"): { maps: Promise<MaterialMaps>; cancel: () => boolean; promote: () => void } {
  const workers = workerPool();
  if (!workers) return { maps: buildHere(material, request), cancel: () => false, promote: () => {} };
  let materialId = materialIds.get(material);
  if (!materialId) materialIds.set(material, (materialId = nextMaterialId++));
  let pending!: Pending;
  const maps = new Promise<MaterialMaps>((resolve, reject) => {
    pending = {
      job: { ...request, id: nextJobId++, materialId, stock: isStockMaterial(material) },
      material,
      resolve,
      reject,
      priority: "patch" in request || "member" in request ? priorities.live : priorities[need],
      sequence: nextSequence++,
      enqueuedAt: performance.now(),
    };
  });
  enqueue(pending);
  return {
    maps,
    cancel: () => {
      const at = queue.indexOf(pending);
      if (at >= 0) queue.splice(at, 1);
      return at >= 0;
    },
    promote: () => {
      if (pending.priority > priorities.visible) {
        pending.priority = priorities.visible;
        pending.sequence = nextSequence++;
      }
    },
  };
}

/** Has every worker run `request` before it's needed (what it leaves behind, a member's distance table, is per worker). */
export function warmWorkers(material: Material, request: MapRequest) {
  const workers = workerPool();
  if (!workers) return;
  let materialId = materialIds.get(material);
  if (!materialId) materialIds.set(material, (materialId = nextMaterialId++));
  for (const slot of workers) {
    const known = slot.materials.has(materialId);
    enqueue({
      job: { ...request, id: 0, materialId, stock: isStockMaterial(material), material: known ? undefined : material },
      material,
      resolve: () => {},
      reject: () => {},
      priority: priorities.live,
      sequence: nextSequence++,
      enqueuedAt: performance.now(),
      warmFor: slot,
    });
  }
}

function workerPool(): Slot[] | null {
  if (pool !== undefined) return pool;
  if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") return (pool = null);
  const size = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 2));
  try {
    pool = Array.from({ length: size }, () => {
      const slot: Slot = { worker: new Worker(new URL("./maps.worker.ts", import.meta.url), { type: "module" }), materials: new Set(), busy: null };
      slot.worker.onmessage = (event: MessageEvent<MapReply>) => {
        if (!pool?.includes(slot)) return;
        const done = slot.busy!;
        slot.busy = null;
        if (event.data.id) {
          if (process.env.NODE_ENV !== "production") ((window as unknown as { __glassMapMs?: unknown[] }).__glassMapMs ??= []).push([performance.now(), "patch" in done.job ? "patch" : "member" in done.job ? "member" : "scene", event.data.ms]);
          if (event.data.maps) done.resolve(event.data.maps);
          else done.reject(new Error(event.data.error));
        }
        pump();
      };
      slot.worker.onerror = () => {
        if (!pool?.includes(slot)) return;
        pool.splice(pool.indexOf(slot), 1);
        slot.worker.onmessage = null;
        slot.worker.onerror = null;
        slot.worker.terminate();
        const done = slot.busy;
        slot.busy = null;
        for (let i = queue.length - 1; i >= 0; i -= 1) if (queue[i].warmFor === slot) queue.splice(i, 1);
        if (done && !done.warmFor) queue.unshift(done);
        if (pool.length) {
          pump();
          return;
        }
        pool = null;
        for (const job of queue.splice(0)) buildHere(job.material, job.job).then(job.resolve, job.reject);
      };
      return slot;
    });
  } catch {
    pool = null;
  }
  return pool;
}

/** Anything but a whole scene: small, and something waits on screen for it (a drag's frame, glass fading in). */
const isLive = (request: MapRequest) => !("scene" in request);

function pump() {
  if (!pool) return;
  const workers = pool;
  orderedQueue();
  for (const slot of workers) {
    if (slot.busy || !queue.length) continue;
    // One worker stays free of whole scenes (a press plans dozens): a job of a drag never waits for one to finish.
    const free = workers.filter((w) => !w.busy).length;
    const at = queue.findIndex((pending) => (!pending.warmFor || pending.warmFor === slot) && (free > 1 || workers.length === 1 || isLive(pending.job)));
    if (at < 0) continue;
    const [pending] = queue.splice(at, 1);
    slot.busy = pending;
    const { job } = pending;
    // Each worker gets a material once, then only its id.
    const material = slot.materials.has(job.materialId) ? undefined : pending.material;
    slot.materials.add(job.materialId);
    slot.worker.postMessage({ ...job, material });
  }
}

/** The fallback: rasterize on this thread (a canvas per piece). Pieces are PNG data URLs either way. */
async function buildHere(material: Material, request: MapRequest): Promise<MaterialMaps> {
  const { channels, ...rest } = rasterize(material, request);
  const entries = await Promise.all(
    Object.keys(channels).map(async (channel) => {
      const map = channels[channel];
      const pieces = await Promise.all(
        map.pieces.map(async (piece) => {
          const canvas = document.createElement("canvas");
          canvas.width = piece.image.width;
          canvas.height = piece.image.height;
          canvas.getContext("2d")!.putImageData(rgbaImage(piece.image), 0, 0);
          return { ...piece, image: canvas.toDataURL("image/png") };
        }),
      );
      return [channel, { ...map, pieces }] as const;
    }),
  );
  return { ...rest, channels: Object.fromEntries(entries) as MaterialMaps["channels"] };
}


function rgbaImage(image: GrayImage): ImageData {
  const rgba = new ImageData(image.width, image.height);
  for (let i = 0; i < image.data.length; i += 1) {
    const level = image.data[i];
    const at = i * 4;
    rgba.data[at] = level;
    rgba.data[at + 1] = level;
    rgba.data[at + 2] = level;
    rgba.data[at + 3] = 255;
  }
  return rgba;
}
