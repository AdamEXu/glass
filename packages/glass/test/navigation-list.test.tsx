import { act, type ReactNode, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Button, Form, GlassProvider, Label, LabeledContent, List, NavigationLink, NavigationPage, NavigationStack, Section, Slider, Switch, Text, ToolbarItem, useNavigation } from "../src";
import { fakeMedia } from "./media";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

if (!Element.prototype.getAnimations) Element.prototype.getAnimations = () => [];
if (!Element.prototype.animate) Element.prototype.animate = () => ({ cancel() {}, finish() {}, onfinish: null }) as unknown as Animation;
(globalThis as unknown as { CSS?: { escape?: (s: string) => string } }).CSS ??= {};
(globalThis as unknown as { CSS: { escape?: (s: string) => string } }).CSS.escape ??= (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, (c) => `\\${c}`);

let media: ReturnType<typeof fakeMedia>;
let root: Root;

beforeEach(() => {
  media = fakeMedia();
  vi.useFakeTimers();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => ({ font: "", measureText: (text: string) => ({ width: text.length * 9 }) }) as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({ left: 0, top: 0, width: 402, height: 52, right: 402, bottom: 52, x: 0, y: 0, toJSON() {} }) as DOMRect);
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
  act(() => root.render(<GlassProvider scheme="light" idiom="phone">{node}</GlassProvider>));
  return host;
}

const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const click = (el: Element) => act(() => (el as HTMLElement).click());

function pointer(target: EventTarget, type: string, x = 100, y = 20) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: type === "pointerup" ? 0 : 1 });
  Object.defineProperty(event, "pointerId", { value: 1 });
  act(() => void target.dispatchEvent(event));
}

const pages = (host: HTMLElement) => [...host.querySelectorAll<HTMLElement>(".glass-nav-page")];
const topPage = (host: HTMLElement) => pages(host).find((p) => !p.hasAttribute("inert"))!;

function Detail({ value }: { value: number }) {
  const nav = useNavigation();
  return (
    <button type="button" data-testid="pop" onClick={() => nav?.pop()}>
      Detail {value}
    </button>
  );
}

const stack = (props: { path?: number[]; onPathChange?: (p: number[]) => void } = {}) => (
  <NavigationStack<number> {...props} destination={(v) => <NavigationPage title={`Page ${v}`}><Detail value={v} /></NavigationPage>}>
    <NavigationPage title="Root" toolbar={<ToolbarItem label="Add" />}>
      <NavigationLink value={1}>Open</NavigationLink>
    </NavigationPage>
  </NavigationStack>
);

describe("NavigationStack", () => {
  it("pushes a link's value and pops back, uncontrolled", () => {
    const host = mount(stack());
    expect(pages(host)).toHaveLength(1);
    expect(topPage(host).getAttribute("aria-label")).toBe("Root");
    click(host.querySelector(".glass-nav-link")!);
    advance(1000);
    expect(topPage(host).getAttribute("aria-label")).toBe("Page 1");
    expect(pages(host).find((p) => p.getAttribute("aria-label") === "Root")!.hasAttribute("inert")).toBe(true);
    click(host.querySelector("[data-testid=pop]")!);
    advance(1000);
    expect(pages(host)).toHaveLength(1);
    expect(topPage(host).getAttribute("aria-label")).toBe("Root");
  });

  it("follows a controlled path and reports changes", () => {
    const changes: number[][] = [];
    function Controlled() {
      const [path, setPath] = useState<number[]>([1]);
      return stack({ path, onPathChange: (p) => (changes.push(p), setPath(p)) });
    }
    const host = mount(<Controlled />);
    advance(500);
    expect(topPage(host).getAttribute("aria-label")).toBe("Page 1");
    const back = host.querySelector<HTMLButtonElement>(".glass-nav-item[data-item=__back]")!;
    expect(back.getAttribute("aria-label")).toBe("Root");
    click(back);
    advance(1000);
    expect(changes).toEqual([[]]);
    expect(topPage(host).getAttribute("aria-label")).toBe("Root");
  });

  it("gives toolbar roles their labels and runs onClick", () => {
    const onClose = vi.fn();
    const host = mount(
      <NavigationStack>
        <NavigationPage title="Sheet" titleDisplayMode="inline" toolbar={<><ToolbarItem placement="leading" role="close" onClick={onClose} /><ToolbarItem role="confirm" /><ToolbarItem label="Edit" disabled /></>} />
      </NavigationStack>,
    );
    const close = host.querySelector<HTMLButtonElement>("[aria-label=Close]")!;
    expect(close).not.toBeNull();
    expect(host.querySelector("[aria-label=Done]")).not.toBeNull();
    click(close);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(host.querySelector<HTMLButtonElement>("[data-item=Edit]")!.disabled).toBe(true);
  });

  it("names the page by its title and draws the large title as a heading", () => {
    const host = mount(stack());
    expect(host.querySelector(".glass-nav-large-title")!.getAttribute("role")).toBe("heading");
    expect(host.querySelector(".glass-nav-large-title")!.textContent).toBe("Root");
  });
});

