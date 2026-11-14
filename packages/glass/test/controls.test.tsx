import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Button, GlassProvider, SegmentedControl, Slider, Switch } from "../src";
import { resetTestingHooks, setTestingHooks } from "../src/internal/testing";
import { SEGMENTED_LIVE, SegmentedPhysics, segmentEdges } from "../src/segmented/physics";
import { SLIDER_LIVE, SliderPhysics, thumbAt } from "../src/slider/physics";
import { SWITCH_PHYSICS, SwitchPhysics } from "../src/switch/physics";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let clock = 0;
let frames = new Map<number, FrameRequestCallback>();
let nextFrame = 1;

beforeEach(() => {
  clock = 1000;
  frames = new Map();
  setTestingHooks({ now: () => clock, warmup: false });
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    frames.set(nextFrame, cb);
    return nextFrame++;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  resetTestingHooks();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

function run(ms: number) {
  const end = clock + ms;
  while (clock < end) {
    clock = Math.min(end, clock + 8);
    const due = [...frames.values()];
    frames.clear();
    act(() => due.forEach((cb) => cb(clock)));
  }
}

function mount(node: ReactNode) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(<GlassProvider scheme="light">{node}</GlassProvider>));
  return { host, rerender: (next: ReactNode) => act(() => root.render(<GlassProvider scheme="light">{next}</GlassProvider>)), unmount: () => act(() => root.unmount()) };
}

function pointer(target: Element, type: string, x: number, y = 0) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: type === "pointerup" ? 0 : 1 });
  Object.defineProperty(event, "pointerId", { value: 1 });
  Object.defineProperty(event, "timeStamp", { value: clock });
  act(() => void target.dispatchEvent(event));
}

function key(target: Element, name: string) {
  act(() => void target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })));
}

function boxes(width: number, height: number) {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({ left: 0, top: 0, width, height, right: width, bottom: height, x: 0, y: 0, toJSON() {} }) as DOMRect);
}

describe("SwitchPhysics", () => {
  it("toggles on a tap only when the finger lifts", () => {
    const sim = new SwitchPhysics(false, 0, SWITCH_PHYSICS);
    sim.input(0, 10, "began");
    sim.advance(100);
    expect(sim.takeChoice()).toBeNull();
    sim.input(100, 10, "ended");
    sim.advance(400);
    expect(sim.takeChoice()).toBe(true);
  });

  it("goes back to off when a drag returns before it lifts", () => {
    const sim = new SwitchPhysics(false, 0, SWITCH_PHYSICS);
    sim.input(0, 10, "began");
    for (let t = 8; t <= 160; t += 8) sim.input(t, 10 + t / 4, "moved");
    for (let t = 168; t <= 320; t += 8) sim.input(t, 50 - (t - 160) / 4, "moved");
    sim.input(330, 10, "ended");
    sim.advance(800);
    expect(sim.takeChoice()).toBe(false);
  });
});

describe("SliderPhysics", () => {
  const shape = { width: 300, low: 0, high: 1, step: 0 };

  it("changes nothing on a press without travel", () => {
    const sim = new SliderPhysics(0.5, 0, shape, SLIDER_LIVE);
    const x = thumbAt(0.5, 300);
    sim.input(0, x, 15, "began");
    sim.input(300, x, 15, "ended");
    expect(sim.advance(900).value).toBe(0.5);
    expect(sim.takeEditing()).toEqual([]);
  });

  it("follows x at one track width per range, less the gate", () => {
    const sim = new SliderPhysics(0.5, 0, shape, SLIDER_LIVE);
    const x = thumbAt(0.5, 300);
    sim.input(0, x, 15, "began");
    for (let t = 16; t <= 480; t += 16) sim.input(t, x + t / 8, 15, "moved");
    const frame = sim.advance(500);
    expect(frame.value).toBeGreaterThan(0.6);
    expect(frame.value).toBeLessThan(0.7);
    expect(sim.takeEditing()).toEqual([true]);
  });
});

