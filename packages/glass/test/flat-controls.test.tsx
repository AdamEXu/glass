import { act, type ReactNode, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Gauge, GlassProvider, Link, ProgressView, Stepper } from "../src";
import { repeatInterval } from "../src/controls/metrics";
import { ListRowContext } from "../src/list/row-context";
import { fakeMedia } from "./media";

const ROW = { claim: () => {}, separatorAnchor: () => {} };

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let media: ReturnType<typeof fakeMedia>;
let root: Root;

beforeEach(() => {
  media = fakeMedia();
  vi.useFakeTimers();
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({ left: 0, top: 0, width: 94, height: 32, right: 94, bottom: 32, x: 0, y: 0, toJSON() {} }) as DOMRect);
});

afterEach(() => {
  act(() => root.unmount());
  media.restore();
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

function mount(node: ReactNode) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(<GlassProvider scheme="light">{node}</GlassProvider>));
  return host;
}

const PLUS = 70;
const MINUS = 20;

function pointer(target: EventTarget, type: string, x: number, y = 16) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: type === "pointerup" ? 0 : 1 });
  Object.defineProperty(event, "pointerId", { value: 1 });
  act(() => void target.dispatchEvent(event));
}

const key = (target: Element, k: string) => act(() => void target.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true })));
const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe("Stepper", () => {
  it("is a labelled spinbutton with its range", () => {
    const host = mount(<Stepper label="Quantity" defaultValue={3} min={0} max={10} />);
    const spin = host.querySelector("[role=spinbutton]")!;
    expect(spin.getAttribute("aria-valuenow")).toBe("3");
    expect(spin.getAttribute("aria-valuemin")).toBe("0");
    expect(spin.getAttribute("aria-valuemax")).toBe("10");
    expect(document.getElementById(spin.getAttribute("aria-labelledby")!)!.textContent).toBe("Quantity");
    expect(spin.getAttribute("tabindex")).toBe("0");
  });

  it("leaves an unbounded range out of aria", () => {
    const host = mount(<Stepper aria-label="Count" />);
    const spin = host.querySelector("[role=spinbutton]")!;
    expect(spin.hasAttribute("aria-valuemin")).toBe(false);
    expect(spin.hasAttribute("aria-valuemax")).toBe(false);
    expect(spin.getAttribute("aria-label")).toBe("Count");
  });

  it("steps with the arrow keys and jumps to the ends with Home and End", () => {
    const onValueChange = vi.fn();
    const host = mount(<Stepper defaultValue={3} min={0} max={10} onValueChange={onValueChange} />);
    const spin = host.querySelector("[role=spinbutton]")!;
    key(spin, "ArrowUp");
    key(spin, "ArrowRight");
    expect(onValueChange.mock.calls.map((c) => c[0])).toEqual([4, 5]);
    key(spin, "ArrowDown");
    key(spin, "ArrowLeft");
    expect(spin.getAttribute("aria-valuenow")).toBe("3");
    key(spin, "End");
    expect(spin.getAttribute("aria-valuenow")).toBe("10");
    key(spin, "Home");
    expect(spin.getAttribute("aria-valuenow")).toBe("0");
  });

  it("lands on an end, dims that side and stops there", () => {
    const onValueChange = vi.fn();
    const host = mount(<Stepper defaultValue={8} max={10} step={5} onValueChange={onValueChange} />);
    const spin = host.querySelector("[role=spinbutton]")!;
    key(spin, "ArrowUp");
    key(spin, "ArrowUp");
    expect(onValueChange.mock.calls.map((c) => c[0])).toEqual([10]);
    expect(host.querySelector("[data-side=plus]")!.hasAttribute("data-end")).toBe(true);
    expect(host.querySelector("[data-side=minus]")!.hasAttribute("data-end")).toBe(false);
  });

  it("controlled: reports changes and shows only the value it is given", () => {
    const onValueChange = vi.fn();
    const host = mount(<Stepper value={3} onValueChange={onValueChange} />);
    const spin = host.querySelector("[role=spinbutton]")!;
    key(spin, "ArrowUp");
    expect(onValueChange).toHaveBeenCalledWith(4);
    expect(spin.getAttribute("aria-valuenow")).toBe("3");
  });

  it("controlled through state follows each step", () => {
    function Host() {
      const [v, setV] = useState(1);
      return <Stepper value={v} onValueChange={setV} label={`Value ${v}`} />;
    }
    const host = mount(<Host />);
    key(host.querySelector("[role=spinbutton]")!, "ArrowUp");
    expect(host.querySelector(".glass-stepper__label")!.textContent).toBe("Value 2");
  });

  it("acts once on release, on the side under the finger", () => {
    const onValueChange = vi.fn();
    const host = mount(<Stepper defaultValue={3} onValueChange={onValueChange} />);
    const control = host.querySelector(".glass-stepper__control")!;
    pointer(control, "pointerdown", PLUS);
    expect(host.querySelector("[data-side=plus]")!.hasAttribute("data-pressed")).toBe(true);
    expect(onValueChange).not.toHaveBeenCalled();
    advance(100);
    pointer(window, "pointerup", PLUS);
    expect(onValueChange).toHaveBeenCalledWith(4);
    expect(host.querySelector("[data-pressed]")).toBeNull();
    pointer(control, "pointerdown", MINUS);
    pointer(window, "pointerup", MINUS);
    expect(onValueChange).toHaveBeenLastCalledWith(3);
  });

  it("does nothing when released off the control", () => {
    const onValueChange = vi.fn();
    const host = mount(<Stepper onValueChange={onValueChange} />);
    pointer(host.querySelector(".glass-stepper__control")!, "pointerdown", PLUS);
    pointer(window, "pointermove", PLUS, 80);
    expect(host.querySelector("[data-pressed]")).toBeNull();
    pointer(window, "pointerup", PLUS, 80);
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("repeats while held: 506 ms, five at 501, fourteen at 102, then 52", () => {
    const times: number[] = [];
    const start = Date.now();
    const host = mount(<Stepper onValueChange={() => times.push(Date.now() - start)} />);
    pointer(host.querySelector(".glass-stepper__control")!, "pointerdown", PLUS);
    advance(5000);
    const gaps = times.slice(1).map((v, i) => v - times[i]);
    expect(times[0]).toBe(506);
    expect(gaps.slice(0, 5)).toEqual([501, 501, 501, 501, 501]);
    expect(gaps.slice(5, 19)).toEqual(Array(14).fill(102));
    expect(new Set(gaps.slice(19))).toEqual(new Set([52]));
    const count = times.length;
    pointer(window, "pointerup", PLUS);
    expect(times.length).toBe(count);
    expect(repeatInterval(1)).toBe(501);
  });

  it("in a list row: the press shows at 190 ms and the first repeat comes at 666", () => {
    const onValueChange = vi.fn();
    const host = mount(
      <ListRowContext.Provider value={ROW}>
        <Stepper onValueChange={onValueChange} />
      </ListRowContext.Provider>,
    );
    pointer(host.querySelector(".glass-stepper__control")!, "pointerdown", PLUS);
    expect(host.querySelector("[data-pressed]")).toBeNull();
    advance(190);
    expect(host.querySelector("[data-side=plus]")!.hasAttribute("data-pressed")).toBe(true);
    advance(475);
    expect(onValueChange).not.toHaveBeenCalled();
    advance(1);
    expect(onValueChange).toHaveBeenCalledTimes(1);
    pointer(window, "pointerup", PLUS);
  });

  it("in a list row a vertical drag before the press shows lets the list scroll", () => {
    const onValueChange = vi.fn();
    const host = mount(
      <ListRowContext.Provider value={ROW}>
        <Stepper onValueChange={onValueChange} />
      </ListRowContext.Provider>,
    );
    pointer(host.querySelector(".glass-stepper__control")!, "pointerdown", PLUS, 16);
    pointer(window, "pointermove", PLUS, 23);
    advance(1000);
    pointer(window, "pointerup", PLUS, 16);
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("disabled: no press, no keys, out of the tab order, looks the same", () => {
    const onValueChange = vi.fn();
    const host = mount(<Stepper disabled onValueChange={onValueChange} />);
    const spin = host.querySelector("[role=spinbutton]")!;
    expect(spin.getAttribute("tabindex")).toBe("-1");
    expect(spin.getAttribute("aria-disabled")).toBe("true");
    key(spin, "ArrowUp");
    pointer(spin, "pointerdown", PLUS);
    advance(2000);
    pointer(window, "pointerup", PLUS);
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("the manual form is two labelled buttons, never dimmed", () => {
    const onIncrement = vi.fn();
    const onDecrement = vi.fn();
    const host = mount(<Stepper label="Manual" onIncrement={onIncrement} onDecrement={onDecrement} incrementLabel="More" />);
    expect(host.querySelector("[role=spinbutton]")).toBeNull();
    const group = host.querySelector("[role=group]")!;
    expect(document.getElementById(group.getAttribute("aria-labelledby")!)!.textContent).toBe("Manual");
    const buttons = [...host.querySelectorAll("button")];
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual(["Decrement", "More"]);
    act(() => buttons[1].click());
    expect(onIncrement).toHaveBeenCalledTimes(1);
    key(buttons[0], "ArrowDown");
    expect(onDecrement).toHaveBeenCalledTimes(1);
    expect(host.querySelector("[data-end]")).toBeNull();
  });

  it("a hidden label is still its name", () => {
    const host = mount(<Stepper label="Quiet" labelHidden />);
    const spin = host.querySelector("[role=spinbutton]")!;
    const label = document.getElementById(spin.getAttribute("aria-labelledby")!)!;
    expect(label.textContent).toBe("Quiet");
    expect(label.className).toBe("glass-visually-hidden");
  });

  it("submits its value under a name", () => {
    const host = mount(<Stepper name="qty" defaultValue={2} />);
    key(host.querySelector("[role=spinbutton]")!, "ArrowUp");
    expect(host.querySelector<HTMLInputElement>("input[name=qty]")!.value).toBe("3");
  });
});

describe("ProgressView", () => {
  it("without a value: a busy spinner named Loading", () => {
    const host = mount(<ProgressView size="large" />);
    const bar = host.querySelector("[role=progressbar]")!;
    expect(bar.getAttribute("aria-busy")).toBe("true");
    expect(bar.hasAttribute("aria-valuenow")).toBe(false);
    expect(bar.getAttribute("aria-label")).toBe("Loading");
    expect(host.querySelector<HTMLElement>(".glass-spinner")!.style.width).toBe("37px");
    expect(host.querySelector(".glass-spinner__sprite")!.getAttribute("data-size")).toBe("37");
  });

  it("with a value: a bar with its range, labelled", () => {
    const host = mount(<ProgressView value={0.4} label="Downloading" currentValueLabel="40%" />);
    const bar = host.querySelector("[role=progressbar]")!;
    expect(bar.getAttribute("aria-valuenow")).toBe("0.4");
    expect(bar.getAttribute("aria-valuemin")).toBe("0");
    expect(bar.getAttribute("aria-valuemax")).toBe("1");
    expect(bar.hasAttribute("aria-busy")).toBe(false);
    expect(document.getElementById(bar.getAttribute("aria-labelledby")!)!.textContent).toBe("Downloading");
    const fill = host.querySelector<HTMLElement>(".glass-progress__fill")!;
    expect(fill.style.width).toBe("max(8px, 40%)");
    expect(fill.style.opacity).toBe("1");
  });

  it("hides the fill at zero and clamps past max", () => {
    const host = mount(
      <>
        <ProgressView value={0} />
        <ProgressView value={30} max={20} />
      </>,
    );
    const fills = host.querySelectorAll<HTMLElement>(".glass-progress__fill");
    expect(fills[0].style.opacity).toBe("0");
    expect(fills[1].style.width).toBe("max(8px, 100%)");
  });

  it("linear without a value is an empty, still, busy track; circular with a value spins", () => {
    const host = mount(
      <>
        <ProgressView variant="linear" value={null} />
        <ProgressView variant="circular" value={0.5} />
      </>,
    );
    const [linear, circular] = host.querySelectorAll("[role=progressbar]");
    expect(linear.getAttribute("aria-busy")).toBe("true");
    expect(linear.querySelector(".glass-spinner")).toBeNull();
    expect(circular.querySelector(".glass-spinner")).not.toBeNull();
    expect(circular.getAttribute("aria-valuenow")).toBe("0.5");
  });
});

describe("Gauge", () => {
  const VARIANTS = ["automatic", "linearCapacity", "accessoryLinear", "accessoryLinearCapacity", "accessoryCircular", "accessoryCircularCapacity"] as const;

  it.each(VARIANTS)("%s is a meter with its range and a name", (variant) => {
    const host = mount(<Gauge variant={variant} value={140} min={0} max={200} label="Speed" currentValueLabel="140" />);
    const meter = host.querySelector("[role=meter]")!;
    expect(meter.getAttribute("aria-valuenow")).toBe("140");
    expect(meter.getAttribute("aria-valuemin")).toBe("0");
    expect(meter.getAttribute("aria-valuemax")).toBe("200");
    expect(document.getElementById(meter.getAttribute("aria-labelledby")!)!.textContent).toBe("Speed");
  });

  it("clamps the value", () => {
    const host = mount(<Gauge value={2} />);
    expect(host.querySelector("[role=meter]")!.getAttribute("aria-valuenow")).toBe("1");
    expect(host.querySelector<HTMLElement>(".glass-gauge__slider")!.style.transform).toBe("translateX(0%)");
  });

  it("animates a value change on the spring, and steps under reduced motion", () => {
    const animate = vi.fn(() => ({ cancel() {} }));
    (HTMLElement.prototype as unknown as { animate: unknown }).animate = animate;
    const host = mount(<Gauge value={0.2} animated />);
    act(() => root.render(<GlassProvider scheme="light"><Gauge value={0.8} animated /></GlassProvider>));
    expect(animate).toHaveBeenCalledTimes(2);
    const keyframes = (animate.mock.calls[0] as unknown as [Keyframe[]])[0];
    expect(keyframes[0].transform).toBe("translateX(-80%)");
    expect(keyframes.at(-1)!.transform).toBe("translateX(-19.999999999999996%)");
    media.set("(prefers-reduced-motion: reduce)", true);
    act(() => root.render(<GlassProvider scheme="light"><Gauge value={0.5} animated /></GlassProvider>));
    expect(animate).toHaveBeenCalledTimes(2);
    expect(host.querySelector<HTMLElement>(".glass-gauge__slider")!.style.transform).toBe("translateX(-50%)");
    delete (HTMLElement.prototype as unknown as { animate?: unknown }).animate;
  });
});

describe("Link", () => {
  it("is a real anchor; onOpen returning true keeps the browser from following", () => {
    const onOpen = vi.fn(() => true);
    const host = mount(
      <Link href="https://example.com/a" onOpen={onOpen} target="_blank">
        Docs
      </Link>,
    );
    const a = host.querySelector("a")!;
    expect(a.getAttribute("href")).toBe("https://example.com/a");
    expect(a.getAttribute("target")).toBe("_blank");
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    act(() => void a.dispatchEvent(click));
    expect(onOpen).toHaveBeenCalledWith("https://example.com/a");
    expect(click.defaultPrevented).toBe(true);
  });

  it("onOpen returning nothing lets the browser follow", () => {
    const host = mount(
      <Link href="#next" onOpen={() => {}}>
        Next
      </Link>,
    );
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    act(() => void host.querySelector("a")!.dispatchEvent(click));
    expect(click.defaultPrevented).toBe(false);
  });

  it("disabled: no href, still a link to assistive tech, no open", () => {
    const onOpen = vi.fn();
    const host = mount(
      <Link href="https://example.com" disabled onOpen={onOpen}>
        Off
      </Link>,
    );
    const a = host.querySelector("a")!;
    expect(a.hasAttribute("href")).toBe(false);
    expect(a.getAttribute("role")).toBe("link");
    expect(a.getAttribute("aria-disabled")).toBe("true");
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    act(() => void a.dispatchEvent(click));
    expect(onOpen).not.toHaveBeenCalled();
    expect(click.defaultPrevented).toBe(true);
    expect(a.style.color).toBe("rgba(0, 0, 0, 0.25)");
  });

  it("dims while pressed", () => {
    const host = mount(<Link href="#">Press</Link>);
    const a = host.querySelector("a")!;
    pointer(a, "pointerdown", 5);
    expect(a.hasAttribute("data-pressed")).toBe(true);
    pointer(a, "pointerup", 5);
    expect(a.hasAttribute("data-pressed")).toBe(false);
  });
});
