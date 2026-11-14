import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ColorPicker, DatePicker, GlassProvider, WheelPicker } from "../src";
import { resetTestingHooks, setTestingHooks } from "../src/internal/testing";
import { parseColor, serialize } from "../src/pickers/color";
import { isoValue } from "../src/pickers/date";
import { fakeMedia } from "./media";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let media: ReturnType<typeof fakeMedia>;
const roots: ReturnType<typeof createRoot>[] = [];

beforeEach(() => {
  media = fakeMedia({ "(prefers-reduced-motion: reduce)": true });
  setTestingHooks({ supported: false, warmup: false });
});

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  media.restore();
  resetTestingHooks();
  setTestingHooks({ supported: true });
  document.body.innerHTML = "";
});

function mount(node: ReactNode, provider: { idiom?: "phone" | "pad"; fallback?: "frost" | "none" } = {}) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  roots.push(root);
  const wrap = (n: ReactNode) => (
    <GlassProvider scheme="light" idiom={provider.idiom ?? "phone"} fallback={provider.fallback}>
      {n}
    </GlassProvider>
  );
  act(() => root.render(wrap(node)));
  return { host, rerender: (next: ReactNode) => act(() => root.render(wrap(next))) };
}

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 30)));
const keyOn = (el: Element, key: string) => act(() => void el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));
const keyDoc = (key: string) => act(() => void document.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));
const spin = (host: ParentNode, label: string) => [...host.querySelectorAll<HTMLElement>("[role=spinbutton]")].find((el) => el.getAttribute("aria-label") === label)!;

const FLAVORS = [
  { value: "vanilla", label: "Vanilla" },
  { value: "chocolate", label: "Chocolate" },
  { value: "strawberry", label: "Strawberry" },
];

describe("WheelPicker", () => {
  it("is a spinbutton that arrow keys step, reporting the value once at rest", () => {
    const onValueChange = vi.fn();
    const { host } = mount(
      <form>
        <WheelPicker aria-label="Flavor" options={FLAVORS} defaultValue="vanilla" name="flavor" onValueChange={onValueChange} />
      </form>,
    );
    const group = host.querySelector("[role=group]")!;
    expect(group.getAttribute("aria-label")).toBe("Flavor");
    const button = spin(host, "Flavor");
    expect(button.getAttribute("aria-valuetext")).toBe("Vanilla");
    expect(button.getAttribute("aria-valuemin")).toBe("0");
    expect(button.getAttribute("aria-valuemax")).toBe("2");
    keyOn(button, "ArrowDown");
    expect(onValueChange).toHaveBeenCalledWith("chocolate");
    expect(button.getAttribute("aria-valuetext")).toBe("Chocolate");
    expect(new FormData(host.querySelector("form")!).get("flavor")).toBe("chocolate");
    keyOn(button, "End");
    expect(onValueChange).toHaveBeenLastCalledWith("strawberry");
    keyOn(button, "ArrowDown");
    expect(onValueChange).toHaveBeenCalledTimes(2);
  });

  it("follows a controlled value and does nothing disabled", () => {
    const onValueChange = vi.fn();
    const { host, rerender } = mount(<WheelPicker aria-label="Flavor" options={FLAVORS} value="vanilla" onValueChange={onValueChange} />);
    rerender(<WheelPicker aria-label="Flavor" options={FLAVORS} value="strawberry" onValueChange={onValueChange} />);
    expect(spin(host, "Flavor").getAttribute("aria-valuetext")).toBe("Strawberry");
    expect(onValueChange).not.toHaveBeenCalled();
    rerender(<WheelPicker aria-label="Flavor" options={FLAVORS} value="strawberry" disabled onValueChange={onValueChange} />);
    const button = spin(host, "Flavor");
    expect(button.tabIndex).toBe(-1);
    keyOn(button, "ArrowUp");
    expect(onValueChange).not.toHaveBeenCalled();
  });
});

