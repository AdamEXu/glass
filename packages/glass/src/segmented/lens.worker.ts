/** Draws the segmented control's lens's maps off the main thread (lens.ts segmentedMaps). */
import { encodeSegmentedMaps, type SegmentedMapRequest } from "./lens";

const scope = self as unknown as { onmessage: ((event: MessageEvent<SegmentedMapRequest>) => void) | null; postMessage(reply: unknown): void };

scope.onmessage = async (event) => {
  try {
    scope.postMessage({ id: event.data.id, maps: await encodeSegmentedMaps(event.data) });
  } catch (error) {
    scope.postMessage({ id: event.data.id, error: String(error) });
  }
};
