import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Button, ContextMenu, GlassProvider, Menu, MenuCheckboxItem, MenuGroup, MenuItem, MenuPicker, MenuRadioGroup, MenuRadioItem, MenuSection, MenuSeparator, Submenu } from "../src";
import { resetTestingHooks, setTestingHooks } from "../src/internal/testing";
import { fakeMedia } from "./media";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let media: ReturnType<typeof fakeMedia>;
const roots: ReturnType<typeof createRoot>[] = [];

beforeEach(() => {
  media = fakeMedia({ "(prefers-reduced-motion: reduce)": true });
  setTestingHooks({ supported: false, warmup: false });
  // jsdom lays nothing out: the menu measures its rows' height to size its panel.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({ left: 0, top: 0, width: 250, height: 146, right: 250, bottom: 146, x: 0, y: 0, toJSON() {} }) as DOMRect);
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(() => 250);
});

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  media.restore();
  vi.restoreAllMocks();
  resetTestingHooks();
  setTestingHooks({ supported: true });
  document.body.innerHTML = "";
});

function mount(node: ReactNode, fallback: "frost" | "none" = "frost") {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  roots.push(root);
  const wrap = (n: ReactNode) => (
    <GlassProvider scheme="light" fallback={fallback}>
      {n}
    </GlassProvider>
  );
  act(() => root.render(wrap(node)));
  return { host, rerender: (next: ReactNode) => act(() => root.render(wrap(next))) };
}

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 30)));
const key = (name: string, init: KeyboardEventInit = {}) => act(() => void (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...init })));
const openMenu = () => document.querySelector<HTMLElement>('.glass-menu-layer[data-phase="open"] [role=menu]');
const rows = (level = 0) => [...document.querySelectorAll<HTMLElement>(`.glass-menu-layer [data-menu-level="${level}"] [data-menu-row]`)];

