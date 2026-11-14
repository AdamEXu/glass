/** Draws the tab bar lens's maps off the main thread (lens.ts lensMaps). */
import { encodeInWorker, type LensRequest, lensImages } from "./lens";

const scope = self as unknown as { onmessage: ((event: MessageEvent<{ id: number; request: LensRequest }>) => void) | null; postMessage(reply: unknown): void };

scope.onmessage = async (event) => {
  const { id, request } = event.data;
  try {
    const maps = await encodeInWorker(lensImages(request.width, request.height, request.dsf, request.optics));
    scope.postMessage({ id, maps });
  } catch (error) {
    scope.postMessage({ id, error: String(error) });
  }
};