describe("SegmentedPhysics", () => {
  it("selects where a drag from the selection lets go, after the lift", () => {
    const edges = segmentEdges(300, 3);
    const sim = new SegmentedPhysics({ edges, height: 32, left: 0, top: 0, inset: 2 }, 0, 0, SEGMENTED_LIVE);
    sim.input(0, 50, 16, "began");
    for (let t = 16; t <= 320; t += 16) sim.input(t, 50 + (t / 320) * 200, 16, "moved");
    sim.advance(330);
    expect(sim.takeSelection()).toBeNull();
    sim.input(340, 250, 16, "ended");
    sim.advance(360);
    expect(sim.takeSelection()).toBe(2);
  });

  it("ignores a lift-off too far from another segment", () => {
    const edges = segmentEdges(300, 3);
    const sim = new SegmentedPhysics({ edges, height: 32, left: 0, top: 0, inset: 2 }, 0, 0, SEGMENTED_LIVE);
    sim.input(0, 150, 16, "began");
    sim.input(50, 150, 200, "moved");
    sim.input(100, 150, 200, "ended");
    sim.advance(200);
    expect(sim.takeSelection()).toBeNull();
  });
});

describe("Switch", () => {
  it("toggles from the keyboard, uncontrolled, and submits its name", () => {
    const onCheckedChange = vi.fn();
    const { host } = mount(<Switch name="wifi" aria-label="Wi-Fi" onCheckedChange={onCheckedChange} />);
    const button = host.querySelector<HTMLButtonElement>("[role=switch]")!;
    expect(button.getAttribute("aria-checked")).toBe("false");
    expect(host.querySelector("input[name=wifi]")).toBeNull();
    act(() => button.click());
    expect(onCheckedChange).toHaveBeenCalledWith(true);
    expect(button.getAttribute("aria-checked")).toBe("true");
    expect(host.querySelector<HTMLInputElement>("input[name=wifi]")!.value).toBe("on");
  });

  it("stays as its controlled value says", () => {
    const onCheckedChange = vi.fn();
    const { host, rerender } = mount(<Switch checked={false} onCheckedChange={onCheckedChange} />);
    const button = host.querySelector<HTMLButtonElement>("[role=switch]")!;
    act(() => button.click());
    expect(onCheckedChange).toHaveBeenCalledWith(true);
    expect(button.getAttribute("aria-checked")).toBe("false");
    rerender(<Switch checked onCheckedChange={onCheckedChange} />);
    expect(button.getAttribute("aria-checked")).toBe("true");
  });

  it("changes when a tapping finger lifts, not before", () => {
    const onCheckedChange = vi.fn();
    const { host } = mount(<Switch onCheckedChange={onCheckedChange} />);
    const button = host.querySelector<HTMLButtonElement>("[role=switch]")!;
    pointer(button, "pointerdown", 10);
    run(100);
    expect(onCheckedChange).not.toHaveBeenCalled();
    pointer(button, "pointerup", 10);
    run(600);
    expect(onCheckedChange).toHaveBeenCalledTimes(1);
    expect(onCheckedChange).toHaveBeenCalledWith(true);
    expect(button.getAttribute("aria-checked")).toBe("true");
  });

  it("does nothing disabled", () => {
    const onCheckedChange = vi.fn();
    const { host } = mount(<Switch disabled name="x" onCheckedChange={onCheckedChange} />);
    const button = host.querySelector<HTMLButtonElement>("[role=switch]")!;
    act(() => button.click());
    pointer(button, "pointerdown", 10);
    pointer(button, "pointerup", 10);
    run(600);
    expect(onCheckedChange).not.toHaveBeenCalled();
    expect(button.disabled).toBe(true);
  });
});