describe("Menu", () => {
  it("opens from its trigger, walks its rows with the keyboard, chooses one and gives focus back", async () => {
    const onCopy = vi.fn();
    const onOpenChange = vi.fn();
    const { host } = mount(
      <Menu label="Show" onOpenChange={onOpenChange}>
        <MenuItem onSelect={onCopy}>Copy</MenuItem>
        <MenuItem>Share</MenuItem>
        <MenuItem role="destructive" disabled>
          Delete
        </MenuItem>
      </Menu>,
    );
    const trigger = host.querySelector<HTMLButtonElement>("button")!;
    expect(trigger.getAttribute("aria-haspopup")).toBe("menu");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(openMenu()).toBeNull();
    act(() => trigger.click());
    await settle();
    const panel = openMenu()!;
    expect(panel).not.toBeNull();
    expect(panel.getAttribute("aria-label")).toBe("Show");
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(trigger.getAttribute("aria-controls")).toBe(panel.id);
    expect(document.activeElement).toBe(panel);
    expect(rows().map((r) => r.getAttribute("role"))).toEqual(["menuitem", "menuitem", "menuitem"]);
    expect(rows()[2].getAttribute("aria-disabled")).toBe("true");
    key("ArrowDown");
    expect(document.activeElement?.textContent).toBe("Copy");
    key("ArrowDown");
    key("ArrowDown");
    expect(document.activeElement?.textContent).toBe("Copy");
    key("Enter");
    expect(onCopy).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    await settle();
    expect(openMenu()).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("opens from the keyboard and closes on Escape", async () => {
    const { host } = mount(
      <Menu label="Show">
        <MenuItem>Copy</MenuItem>
      </Menu>,
    );
    const trigger = host.querySelector<HTMLButtonElement>("button")!;
    trigger.focus();
    key("ArrowDown");
    await settle();
    expect(openMenu()).not.toBeNull();
    key("Escape");
    await settle();
    expect(openMenu()).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("follows `open` when controlled and asks before closing", async () => {
    const onOpenChange = vi.fn();
    const menu = (open: boolean) => (
      <Menu label="Show" open={open} onOpenChange={onOpenChange}>
        <MenuItem>Copy</MenuItem>
      </Menu>
    );
    const { host, rerender } = mount(menu(false));
    await settle();
    act(() => host.querySelector<HTMLButtonElement>("button")!.click());
    await settle();
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    expect(openMenu()).toBeNull();
    rerender(menu(true));
    await settle();
    expect(openMenu()).not.toBeNull();
    key("Escape");
    await settle();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    expect(openMenu()).not.toBeNull();
    rerender(menu(false));
    await settle();
    expect(openMenu()).toBeNull();
  });

  it("opens with defaultOpen and takes a custom trigger", async () => {
    const { host } = mount(
      <Menu trigger={<Button variant="plain">Custom</Button>} defaultOpen aria-label="Actions">
        <MenuItem>Copy</MenuItem>
      </Menu>,
    );
    await settle();
    expect(openMenu()?.getAttribute("aria-label")).toBe("Actions");
    const trigger = host.querySelector<HTMLButtonElement>("button")!;
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(trigger.getAttribute("aria-haspopup")).toBe("menu");
  });

  it("gives checkable rows their roles and states, sections, separators and groups", async () => {
    const onChecked = vi.fn();
    const onValue = vi.fn();
    mount(
      <Menu label="Show" defaultOpen>
        <MenuGroup size="small">
          <MenuItem textValue="Copy" icon={<span />}>
            Copy
          </MenuItem>
        </MenuGroup>
        <MenuCheckboxItem checked onCheckedChange={onChecked}>
          Pinned
        </MenuCheckboxItem>
        <MenuSeparator />
        <MenuSection title="Sort">
          <MenuRadioGroup value="name" onValueChange={onValue}>
            <MenuRadioItem value="name">Name</MenuRadioItem>
            <MenuRadioItem value="date">Date</MenuRadioItem>
          </MenuRadioGroup>
        </MenuSection>
      </Menu>,
    );
    await settle();
    const all = rows();
    expect(all.map((r) => [r.getAttribute("role"), r.getAttribute("aria-checked")])).toEqual([
      ["menuitem", null],
      ["menuitemcheckbox", "true"],
      ["menuitemradio", "true"],
      ["menuitemradio", "false"],
    ]);
    expect(all[0].getAttribute("aria-label")).toBe("Copy");
    expect(document.querySelectorAll(".glass-menu-layer [data-menu-level='0'] [role=separator]").length).toBeGreaterThan(0);
    expect(document.querySelector(".glass-menu-layer .glass-menu-header")?.textContent).toBe("Sort");
    key("End");
    key("Enter");
    expect(onValue).toHaveBeenCalledWith("date");
  });

  it("opens a submenu with ArrowRight and goes back with ArrowLeft", async () => {
    const onDeep = vi.fn();
    mount(
      <Menu label="Show" defaultOpen>
        <MenuItem>First</MenuItem>
        <Submenu label="More">
          <MenuItem onSelect={onDeep}>Deep</MenuItem>
        </Submenu>
      </Menu>,
    );
    await settle();
    key("ArrowDown");
    key("ArrowDown");
    expect(document.activeElement?.getAttribute("aria-haspopup")).toBe("menu");
    key("ArrowRight");
    await settle();
    const sub = document.querySelector<HTMLElement>('[data-menu-level="1"]')!;
    expect(sub.getAttribute("role")).toBe("menu");
    expect(sub.getAttribute("aria-label")).toBe("More");
    key("ArrowDown");
    key("ArrowDown");
    expect(document.activeElement?.textContent).toBe("Deep");
    key("ArrowLeft");
    await settle();
    expect(document.querySelector('[data-menu-level="1"]')).toBeNull();
    expect(openMenu()).not.toBeNull();
  });

  it("finds a row by typing its first letters", async () => {
    mount(
      <Menu label="Show" defaultOpen>
        <MenuItem>Copy</MenuItem>
        <MenuItem>Share</MenuItem>
        <MenuItem>Star</MenuItem>
      </Menu>,
    );
    await settle();
    key("s");
    expect(document.activeElement?.textContent).toBe("Share");
    key("t");
    expect(document.activeElement?.textContent).toBe("Star");
  });

  it("draws an opaque panel when there's no glass and no fallback material", async () => {
    mount(
      <Menu label="Show" defaultOpen>
        <MenuItem>Copy</MenuItem>
      </Menu>,
      "none",
    );
    await settle();
    expect(document.querySelectorAll(".glass-menu-layer .glass-menu-solid").length).toBeGreaterThan(0);
  });
});

describe("MenuPicker", () => {
  it("shows the value, checks it in the menu and changes it uncontrolled", async () => {
    const onValueChange = vi.fn();
    const options = [
      { value: "vanilla", label: "Vanilla" },
      { value: "chocolate", label: "Chocolate" },
    ];
    const { host } = mount(
      <form>
        <MenuPicker options={options} defaultValue="vanilla" onValueChange={onValueChange} name="flavor" aria-label="Flavor" />
      </form>,
    );
    const trigger = host.querySelector<HTMLButtonElement>("button")!;
    expect(trigger.textContent).toBe("Vanilla");
    act(() => trigger.click());
    await settle();
    expect(rows().map((r) => [r.getAttribute("role"), r.getAttribute("aria-checked")])).toEqual([
      ["menuitemradio", "true"],
      ["menuitemradio", "false"],
    ]);
    key("ArrowDown");
    key("ArrowDown");
    key("Enter");
    expect(onValueChange).toHaveBeenCalledWith("chocolate");
    await settle();
    expect(trigger.textContent).toBe("Chocolate");
    expect(new FormData(host.querySelector("form")!).get("flavor")).toBe("chocolate");
  });
});

describe("ContextMenu", () => {
  it("opens from the context-menu key and from a secondary click", async () => {
    const { host } = mount(
      <ContextMenu menu={<MenuItem>Copy</MenuItem>} aria-label="Card actions">
        <button type="button">Card</button>
      </ContextMenu>,
    );
    const card = host.querySelector<HTMLButtonElement>("button")!;
    card.focus();
    key("F10", { shiftKey: true });
    await settle();
    expect(openMenu()?.getAttribute("aria-label")).toBe("Card actions");
    key("Escape");
    await settle();
    expect(openMenu()).toBeNull();
    act(() => void card.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, button: 2 })));
    await settle();
    expect(openMenu()).not.toBeNull();
  });
});

describe("no debug hooks", () => {
  it("leaves nothing on window", async () => {
    const before = new Set(Object.keys(window));
    mount(
      <Menu label="Show" defaultOpen>
        <MenuItem>Copy</MenuItem>
      </Menu>,
    );
    await settle();
    key("Escape");
    await settle();
    expect(Object.keys(window).filter((k) => !before.has(k) && k.startsWith("__"))).toEqual([]);
  });
});
