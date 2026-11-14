import type { Material } from "../material";
import type { JobInput, JobKind, JobMessage, JobOutput, JobReply } from "./jobs";
import type { MaterialMaps } from "./maps";
import type { MapRequest } from "./rasterize";
import { workerSource } from "./workerSource";

export type { MapRequest };

type Pending = {
  kind: JobKind;
  input: unknown;
  id: number;
  materialId: number;
  material: Material | undefined;
  urgent: boolean;
  resolve: (output: unknown) => void;
  reject: (error: Error) => void;
};

type Slot = { worker: Worker; materials: Set<number>; busy: Pending | null };

const materialIds = new WeakMap<Material, number>();
let nextMaterialId = 1;
let nextJobId = 1;
const queue: Pending[] = [];
let pool: Slot[] | null | undefined;
let workerUrl: string | null = null;

// Loaded only when jobs run on this thread, so an app whose workers start never downloads every lens's tables twice.
const runHere = <K extends JobKind>(kind: K, input: JobInput<K>, material?: Material): Promise<JobOutput<K>> => import("./jobs").then((jobs) => jobs.runHere(kind, input, material));

export function configureWorker(options: { url?: string | null }) {
  if (options.url === undefined || options.url === workerUrl) return;
  workerUrl = options.url;
  if (pool) {
    for (const slot of pool) slot.worker.terminate();
    const orphans = [...pool.flatMap((slot) => (slot.busy ? [slot.busy] : [])), ...queue.splice(0)];
    pool = undefined;
    for (const job of orphans) runHere(job.kind, job.input as never, job.material).then(job.resolve, job.reject);
  } else {
    pool = undefined;
  }
}

const idOf = (material: Material | undefined) => {
  if (!material) return 0;
  let id = materialIds.get(material);
  if (!id) materialIds.set(material, (id = nextMaterialId++));
  return id;
};

/** `cancel` drops a job no worker has taken yet and says whether it did; a dropped job's `result` never settles. */
export function runJob<K extends JobKind>(kind: K, input: JobInput<K>, options: { material?: Material; urgent?: boolean } = {}): { result: Promise<JobOutput<K>>; cancel: () => boolean } {
  const workers = workerPool();
  if (!workers) return { result: runHere(kind, input, options.material), cancel: () => false };
  let pending!: Pending;
  const result = new Promise<JobOutput<K>>((resolve, reject) => {
    pending = { kind, input, id: nextJobId++, materialId: idOf(options.material), material: options.material, urgent: !!options.urgent, resolve: resolve as (output: unknown) => void, reject };
  });
  if (pending.urgent) queue.unshift(pending);
  else queue.push(pending);
  pump(workers);
  return {
    result,
    cancel: () => {
      const at = queue.indexOf(pending);
      if (at >= 0) queue.splice(at, 1);
      return at >= 0;
    },
  };
}

/** Anything but a whole scene is small, and something on screen waits for it. */
export function buildMaps(material: Material, request: MapRequest): { maps: Promise<MaterialMaps>; cancel: () => boolean } {
  const { result, cancel } = runJob("maps", request, { material, urgent: !("scene" in request) });
  return { maps: result, cancel };
}

/** What a run leaves behind in a worker (a member's distance table) is per worker, so every worker runs it ahead. */
export function warmWorkers(material: Material, request: MapRequest) {
  const workers = workerPool();
  if (!workers) return;
  const materialId = idOf(material);
  for (const slot of workers) {
    const known = slot.materials.has(materialId);
    slot.materials.add(materialId);
    slot.worker.postMessage({ id: 0, kind: "warmMaps", input: request, materialId, material: known ? undefined : material } satisfies JobMessage);
  }
}

let blobUrl: string | null = null;

function createWorker(): Worker | null {
  if (workerUrl) return new Worker(workerUrl);
  if (!workerSource) return null;
  blobUrl ??= URL.createObjectURL(new Blob([workerSource], { type: "text/javascript" }));
  return new Worker(blobUrl);
}

function startSlot(): Slot | null {
  let worker: Worker | null;
  try {
    worker = createWorker();
  } catch {
    return null;
  }
  if (!worker) return null;
  const slot: Slot = { worker, materials: new Set(), busy: null };
  worker.onmessage = (event: MessageEvent<JobReply>) => {
    if (!event.data.id) return;
    const done = slot.busy!;
    slot.busy = null;
    if (event.data.error === undefined) done.resolve(event.data.output);
    else done.reject(new Error(event.data.error));
    if (pool) pump(pool);
  };
  worker.onerror = () => {
    const done = slot.busy;
    slot.busy = null;
    pool = null;
    for (const job of [...(done ? [done] : []), ...queue.splice(0)]) runHere(job.kind, job.input as never, job.material).then(job.resolve, job.reject);
  };
  return slot;
}

function workerPool(): Slot[] | null {
  if (pool !== undefined) return pool;
  if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") return (pool = null);
  const size = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 2));
  const first = startSlot();
  if (!first) return (pool = null);
  const slots = [first];
  pool = slots;
  // A worker a Content Security Policy blocks fails before a timer fires: the others start after it, so the console
  // shows one violation instead of one per worker.
  if (size > 1)
    setTimeout(() => {
      if (pool !== slots) return;
      while (slots.length < size) {
        const slot = startSlot();
        if (!slot) break;
        slots.push(slot);
      }
      pump(slots);
    });
  return pool;
}

function pump(workers: Slot[]) {
  for (const slot of workers) {
    if (slot.busy || !queue.length) continue;
    // One worker stays free of whole scenes (a press plans dozens), so a drag's frame never waits for one to finish.
    const free = workers.filter((w) => !w.busy).length;
    if (!queue[0].urgent && free <= 1 && workers.length > 1) return;
    const pending = queue.shift()!;
    slot.busy = pending;
    const known = !pending.materialId || slot.materials.has(pending.materialId);
    if (pending.materialId) slot.materials.add(pending.materialId);
    slot.worker.postMessage({ id: pending.id, kind: pending.kind, input: pending.input, materialId: pending.materialId, material: known ? undefined : pending.material } satisfies JobMessage);
  }
}