describe("Slider", () => {
  it("steps from the keyboard and commits each key", () => {
    const onValueChange = vi.fn();
    const onValueCommit = vi.fn();
    const { host } = mount(<Slider defaultValue={5} min={0} max={10} step={1} name="v" onValueChange={onValueChange} onValueCommit={onValueCommit} />);
    const slider = host.querySelector<HTMLElement>("[role=slider]")!;
    expect(slider.getAttribute("aria-valuenow")).toBe("5");
    key(slider, "ArrowRight");
    expect(onValueChange).toHaveBeenLastCalledWith(6);
    expect(onValueCommit).toHaveBeenLastCalledWith(6);
    key(slider, "Home");
    expect(onValueChange).toHaveBeenLastCalledWith(0);
    key(slider, "End");
    expect(onValueChange).toHaveBeenLastCalledWith(10);
    key(slider, "ArrowUp");
    expect(onValueChange).toHaveBeenCalledTimes(3);
  });

  it("walks the ticks from the keyboard", () => {
    const onValueChange = vi.fn();
    const { host } = mount(<Slider defaultValue={0.5} ticks={[0, 0.25, 0.5, 0.75, 1]} onValueChange={onValueChange} />);
    const slider = host.querySelector<HTMLElement>("[role=slider]")!;
    key(slider, "ArrowLeft");
    expect(onValueChange).toHaveBeenLastCalledWith(0.25);
    key(slider, "ArrowLeft");
    expect(onValueChange).toHaveBeenLastCalledWith(0);
  });

  it("shows a controlled value and only asks to change it", () => {
    const onValueChange = vi.fn();
    const { host, rerender } = mount(<Slider value={0.2} onValueChange={onValueChange} />);
    const slider = host.querySelector<HTMLElement>("[role=slider]")!;
    key(slider, "End");
    expect(onValueChange).toHaveBeenLastCalledWith(1);
    expect(slider.getAttribute("aria-valuenow")).toBe("0.2");
    rerender(<Slider value={0.7} onValueChange={onValueChange} />);
    expect(slider.getAttribute("aria-valuenow")).toBe("0.7");
  });

  it("drags from the thumb, reports every change and commits once at rest", () => {
    const onValueChange = vi.fn();
    const onValueCommit = vi.fn();
    boxes(300, 31);
    const { host } = mount(<Slider defaultValue={0.5} onValueChange={onValueChange} onValueCommit={onValueCommit} />);
    const slider = host.querySelector<HTMLElement>("[role=slider]")!;
    const x = thumbAt(0.5, 300);
    pointer(slider, "pointerdown", x, 15);
    for (let i = 1; i <= 30; i++) {
      run(16);
      pointer(slider, "pointermove", x + i * 2, 15);
    }
    run(200);
    pointer(slider, "pointerup", x + 60, 15);
    run(1500);
    expect(onValueChange.mock.calls.length).toBeGreaterThan(5);
    expect(onValueCommit).toHaveBeenCalledTimes(1);
    const committed = onValueCommit.mock.calls[0][0];
    expect(committed).toBeGreaterThan(0.6);
    expect(Number(slider.getAttribute("aria-valuenow"))).toBeCloseTo(committed, 5);
  });

  it("ignores a press on the track away from the thumb", () => {
    const onValueChange = vi.fn();
    boxes(300, 31);
    const { host } = mount(<Slider defaultValue={0.5} onValueChange={onValueChange} />);
    const slider = host.querySelector<HTMLElement>("[role=slider]")!;
    pointer(slider, "pointerdown", 20, 15);
    pointer(slider, "pointermove", 80, 15);
    pointer(slider, "pointerup", 80, 15);
    run(600);
    expect(onValueChange).not.toHaveBeenCalled();
  });
});

