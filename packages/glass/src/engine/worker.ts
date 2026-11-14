import type { Material } from "../material";
import { JOBS, type JobMessage, type JobReply } from "./jobs";

const materials = new Map<number, Material>();
const scope = self as unknown as { onmessage: ((event: MessageEvent<JobMessage>) => void) | null; postMessage(reply: JobReply): void };

scope.onmessage = async (event) => {
  const { id, kind, input, materialId, material } = event.data;
  if (material) materials.set(materialId, material);
  try {
    const output = await (JOBS[kind] as (input: unknown, material: Material | undefined) => unknown)(input, materials.get(materialId));
    scope.postMessage({ id, output });
  } catch (error) {
    scope.postMessage({ id, error: (error as Error).stack ?? String(error) });
  }
};
