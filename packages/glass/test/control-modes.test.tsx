import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GlassProvider, SegmentedControl, Slider, Switch } from "../src";
import { resetTestingHooks, setTestingHooks } from "../src/internal/testing";
import { thumbAt } from "../src/slider/physics";
import { fakeMedia } from "./media";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const REDUCED_TRANSPARENCY = "(prefers-reduced-transparency: reduce)";

let frames = 0;
let media: ReturnType<typeof fakeMedia>;

beforeEach(() => {
  frames = 0;
  media = fakeMedia();
  setTestingHooks({ now: () => 1000, warmup: false, supported: true });
  vi.stubGlobal("requestAnimationFrame", () => ++frames);
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({ left: 0, top: 0, width: 300, height: 31, right: 300, bottom: 31, x: 0, y: 0, toJSON() {} }) as DOMRect);
});

afterEach(() => {
  media.restore();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetTestingHooks();
  setTestingHooks({ supported: true });
  document.body.innerHTML = "";
});

function mount(node: ReactNode) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(<GlassProvider scheme="light">{node}</GlassProvider>));
  return host;
}

function pointer(target: Element, type: string, x: number, y = 15) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: type === "pointerup" ? 0 : 1 });
  Object.defineProperty(event, "pointerId", { value: 1 });
  act(() => void target.dispatchEvent(event));
}

describe("controls under reduced motion", () => {
  beforeEach(() => media.set(REDUCED_MOTION, true));

  it("switch flips on the lift with no animation", () => {
    const onCheckedChange = vi.fn();
    const host = mount(<Switch onCheckedChange={onCheckedChange} />);
    const control = host.querySelector<HTMLElement>("[role=switch]")!;
    pointer(control, "pointerdown", 10);
    expect(onCheckedChange).not.toHaveBeenCalled();
    pointer(control, "pointerup", 10);
    expect(onCheckedChange).toHaveBeenCalledWith(true);
    expect(control.getAttribute("aria-checked")).toBe("true");
    expect(frames).toBe(0);
    pointer(control, "pointerdown", 40);
    pointer(control, "pointerup", 60);
    expect(onCheckedChange).toHaveBeenCalledTimes(1);
  });

  it("slider thumb follows the finger and commits on the lift", () => {
    const onValueChange = vi.fn();
    const onValueCommit = vi.fn();
    const host = mount(<Slider defaultValue={0.5} step={0.1} onValueChange={onValueChange} onValueCommit={onValueCommit} />);
    const slider = host.querySelector<HTMLElement>("[role=slider]")!;
    const x = thumbAt(0.5, 300);
    pointer(slider, "pointerdown", x);
    pointer(slider, "pointermove", thumbAt(0.8, 300));
    expect(onValueChange).toHaveBeenLastCalledWith(expect.closeTo(0.8, 6));
    expect(slider.getAttribute("aria-valuenow")).toBe("0.8");
    expect(onValueCommit).not.toHaveBeenCalled();
    pointer(slider, "pointerup", thumbAt(0.8, 300));
    expect(onValueCommit).toHaveBeenCalledTimes(1);
    expect(frames).toBe(0);
  });

  it("segmented control selects on the lift with no slide", () => {
    const onValueChange = vi.fn();
    const host = mount(
      <SegmentedControl
        items={[
          { value: "a", label: "A" },
          { value: "b", label: "B" },
        ]}
        onValueChange={onValueChange}
      />,
    );
    const group = host.querySelector<HTMLElement>("[role=radiogroup]")!;
    pointer(group, "pointerdown", 250);
    pointer(group, "pointerup", 250);
    expect(onValueChange).toHaveBeenCalledWith("b");
    expect(frames).toBe(0);
  });
});

describe("controls outside the glass render mode", () => {
  it("build no lens maps and draw a frosted stand-in outside Chromium", () => {
    setTestingHooks({ supported: false });
    const host = mount(
      <>
        <Switch />
        <Slider />
        <SegmentedControl items={[{ value: "a", label: "A" }, { value: "b", label: "B" }]} />
      </>,
    );
    for (const lens of host.querySelectorAll<HTMLElement>("[class*=__lens], .glass-segmented__layer")) expect(lens.getAttribute("style")).not.toMatch(/(background-image|backdrop-filter): url/);
    for (const name of ["switch", "slider", "segmented"]) expect(host.querySelector<HTMLElement>(`.glass-${name}__standin`)!.getAttribute("style")).toMatch(/background-color: rgba\(255, 255, 255, 0.125\)/);
  });

  it("draw solid thumbs under reduced transparency", () => {
    media.set(REDUCED_TRANSPARENCY, true);
    const host = mount(<Switch defaultChecked />);
    expect(host.querySelector(".glass-switch__standin")).toBeNull();
    expect(host.querySelector<HTMLElement>(".glass-switch__fill")!.style.opacity).toBe("1");
  });
});