describe("DatePicker", () => {
  const DATE = new Date(2026, 10, 12, 9, 41);

  it("compact: pills open a date dialog, a day picks, Escape closes and focus returns", async () => {
    const onValueChange = vi.fn();
    const { host } = mount(
      <form>
        <DatePicker label="Starts" defaultValue={DATE} locale="en-US" name="starts" onValueChange={onValueChange} />
      </form>,
    );
    const group = host.querySelector("[role=group]")!;
    expect(document.getElementById(group.getAttribute("aria-labelledby")!)!.textContent).toBe("Starts");
    const [datePill, timePill] = host.querySelectorAll<HTMLButtonElement>(".glass-date-pill");
    expect(datePill.textContent).toBe("Nov 12, 2026");
    expect(timePill.textContent).toBe("9:41 AM");
    expect(datePill.getAttribute("aria-haspopup")).toBe("dialog");
    expect(datePill.getAttribute("aria-expanded")).toBe("false");
    expect(new FormData(host.querySelector("form")!).get("starts")).toBe("2026-11-12T09:41");
    datePill.focus();
    act(() => datePill.click());
    await settle();
    const dialog = document.querySelector<HTMLElement>("[role=dialog]")!;
    expect(dialog.getAttribute("aria-label")).toBe("Choose a date");
    expect(datePill.getAttribute("aria-expanded")).toBe("true");
    expect(datePill.getAttribute("aria-controls")).toBe(dialog.id);
    expect(document.activeElement).toBe(dialog);
    const grid = dialog.querySelector("[role=grid]")!;
    const selected = grid.querySelector<HTMLElement>("[aria-selected=true]")!;
    expect(selected.getAttribute("aria-label")).toBe("Thursday, November 12, 2026");
    expect(selected.tabIndex).toBe(0);
    const day = [...grid.querySelectorAll<HTMLButtonElement>("[role=gridcell]")].find((b) => b.getAttribute("aria-label") === "Friday, November 20, 2026")!;
    act(() => day.click());
    expect(onValueChange).toHaveBeenLastCalledWith(new Date(2026, 10, 20, 9, 41));
    expect(datePill.textContent).toBe("Nov 20, 2026");
    keyDoc("Escape");
    await settle();
    expect(document.querySelector("[role=dialog]")).toBeNull();
    expect(document.activeElement).toBe(datePill);
  });

  it("graphical: a grid of days that arrow keys walk and PageDown turns", async () => {
    const { host } = mount(<DatePicker label="Day" variant="graphical" components="date" defaultValue={DATE} locale="en-US" />);
    const grid = host.querySelector<HTMLElement>("[role=grid]")!;
    expect(grid.querySelectorAll(".glass-cal-page:not([aria-hidden]) [role=row]").length).toBe(5);
    const title = host.querySelector(".glass-cal-title__text")!;
    expect(title.textContent).toBe("November 2026");
    keyOn(grid, "ArrowRight");
    await settle();
    expect(grid.querySelector<HTMLElement>("[tabindex='0']")!.getAttribute("aria-label")).toBe("Friday, November 13, 2026");
    keyOn(grid, "PageDown");
    await settle();
    expect(title.textContent).toBe("December 2026");
    expect(host.querySelector<HTMLButtonElement>("[aria-label='Next month']")!.disabled).toBe(false);
  });

  it("graphical: min and max grey out days and stop the arrows", () => {
    const { host } = mount(<DatePicker label="Range" variant="graphical" components="date" defaultValue={DATE} min={new Date(2026, 10, 3)} max={new Date(2026, 10, 20)} locale="en-US" />);
    const cells = [...host.querySelectorAll<HTMLButtonElement>("[role=row] [role=gridcell]")].filter((b) => !b.closest("[aria-hidden=true]"));
    expect(cells.find((b) => b.textContent === "2")!.disabled).toBe(true);
    expect(cells.find((b) => b.textContent === "3")!.disabled).toBe(false);
    expect(cells.find((b) => b.textContent === "21")!.disabled).toBe(true);
    expect(host.querySelector<HTMLButtonElement>("[aria-label='Previous month']")!.disabled).toBe(true);
    expect(host.querySelector<HTMLButtonElement>("[aria-label='Next month']")!.disabled).toBe(true);
  });

  it("wheel: hour, minute and AM/PM spinbuttons; the hour past its ends is not a clock", () => {
    const onValueChange = vi.fn();
    const { host } = mount(
      <form>
        <DatePicker label="Alarm" variant="wheel" components="hourAndMinute" defaultValue={new Date(2026, 10, 12, 11, 30)} locale="en-US" name="alarm" onValueChange={onValueChange} />
      </form>,
    );
    expect([...host.querySelectorAll("[role=spinbutton]")].map((el) => el.getAttribute("aria-label"))).toEqual(["Hour", "Minute", "AM or PM"]);
    keyOn(spin(host, "Minute"), "ArrowDown");
    expect(onValueChange).toHaveBeenLastCalledWith(new Date(2026, 10, 12, 11, 31));
    keyOn(spin(host, "Hour"), "ArrowDown");
    expect(onValueChange).toHaveBeenLastCalledWith(new Date(2026, 10, 12, 0, 31));
    expect(new FormData(host.querySelector("form")!).get("alarm")).toBe("00:31");
  });

  it("wheel: 12 PM back lands on 11 PM", () => {
    const onValueChange = vi.fn();
    const { host } = mount(<DatePicker label="Alarm" variant="wheel" components="hourAndMinute" defaultValue={new Date(2026, 10, 12, 12, 5)} locale="en-US" onValueChange={onValueChange} />);
    keyOn(spin(host, "Hour"), "ArrowUp");
    expect(onValueChange).toHaveBeenLastCalledWith(new Date(2026, 10, 12, 23, 5));
  });

  it("hides its label on request and keeps it as the group's name", () => {
    const { host } = mount(<DatePicker label="Hidden" labelHidden defaultValue={DATE} locale="en-US" />);
    const label = document.getElementById(host.querySelector("[role=group]")!.getAttribute("aria-labelledby")!)!;
    expect(label.hidden).toBe(true);
    expect(label.textContent).toBe("Hidden");
  });

  it("draws an opaque pop-up under fallback none", async () => {
    const { host } = mount(<DatePicker label="Starts" defaultValue={DATE} locale="en-US" />, { fallback: "none" });
    act(() => host.querySelector<HTMLButtonElement>(".glass-date-pill")!.click());
    await settle();
    expect(document.querySelector("[role=dialog] .glass-pres-plain")).not.toBeNull();
  });

  it("writes local ISO values for each set of components", () => {
    expect(isoValue(DATE, "date")).toBe("2026-11-12");
    expect(isoValue(DATE, "hourAndMinute")).toBe("09:41");
    expect(isoValue(DATE, "dateAndTime")).toBe("2026-11-12T09:41");
  });
});

