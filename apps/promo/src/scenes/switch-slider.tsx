import { Slider, Switch } from "@adamexu/glass";
import { Scaled, Stage, u } from "../Stage";
import { ease, on, Timeline } from "../timeline";

const SWITCH = ".promo-switch .glass-switch__control";
const SLIDER = ".promo-slider .glass-slider__control";
const SLIDER_THUMB = ".promo-slider .glass-slider__fill";

const timeline = new Timeline();
timeline.tap(on(SWITCH), 12, 10);
timeline.tap(on(SWITCH), 84, 10);
timeline
  .finger()
  .down(122, on(SLIDER_THUMB))
  .hold(122, 134)
  .move(134, 186, on(SLIDER, 0.93, 0.5), ease.inOut)
  .hold(186, 194)
  .up(194);

export const scene = timeline.scene(60, 240, 3);

export function SwitchSlider() {
  return (
    <Stage>
      <div style={{ position: "absolute", left: 0, right: 0, top: u(250), display: "flex", justifyContent: "center" }}>
        <Scaled scale={3} style={{ display: "flex" }}>
          <Switch className="promo-switch" aria-label="Glass" />
        </Scaled>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: u(640), display: "flex", justifyContent: "center" }}>
        <Scaled scale={3} style={{ width: 400 }}>
          <Slider className="promo-slider" aria-label="Level" defaultValue={0.12} />
        </Scaled>
      </div>
    </Stage>
  );
}
