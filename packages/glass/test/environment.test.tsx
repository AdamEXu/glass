import { act } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Glass, GlassContainer, GlassGroup, GlassProvider, GlassSurface, isGlassSupported } from "../src";
import { detectChromium } from "../src/internal/media";
import { setTestingHooks } from "../src/internal/testing";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function mount(node: React.ReactNode) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(node));
  return {
    host,
    rerender: (next: React.ReactNode) => act(() => root.render(next)),
    unmount: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

/** A matchMedia whose answers the test sets, and which notifies like the real one. */
function fakeMedia(initial: Record<string, boolean> = {}) {
  const state = { ...initial };
  const lists = new Map<string, Set<() => void>>();
  const original = window.matchMedia;
  window.matchMedia = (query: string) => {
    if (!lists.has(query)) lists.set(query, new Set());
    const listeners = lists.get(query)!;
    return {
      media: query,
      get matches() {
        return !!state[query];
      },
      onchange: null,
      addEventListener: (_: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
    } as unknown as MediaQueryList;
  };
  return {
    set(query: string, matches: boolean) {
      state[query] = matches;
      act(() => lists.get(query)?.forEach((listener) => listener()));
    },
    restore: () => (window.matchMedia = original),
  };
}

const DARK = "(prefers-color-scheme: dark)";
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const REDUCED_TRANSPARENCY = "(prefers-reduced-transparency: reduce)";

afterEach(() => setTestingHooks({ supported: true }));

describe("detectChromium", () => {
  const brands = (...names: string[]) => ({ brands: names.map((brand) => ({ brand, version: "1" })) });
  it("reads the UA brands", () => {
    expect(detectChromium({ userAgentData: brands("Not)A;Brand", "Google Chrome", "Chromium") })).toBe(true);
    expect(detectChromium({ userAgentData: brands("Microsoft Edge", "Not=A?Brand") })).toBe(true);
    expect(detectChromium({ userAgentData: brands("Brave", "Chromium") })).toBe(true);
    expect(detectChromium({ userAgentData: brands("Not A Brand"), userAgent: "Chrome/140" })).toBe(false);
  });

  it("falls back to the UA string without brands", () => {
    const chrome = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";
    const electron = "Mozilla/5.0 (Macintosh) AppleWebKit/537.36 (KHTML, like Gecko) app/1.0 Chrome/138.0.0.0 Electron/37.0.0 Safari/537.36";
    const firefox = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:144.0) Gecko/20100101 Firefox/144.0";
    const safari = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15";
    const iosChrome = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/141.0 Mobile/15E148 Safari/604.1";
    const android = "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36";
    expect(detectChromium({ userAgent: chrome })).toBe(true);
    expect(detectChromium({ userAgent: electron, userAgentData: { brands: [] } })).toBe(true);
    expect(detectChromium({ userAgent: android })).toBe(true);
    expect(detectChromium({ userAgent: firefox })).toBe(false);
    expect(detectChromium({ userAgent: safari })).toBe(false);
    expect(detectChromium({ userAgent: iosChrome })).toBe(false);
    expect(detectChromium(undefined)).toBe(false);
  });

  it("is what isGlassSupported answers, unless a test forces it", () => {
    setTestingHooks({ supported: null });
    expect(isGlassSupported()).toBe(false);
    setTestingHooks({ supported: true });
    expect(isGlassSupported()).toBe(true);
  });
});

describe("scheme", () => {
  let media: ReturnType<typeof fakeMedia>;
  beforeEach(() => (media = fakeMedia()));
  afterEach(() => media.restore());
  const label = (host: HTMLElement) => host.querySelector<HTMLElement>(".glass-effect__content")!.style.color;

  it("follows the system live under scheme=system", () => {
    const { host, unmount } = mount(
      <GlassProvider scheme="system">
        <Glass width={100} height={40} />
      </GlassProvider>,
    );
    expect(label(host)).toContain("--glass-label-light");
    media.set(DARK, true);
    expect(label(host)).toContain("--glass-label-dark");
    media.set(DARK, false);
    expect(label(host)).toContain("--glass-label-light");
    unmount();
  });

  it("ignores the system under an explicit scheme", () => {
    media.set(DARK, true);
    const { host, unmount } = mount(
      <GlassProvider scheme="light">
        <Glass width={100} height={40} />
      </GlassProvider>,
    );
    expect(label(host)).toContain("--glass-label-light");
    unmount();
  });

  it("follows the system outside any provider", () => {
    media.set(DARK, true);
    const { host, unmount } = mount(<Glass width={100} height={40} />);
    expect(label(host)).toContain("--glass-label-dark");
    unmount();
  });
});

describe("auto size", () => {
  type Callback = (entries: { borderBoxSize: { inlineSize: number; blockSize: number }[] }[]) => void;
  let observers: { callback: Callback; target: Element | null }[];
  const original = globalThis.ResizeObserver;
  beforeEach(() => {
    observers = [];
    globalThis.ResizeObserver = class {
      entry: { callback: Callback; target: Element | null };
      constructor(callback: Callback) {
        this.entry = { callback, target: null };
        observers.push(this.entry);
      }
      observe(target: Element) {
        this.entry.target = target;
      }
      unobserve() {}
      disconnect() {
        this.entry.target = null;
      }
    } as unknown as typeof ResizeObserver;
  });
  afterEach(() => (globalThis.ResizeObserver = original));
  const resize = (inlineSize: number, blockSize: number) => act(() => observers.filter((o) => o.target).forEach((o) => o.callback([{ borderBoxSize: [{ inlineSize, blockSize }] }])));

  it("measures the laid-out box and follows it without writing it back", () => {
    const { host, unmount } = mount(<Glass style={{ width: 200, height: 50 }}>hi</Glass>);
    const glass = host.querySelector<HTMLElement>(".glass-effect")!;
    expect(glass.style.borderRadius).toBe("25px");
    expect(glass.style.width).toBe("200px");
    resize(300, 80);
    expect(glass.style.borderRadius).toBe("40px");
    expect(glass.style.width).toBe("200px");
    unmount();
  });

  it("writes only the axes it was given", () => {
    const { host, unmount } = mount(<Glass width={120}>hi</Glass>);
    const glass = host.querySelector<HTMLElement>(".glass-effect")!;
    expect(glass.style.width).toBe("120px");
    expect(glass.style.height).toBe("");
    unmount();
  });

  it("observes nothing with both sizes given", () => {
    const { unmount } = mount(<Glass width={120} height={40} />);
    expect(observers).toHaveLength(0);
    unmount();
  });

  it("forwards the ref to the glass element", () => {
    const ref = { current: null as HTMLDivElement | null };
    const { host, unmount } = mount(<Glass ref={ref} width={10} height={10} />);
    expect(ref.current).toBe(host.querySelector(".glass-effect"));
    unmount();
  });
});

describe("fallback", () => {
  let media: ReturnType<typeof fakeMedia>;
  beforeEach(() => {
    media = fakeMedia();
    setTestingHooks({ supported: false });
  });
  afterEach(() => media.restore());

  it("draws frost with the same box and no SVG filters", () => {
    const { host, unmount } = mount(
      <GlassProvider scheme="light">
        <Glass width={120} height={44} tint="#08f" interactive>
          hi
        </Glass>
      </GlassProvider>,
    );
    const glass = host.querySelector<HTMLElement>(".glass-effect")!;
    expect(glass.dataset.fallback).toBe("frost");
    expect(glass.dataset.ready).toBe("true");
    expect(glass.style.width).toBe("120px");
    expect(glass.style.borderRadius).toBe("22px");
    const frost = glass.querySelector<HTMLElement>(".glass-fallback")!;
    expect(frost.style.backdropFilter).toMatch(/^blur\(/);
    expect(frost.style.backgroundImage).toContain("color-mix");
    expect(document.querySelectorAll("svg, filter")).toHaveLength(0);
    expect(glass.querySelector(".glass-effect__glow")).not.toBeNull();
    unmount();
  });

  it("draws nothing with fallback=none", () => {
    const { host, unmount } = mount(
      <GlassProvider fallback="none">
        <Glass width={120} height={44}>
          hi
        </Glass>
      </GlassProvider>,
    );
    const glass = host.querySelector<HTMLElement>(".glass-effect")!;
    expect(glass.dataset.fallback).toBe("none");
    expect(glass.querySelector(".glass-fallback")).toBeNull();
    expect(glass.textContent).toBe("hi");
    unmount();
  });

  it("draws container members as glass of their own", () => {
    const { host, unmount } = mount(
      <GlassContainer>
        <Glass glassId="a" width={60} height={60} shape="circle" />
        <Glass glassId="b" width={60} height={60} shape="circle" />
      </GlassContainer>,
    );
    expect(host.querySelectorAll(".glass-effect--member")).toHaveLength(0);
    expect(host.querySelectorAll(".glass-container .glass-fallback")).toHaveLength(2);
    unmount();
  });

  it("is opaque under reduced transparency, in Chromium too", () => {
    setTestingHooks({ supported: true });
    media.set(REDUCED_TRANSPARENCY, true);
    const { host, unmount } = mount(<Glass width={120} height={44} />);
    const glass = host.querySelector<HTMLElement>(".glass-effect")!;
    expect(glass.dataset.fallback).toBe("opaque");
    const opaque = glass.querySelector<HTMLElement>(".glass-fallback")!;
    expect(opaque.style.backdropFilter).toBeFalsy();
    expect(opaque.style.backgroundColor).toBe("rgb(246, 246, 246)");
    media.set(REDUCED_TRANSPARENCY, false);
    expect(glass.dataset.fallback).toBeUndefined();
    expect(host.querySelector(".glass-fallback")).toBeNull();
    unmount();
  });

  it("keeps the content's state when the rendering changes", () => {
    setTestingHooks({ supported: true });
    const { host, unmount } = mount(
      <Glass width={120} height={44}>
        <input defaultValue="kept" />
      </Glass>,
    );
    const input = host.querySelector("input")!;
    media.set(REDUCED_TRANSPARENCY, true);
    expect(host.querySelector("input")).toBe(input);
    unmount();
  });
});

describe("reduced motion", () => {
  let media: ReturnType<typeof fakeMedia>;
  beforeEach(() => (media = fakeMedia()));
  afterEach(() => media.restore());
  const press = (element: HTMLElement) => {
    act(() => {
      element.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, buttons: 1, clientX: 10, clientY: 10 }));
    });
  };

  it("presses with a scale normally", () => {
    const { host, unmount } = mount(<Glass width={120} height={44} interactive />);
    const glass = host.querySelector<HTMLElement>(".glass-effect")!;
    press(glass);
    expect(glass.style.transform).toMatch(/scale/);
    unmount();
  });

  it("presses without scale or lean under reduced motion", () => {
    media.set(REDUCED_MOTION, true);
    const { host, unmount } = mount(<Glass width={120} height={44} interactive />);
    const glass = host.querySelector<HTMLElement>(".glass-effect")!;
    press(glass);
    expect(glass.style.transform).toBe("");
    expect(glass.hasAttribute("data-glowing")).toBe(true);
    unmount();
  });
});

