import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Tab, TabSection, TabView, type TabViewProps } from "../src";
import { JOBS } from "../src/engine/jobs";
import { lensImages, LENS_MARGIN } from "../src/tabview/lens";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let viewport = { width: 402, height: 874 };
const original = { ResizeObserver: globalThis.ResizeObserver, getContext: HTMLCanvasElement.prototype.getContext, toDataURL: HTMLCanvasElement.prototype.toDataURL };

beforeAll(() => {
  globalThis.ResizeObserver = class {
    constructor(private readonly callback: ResizeObserverCallback) {}
    observe() {
      this.callback([{ contentRect: viewport } as ResizeObserverEntry], this as unknown as ResizeObserver);
    }
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  HTMLCanvasElement.prototype.getContext = function () {
    const none = () => {};
    return { font: "", measureText: (text: string) => ({ width: text.length * 7 }), fillText: none, scale: none, translate: none, drawImage: none, putImageData: none } as unknown as CanvasRenderingContext2D;
  } as unknown as typeof HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,";
});

afterAll(() => {
  globalThis.ResizeObserver = original.ResizeObserver;
  HTMLCanvasElement.prototype.getContext = original.getContext;
  HTMLCanvasElement.prototype.toDataURL = original.toDataURL;
});

async function mount(node: React.ReactNode, size = { width: 402, height: 874 }) {
  viewport = size;
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(node));
  await act(async () => {});
  return {
    host,
    rerender: (next: React.ReactNode) => act(async () => root.render(next)),
    unmount: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

const LABELS = ["Home", "Library", "Radio", "Favorites", "Inbox", "Music", "Photos"];

function tabs(count: number) {
  return LABELS.slice(0, count).map((label, i) => (
    <Tab key={label} value={label.toLowerCase()} label={label} icon={<svg viewBox="0 0 24 24"><circle cx={12} cy={12} r={8} /></svg>} badge={i === 1 ? 3 : undefined}>
      <p>{label} page</p>
    </Tab>
  ));
}

const tabElements = (host: HTMLElement) => [...host.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
const selected = (host: HTMLElement) => tabElements(host).find((tab) => tab.getAttribute("aria-selected") === "true")?.getAttribute("aria-label");
const press = (host: HTMLElement, key: string) => act(async () => void host.querySelector('[role="tablist"]')!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })));

