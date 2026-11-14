import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { Form, NavigationPage, NavigationPicker, NavigationStack, Section } from "../src";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const original = { getContext: HTMLCanvasElement.prototype.getContext, fonts: Object.getOwnPropertyDescriptor(document, "fonts") };

beforeAll(() => {
  globalThis.CSS ??= {} as typeof CSS;
  CSS.escape ??= (s: string) => s.replace(/[^\w-]/g, (c) => `\\${c}`);
  HTMLCanvasElement.prototype.getContext = function () {
    const none = () => {};
    return { font: "", measureText: (text: string) => ({ width: text.length * 7 }), fillText: none, scale: none, translate: none, drawImage: none, putImageData: none } as unknown as CanvasRenderingContext2D;
  } as unknown as typeof HTMLCanvasElement.prototype.getContext;
  if (!document.fonts) Object.defineProperty(document, "fonts", { configurable: true, value: { load: () => Promise.resolve([]), check: () => true, ready: Promise.resolve() } });
});

afterAll(() => {
  HTMLCanvasElement.prototype.getContext = original.getContext;
  if (original.fonts) Object.defineProperty(document, "fonts", original.fonts);
  else delete (document as unknown as { fonts?: unknown }).fonts;
});

const OPTIONS = [
  { value: "vanilla", label: "Vanilla" },
  { value: "chocolate", label: "Chocolate" },
  { value: "strawberry", label: "Strawberry", disabled: true },
];

let root: Root | null = null;
let host: HTMLDivElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

function mount(ui: React.ReactElement) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(ui));
  return host;
}

const flush = async () => {
  await act(async () => {
    for (let i = 0; i < 40; i++) await new Promise((r) => setTimeout(r, 25));
  });
};

const rowButtons = (el: HTMLElement) => [...el.querySelectorAll<HTMLButtonElement>(".glass-list-row__hit")];
const textOf = (node: Node): string => {
  if (node instanceof Element && node.getAttribute("aria-label")) return node.getAttribute("aria-label")!;
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  return [...node.childNodes].map(textOf).join("");
};
const nameOf = (button: HTMLElement) => {
  const id = button.getAttribute("aria-labelledby");
  const labelled = id ? document.getElementById(id) : null;
  return labelled ? textOf(labelled) : (button.getAttribute("aria-label") ?? "");
};

function Scene(props: { onValueChange?: (v: string) => void; value?: string; defaultValue?: string; name?: string }) {
  return (
    <form>
      <NavigationStack>
        <NavigationPage title="Settings">
          <Form>
            <Section>
              <NavigationPicker label="Flavor" options={OPTIONS} {...props} />
            </Section>
          </Form>
        </NavigationPage>
      </NavigationStack>
    </form>
  );
}

describe("NavigationPicker", () => {
  it("shows its label and the selected option, named by its content", () => {
    const el = mount(<Scene defaultValue="chocolate" />);
    const [row] = rowButtons(el);
    expect(nameOf(row)).toContain("Flavor");
    expect(nameOf(row)).toContain("Chocolate");
  });

  it("pushes a list with the selection checked, picks another and goes back", async () => {
    const change = vi.fn();
    const el = mount(<Scene onValueChange={change} />);
    act(() => rowButtons(el)[0].click());
    await flush();
    const choices = rowButtons(el).filter((b) => /Vanilla|Chocolate|Strawberry/.test(nameOf(b)) && !nameOf(b).includes("Flavor"));
    expect(choices.map(nameOf)).toEqual(["VanillaSelected", "Chocolate"]);
    expect(el.textContent).toContain("Strawberry");
    act(() => choices[1].click());
    expect(change).toHaveBeenCalledWith("chocolate");
    await flush();
    expect(nameOf(rowButtons(el)[0])).toContain("Chocolate");
  });

  it("stays on its page when the selection is picked again", async () => {
    const change = vi.fn();
    const el = mount(<Scene onValueChange={change} />);
    act(() => rowButtons(el)[0].click());
    await flush();
    const vanilla = rowButtons(el).find((b) => nameOf(b) === "VanillaSelected")!;
    act(() => vanilla.click());
    await flush();
    expect(change).not.toHaveBeenCalled();
    expect(rowButtons(el).some((b) => nameOf(b) === "VanillaSelected")).toBe(true);
  });

  it("is controlled when given a value, and submits it by name", () => {
    const el = mount(<Scene value="vanilla" name="flavor" />);
    const form = el.querySelector("form")!;
    expect(new FormData(form).get("flavor")).toBe("vanilla");
    act(() => root!.render(<Scene value="chocolate" name="flavor" />));
    expect(new FormData(form).get("flavor")).toBe("chocolate");
    expect(nameOf(rowButtons(el)[0])).toContain("Chocolate");
  });
});