describe("SegmentedControl", () => {
  const items = [
    { value: "a", label: "A" },
    { value: "b", label: "B" },
    { value: "c", label: "C", disabled: true },
    { value: "d", label: "D" },
  ];

  it("moves with the arrow keys, wrapping and skipping disabled segments", () => {
    const onValueChange = vi.fn();
    const { host } = mount(<SegmentedControl items={items} name="pick" onValueChange={onValueChange} aria-label="Pick" />);
    const radios = [...host.querySelectorAll<HTMLElement>("[role=radio]")];
    expect(host.querySelector("[role=radiogroup]")!.getAttribute("aria-label")).toBe("Pick");
    radios[0].focus();
    key(radios[0], "ArrowRight");
    expect(onValueChange).toHaveBeenLastCalledWith("b");
    key(radios[1], "ArrowRight");
    expect(onValueChange).toHaveBeenLastCalledWith("d");
    expect(document.activeElement).toBe(radios[3]);
    expect(radios[3].getAttribute("aria-checked")).toBe("true");
    expect(host.querySelector<HTMLInputElement>("input[name=pick]")!.value).toBe("d");
    key(radios[3], "ArrowRight");
    expect(onValueChange).toHaveBeenLastCalledWith("a");
    key(radios[0], "End");
    expect(onValueChange).toHaveBeenLastCalledWith("d");
    key(radios[3], "Home");
    expect(onValueChange).toHaveBeenLastCalledWith("a");
  });

  it("keeps a controlled value", () => {
    const onValueChange = vi.fn();
    const { host, rerender } = mount(<SegmentedControl items={items} value="b" onValueChange={onValueChange} />);
    const radios = [...host.querySelectorAll<HTMLElement>("[role=radio]")];
    key(radios[1], "ArrowLeft");
    expect(onValueChange).toHaveBeenLastCalledWith("a");
    expect(radios[1].getAttribute("aria-checked")).toBe("true");
    rerender(<SegmentedControl items={items} value="a" onValueChange={onValueChange} />);
    expect(radios[0].getAttribute("aria-checked")).toBe("true");
  });

  it("selects another segment when a tap lifts", () => {
    const onValueChange = vi.fn();
    boxes(200, 31);
    const { host } = mount(<SegmentedControl items={items.slice(0, 2)} onValueChange={onValueChange} />);
    const group = host.querySelector<HTMLElement>("[role=radiogroup]")!;
    pointer(group, "pointerdown", 150, 16);
    run(60);
    expect(onValueChange).not.toHaveBeenCalled();
    pointer(group, "pointerup", 150, 16);
    run(100);
    expect(onValueChange).toHaveBeenCalledWith("b");
  });
});

describe("Button", () => {
  it("is a native button that clicks from the keyboard and shows a flat press", () => {
    const onClick = vi.fn();
    const { host } = mount(
      <Button variant="bordered" onClick={onClick} type="submit" aria-describedby="hint">
        Save
      </Button>,
    );
    const button = host.querySelector<HTMLButtonElement>("button")!;
    expect(button.type).toBe("submit");
    expect(button.getAttribute("aria-describedby")).toBe("hint");
    key(button, " ");
    expect(button.hasAttribute("data-pressed")).toBe(true);
    act(() => void button.dispatchEvent(new KeyboardEvent("keyup", { key: " ", bubbles: true })));
    expect(button.hasAttribute("data-pressed")).toBe(false);
    act(() => button.click());
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("labels an icon-only button and draws glass for the glass variants", () => {
    const { host } = mount(<Button variant="glass" icon={<svg />} aria-label="Add" />);
    expect(host.querySelector(".glass-effect")).not.toBeNull();
    expect(host.querySelector("button")!.getAttribute("aria-label")).toBe("Add");
    expect(host.querySelector(".glass-button__title")).toBeNull();
  });

  it("does not click disabled", () => {
    const onClick = vi.fn();
    const { host } = mount(
      <Button disabled onClick={onClick}>
        Off
      </Button>,
    );
    act(() => host.querySelector<HTMLButtonElement>("button")!.click());
    expect(onClick).not.toHaveBeenCalled();
  });
});
