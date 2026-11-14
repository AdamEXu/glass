/** Draws the slider lens's maps off the main thread (lens.ts sliderMaps). */
import { encodeSliderMaps, type SliderMapRequest } from "./lens";

const scope = self as unknown as { onmessage: ((event: MessageEvent<SliderMapRequest>) => void) | null; postMessage(reply: unknown): void };

scope.onmessage = async (event) => {
  try {
    scope.postMessage({ maps: await encodeSliderMaps(event.data.optics) });
  } catch (error) {
    scope.postMessage({ error: String(error) });
  }
};