describe("ColorPicker", () => {
  it("opens a sheet on a phone; the grid is a listbox arrow keys walk", async () => {
    const onValueChange = vi.fn();
    const { host } = mount(
      <form>
        <ColorPicker label="Accent" defaultValue="#FFFFFF" name="accent" onValueChange={onValueChange} />
      </form>,
    );
    const well = host.querySelector<HTMLButtonElement>(".glass-color-well")!;
    expect(well.getAttribute("aria-haspopup")).toBe("dialog");
    expect(document.getElementById(well.getAttribute("aria-labelledby")!)!.textContent).toBe("Accent");
    expect(document.getElementById(well.getAttribute("aria-describedby")!)!.textContent).toBe("#FFFFFF");
    expect(new FormData(host.querySelector("form")!).get("accent")).toBe("#FFFFFF");
    act(() => well.click());
    await settle();
    expect(well.getAttribute("aria-expanded")).toBe("true");
    const grid = document.querySelector<HTMLElement>("[role=listbox][aria-label='Color grid']")!;
    expect(grid.getAttribute("aria-activedescendant")).toBeTruthy();
    keyOn(grid, "ArrowRight");
    expect(onValueChange).toHaveBeenLastCalledWith("#EBEBEB");
    expect(document.querySelectorAll("[role=slider][aria-label=OPACITY]").length).toBe(1);
    expect(document.querySelector("[role=radiogroup][aria-label='Way of choosing a color']")).not.toBeNull();
  });

  it("opens a popover on an iPad, without opacity when not supported", async () => {
    const { host } = mount(<ColorPicker label="Accent" supportsOpacity={false} />, { idiom: "pad" });
    act(() => host.querySelector<HTMLButtonElement>(".glass-color-well")!.click());
    await settle();
    const dialog = document.querySelector<HTMLElement>("[role=dialog]")!;
    expect(dialog.getAttribute("aria-label")).toBe("Color");
    expect(dialog.querySelector("[aria-label=Close]")).toBeNull();
    expect(dialog.querySelector("[role=slider][aria-label=OPACITY]")).toBeNull();
  });

  it("is controlled through value", () => {
    const { host, rerender } = mount(<ColorPicker label="Accent" value="#FF0000" />);
    rerender(<ColorPicker label="Accent" value="#00FF0080" />);
    const well = host.querySelector<HTMLButtonElement>(".glass-color-well")!;
    expect(document.getElementById(well.getAttribute("aria-describedby")!)!.textContent).toBe("#00FF0080");
  });

  it("serializes sRGB as hex and wider colours as display-p3", () => {
    expect(serialize(parseColor("#0088FF"))).toBe("#0088FF");
    expect(serialize(parseColor("#34C75980"))).toBe("#34C75980");
    expect(serialize(parseColor("rgb(255, 0, 0)"))).toBe("#FF0000");
    expect(serialize(parseColor("color(display-p3 1 0 0)"))).toMatch(/^color\(display-p3 1\.0000 0\.0000 0\.0000 \/ 1\)$/);
  });
});

describe("server render", () => {
  it("renders every picker without a window", () => {
    const html = renderToString(
      <GlassProvider scheme="light">
        <DatePicker label="Starts" defaultValue={new Date(2026, 10, 12, 9, 41)} locale="en-US" />
        <DatePicker label="Wheel" variant="wheel" defaultValue={new Date(2026, 10, 12, 9, 41)} locale="en-US" />
        <DatePicker label="Calendar" variant="graphical" components="date" defaultValue={new Date(2026, 10, 12)} locale="en-US" />
        <ColorPicker label="Accent" defaultValue="#0088FF" />
        <WheelPicker aria-label="Flavor" options={FLAVORS} />
      </GlassProvider>,
    );
    expect(html).toContain("Nov 12, 2026");
    expect(html).toContain("November 2026");
  });
});
