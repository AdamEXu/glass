/** Draws the switch lens's maps off the main thread (lens.ts switchMaps). */
import { encodeSwitchMaps, type SwitchMapRequest } from "./lens";

const scope = self as unknown as { onmessage: ((event: MessageEvent<SwitchMapRequest>) => void) | null; postMessage(reply: unknown): void };

scope.onmessage = async (event) => {
  try {
    scope.postMessage({ maps: await encodeSwitchMaps(event.data.optics) });
  } catch (error) {
    scope.postMessage({ error: String(error) });
  }
};
