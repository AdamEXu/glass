/**
 * Glass maps built off the main thread: a small pool of workers
 * (engine/maps.worker.ts) rasterizes and PNG-encodes them, so a glass of a
 * new size never stalls a frame. Jobs run first come, first served; one
 * cancelled before a worker takes it (a glass resizing every frame moves on
 * to its next size) is dropped. Without Worker or OffscreenCanvas the maps are
 * built here, as before.
 */
import type { Material } from "../material";
import type { MaterialMaps } from "./maps";
import { type MapRequest, rasterize } from "./rasterize";

export type { MapRequest };
export type MapJob = MapRequest & { id: number; materialId: number; material?: Material };
export type MapReply = { id: number; maps?: MaterialMaps; error?: string; ms?: number };

type Pending = {
  job: MapJob;
  material: Material;
  resolve: (maps: MaterialMaps) => void;
  reject: (error: Error) => void;
};

type Slot = { worker: Worker; materials: Set<number>; busy: Pending | null };

const materialIds = new WeakMap<Material, number>();
let nextMaterialId = 1;
let nextJobId = 1;
const queue: Pending[] = [];
let pool: Slot[] | null | undefined;

/**
 * Build the maps of `material` for a request. `cancel` drops the job if no
 * worker has taken it yet (then `maps` never settles) and says whether it did.
 */
export function buildMaps(material: Material, request: MapRequest): { maps: Promise<MaterialMaps>; cancel: () => boolean } {
  const workers = workerPool();
  if (!workers) return { maps: buildHere(material, request), cancel: () => false };
  let materialId = materialIds.get(material);
  if (!materialId) materialIds.set(material, (materialId = nextMaterialId++));
  let pending!: Pending;
  const maps = new Promise<MaterialMaps>((resolve, reject) => {
    pending = { job: { ...request, id: nextJobId++, materialId }, material, resolve, reject };
  });
  // Frames of a drag go first: everything else can wait, and the finger can't.
  if (isLive(request)) queue.unshift(pending);
  else queue.push(pending);
  pump(workers);
  return {
    maps,
    cancel: () => {
      const at = queue.indexOf(pending);
      if (at >= 0) queue.splice(at, 1);
      return at >= 0;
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
    slot.materials.add(materialId);
    slot.worker.postMessage({ ...request, id: 0, materialId, material: known ? undefined : material });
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
        if (!event.data.id) return; // warmWorkers
        const done = slot.busy!;
        slot.busy = null;
        if (process.env.NODE_ENV !== "production") ((window as unknown as { __glassMapMs?: unknown[] }).__glassMapMs ??= []).push([performance.now(), "patch" in done.job ? "patch" : "member" in done.job ? "member" : "scene", event.data.ms]);
        if (event.data.maps) done.resolve(event.data.maps);
        else done.reject(new Error(event.data.error));
        pump(pool!);
      };
      slot.worker.onerror = () => {
        // A worker that cannot run (it failed to load): build its job and the rest here.
        const done = slot.busy;
        slot.busy = null;
        pool = null;
        for (const job of [...(done ? [done] : []), ...queue.splice(0)]) buildHere(job.material, job.job).then(job.resolve, job.reject);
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

function pump(workers: Slot[]) {
  for (const slot of workers) {
    if (slot.busy || !queue.length) continue;
    // One worker stays free of whole scenes (a press plans dozens): a job of a drag never waits for one to finish.
    const free = workers.filter((w) => !w.busy).length;
    if (!isLive(queue[0].job) && free <= 1 && workers.length > 1) return;
    const pending = queue.shift()!;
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
          canvas.getContext("2d")!.putImageData(piece.image, 0, 0);
          return { ...piece, image: canvas.toDataURL("image/png") };
        }),
      );
      return [channel, { ...map, pieces }] as const;
    }),
  );
  return { ...rest, channels: Object.fromEntries(entries) as MaterialMaps["channels"] };
}

