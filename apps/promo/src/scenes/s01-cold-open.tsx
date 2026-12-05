import { Stage } from "../Stage";
import { Timeline } from "../timeline";

const timeline = new Timeline();

export const scene = timeline.scene(0, 60, 2);

export function ColdOpen() {
  return <Stage>{null}</Stage>;
}