describe("hydration", () => {
  const page = (
    <GlassProvider scheme="system">
      <GlassSurface>
        <GlassGroup>
          <Glass width={120} height={44}>
            hi
          </Glass>
          <Glass style={{ width: 80 }}>auto</Glass>
        </GlassGroup>
      </GlassSurface>
    </GlassProvider>
  );

  for (const supported of [true, false]) {
    it(`hydrates without mismatches ${supported ? "in" : "outside"} Chromium`, () => {
      setTestingHooks({ supported });
      const media = fakeMedia({ [DARK]: true });
      const host = document.createElement("div");
      host.innerHTML = renderToString(page);
      document.body.appendChild(host);
      expect(host.querySelector<HTMLElement>(".glass-effect")!.dataset.ready).toBe("false");
      const errors = vi.spyOn(console, "error").mockImplementation(() => {});
      const recoverable: unknown[] = [];
      let root!: ReturnType<typeof hydrateRoot>;
      act(() => {
        root = hydrateRoot(host, page, { onRecoverableError: (error) => recoverable.push(error) });
      });
      expect(recoverable).toEqual([]);
      expect(errors).not.toHaveBeenCalled();
      const glass = host.querySelector<HTMLElement>(".glass-effect")!;
      expect(glass.dataset.fallback).toBe(supported ? undefined : "frost");
      expect(host.querySelector<HTMLElement>(".glass-effect__content")!.style.color).toContain("--glass-label-dark");
      errors.mockRestore();
      act(() => root.unmount());
      host.remove();
      media.restore();
    });
  }
});