describe("List", () => {
  it("draws sections of listitems with headers and footers", () => {
    const host = mount(
      <List aria-label="Settings">
        <Section header="Network" footer="About the network.">
          <Text key="a">Alpha</Text>
          <Label key="b" icon={<span />}>Beta</Label>
          <LabeledContent key="c" label="Gamma" value="On" />
        </Section>
      </List>,
    );
    expect(host.querySelectorAll("[role=list]")).toHaveLength(1);
    expect(host.querySelectorAll("[role=listitem]")).toHaveLength(3);
    expect(host.querySelector(".glass-list-header")!.textContent).toBe("Network");
    expect(host.querySelector(".glass-list-footer")!.textContent).toBe("About the network.");
    expect(host.querySelector(".glass-list")!.getAttribute("aria-label")).toBe("Settings");
  });

  it("makes a Button without a variant the row's press, keyboard included", () => {
    const onClick = vi.fn();
    const host = mount(
      <List>
        <Button key="a" onClick={onClick}>
          Sign Out
        </Button>
      </List>,
    );
    const row = host.querySelector(".glass-list-row")!;
    expect(row.hasAttribute("data-tinted")).toBe(true);
    pointer(row.querySelector(".glass-list-row__content")!, "pointerdown");
    advance(250);
    expect((row.querySelector(".glass-list-row__highlight") as HTMLElement).style.display).toBe("block");
    pointer(window, "pointerup");
    expect(onClick).toHaveBeenCalledTimes(1);
    act(() => void row.querySelector(".glass-list-row__hit")!.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 })));
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it("ends a press that moves along the scroll axis without acting", () => {
    const onClick = vi.fn();
    const host = mount(
      <List>
        <Button key="a" onClick={onClick}>
          Row
        </Button>
      </List>,
    );
    const content = host.querySelector(".glass-list-row__content")!;
    pointer(content, "pointerdown", 100, 20);
    pointer(window, "pointermove", 100, 30);
    pointer(window, "pointerup", 100, 30);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("lets a switch in a row keep its own touches", () => {
    const onClick = vi.fn();
    const host = mount(
      <List>
        <Switch key="a" aria-label="Wi-Fi">
          Wi-Fi
        </Switch>
        <Button key="b" onClick={onClick}>
          Row
        </Button>
      </List>,
    );
    const toggle = host.querySelector("[role=switch]")!;
    expect(document.getElementById(toggle.getAttribute("aria-labelledby") ?? "")?.textContent ?? toggle.getAttribute("aria-label")).toBe("Wi-Fi");
    expect(host.querySelector(".glass-list-row")!.hasAttribute("data-control")).toBe(true);
  });

  it("selects rows while editing with a selection", () => {
    const changes: string[][] = [];
    function Selecting() {
      const [selected, setSelected] = useState<Set<string>>(new Set());
      return (
        <List editing selection={selected} onSelectionChange={(next) => (changes.push([...next]), setSelected(next))}>
          <Text key="a">A</Text>
          <Text key="b">B</Text>
        </List>
      );
    }
    const host = mount(<Selecting />);
    const hits = host.querySelectorAll<HTMLButtonElement>(".glass-list-row__hit");
    expect(hits[0].getAttribute("aria-label")).toBe("Select");
    act(() => void hits[1].dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 })));
    expect(changes).toEqual([["b"]]);
    expect(host.querySelectorAll(".glass-list-select-circle[data-selected]")).toHaveLength(1);
  });

  it("shows minus circles and reorder handles while editing", () => {
    const host = mount(
      <Form editing>
        <Section onDelete={() => {}} onMove={() => {}}>
          <Text key="a">A</Text>
          <Text key="b">B</Text>
        </Section>
      </Form>,
    );
    expect(host.querySelectorAll(".glass-list-minus[aria-label=Delete]")).toHaveLength(2);
    expect(host.querySelectorAll(".glass-list-handle[aria-label=Reorder]")).toHaveLength(2);
    expect(host.querySelector(".glass-list")!.getAttribute("data-variant")).toBe("insetGrouped");
  });

  it("draws a slider's end labels in a row", () => {
    const host = mount(
      <List>
        <Slider key="a" aria-label="Volume" minLabel={<i>lo</i>} maxLabel={<i>hi</i>} />
      </List>,
    );
    expect([...host.querySelectorAll(".glass-slider__label")].map((el) => el.textContent)).toEqual(["lo", "hi"]);
  });
});