describe("TabView", () => {
  it("renders a tablist of tabs with the first selected and its panel labelled by it", async () => {
    const view = await mount(<TabView idiom="phone" aria-label="Sections">{tabs(4)}</TabView>);
    const list = view.host.querySelector('[role="tablist"]')!;
    expect(list.getAttribute("aria-label")).toBe("Sections");
    expect(tabElements(view.host).map((tab) => tab.getAttribute("aria-label"))).toEqual(["Home", "Library", "Radio", "Favorites"]);
    expect(selected(view.host)).toBe("Home");
    const home = tabElements(view.host)[0];
    expect(home.tabIndex).toBe(0);
    expect(tabElements(view.host)[1].tabIndex).toBe(-1);
    const panel = view.host.querySelector(`#${home.getAttribute("aria-controls")}`)!;
    expect(panel.getAttribute("role")).toBe("tabpanel");
    expect(panel.getAttribute("aria-labelledby")).toBe(home.id);
    expect(panel.textContent).toBe("Home page");
    view.unmount();
  });

  it("moves the selection with arrow keys, Home and End (uncontrolled)", async () => {
    const changed = vi.fn();
    const view = await mount(
      <TabView idiom="phone" defaultValue="library" onValueChange={changed}>
        {tabs(4)}
      </TabView>,
    );
    expect(selected(view.host)).toBe("Library");
    tabElements(view.host)[1].focus();
    await press(view.host, "ArrowRight");
    expect(changed).toHaveBeenLastCalledWith("radio");
    expect(selected(view.host)).toBe("Radio");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Radio");
    await press(view.host, "End");
    expect(selected(view.host)).toBe("Favorites");
    await press(view.host, "ArrowRight");
    expect(selected(view.host)).toBe("Home");
    await press(view.host, "ArrowLeft");
    expect(selected(view.host)).toBe("Favorites");
    await press(view.host, "Home");
    expect(selected(view.host)).toBe("Home");
    view.unmount();
  });

  it("follows `value` when controlled", async () => {
    const changed = vi.fn();
    const view = await mount(
      <TabView idiom="phone" value="radio" onValueChange={changed}>
        {tabs(4)}
      </TabView>,
    );
    expect(selected(view.host)).toBe("Radio");
    tabElements(view.host)[2].focus();
    await press(view.host, "ArrowRight");
    expect(changed).toHaveBeenLastCalledWith("favorites");
    expect(selected(view.host)).toBe("Radio");
    await view.rerender(
      <TabView idiom="phone" value="favorites" onValueChange={changed}>
        {tabs(4)}
      </TabView>,
    );
    expect(selected(view.host)).toBe("Favorites");
    view.unmount();
  });

  it("puts tabs past the fourth under More on a phone, and lists them there", async () => {
    const view = await mount(<TabView idiom="phone">{tabs(7)}</TabView>);
    expect(tabElements(view.host).map((tab) => tab.getAttribute("aria-label"))).toEqual(["Home", "Library", "Radio", "Favorites", "More"]);
    await act(async () => tabElements(view.host)[4].click());
    expect(selected(view.host)).toBe("More");
    expect([...view.host.querySelectorAll(".tab-more__row")].map((row) => row.getAttribute("aria-label"))).toEqual(["Inbox", "Music", "Photos"]);
    view.unmount();
  });

  it("shows a badge", async () => {
    const view = await mount(<TabView idiom="phone">{tabs(4)}</TabView>);
    expect(view.host.querySelector(".tab-bar__badge")?.textContent).toBe("3");
    view.unmount();
  });

  it("lays a pad window out with a top bar, or a sidebar when adaptable", async () => {
    const pad = (variant: TabViewProps<string>["variant"]) => (
      <TabView idiom="pad" variant={variant} safeAreaInsets={{ top: 32, bottom: 20 }}>
        {tabs(1)}
        <TabSection label="Collections" placement="sidebarOnly">{tabs(3).slice(1)}</TabSection>
      </TabView>
    );
    const top = await mount(pad("automatic"), { width: 1376, height: 1032 });
    expect(tabElements(top.host).map((tab) => tab.getAttribute("aria-label"))).toEqual(["Home", "Library", "Radio"]);
    expect(top.host.querySelector(".pad-sidebar__hits")).toBeNull();
    top.unmount();
    const side = await mount(pad("sidebarAdaptable"), { width: 1376, height: 1032 });
    const list = side.host.querySelector('.pad-sidebar__hits [role="tablist"]')!;
    expect(list.getAttribute("aria-orientation")).toBe("vertical");
    expect(selected(side.host)).toBe("Home");
    side.unmount();
  });

  it("keeps a compact pad window on a bottom bar", async () => {
    const view = await mount(<TabView idiom="pad">{tabs(4)}</TabView>, { width: 600, height: 900 });
    expect(view.host.querySelector(".tab-bar__hits")).not.toBeNull();
    view.unmount();
  });
});

describe("tab bar lens job", () => {
  it("is a job of the shared pool", () => {
    expect(typeof JOBS.tabLens).toBe("function");
  });

  it("draws every map over the lens's box and margin", () => {
    const { images, width, height, scale, copyScale } = lensImages(40, 24, 1);
    expect(images).toHaveLength(11);
    expect(width).toBe(40 + 2 * LENS_MARGIN);
    expect(height).toBe(24 + 2 * LENS_MARGIN);
    expect(scale).toBeGreaterThan(0);
    expect(copyScale).toBeGreaterThan(0);
  });
});
