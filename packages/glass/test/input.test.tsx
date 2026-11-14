import { act, createRef, type ReactNode, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GlassProvider, SecureField, TextEditor, TextField } from "../src";
import { resetTestingHooks, setTestingHooks } from "../src/internal/testing";
import { TextHostProvider } from "../src/internal/text-host";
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
  vi.restoreAllMocks();
  vi.useRealTimers();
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

const setter = (el: HTMLInputElement | HTMLTextAreaElement) => Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!;

function type(el: HTMLInputElement | HTMLTextAreaElement, next: string, init: InputEventInit = { inputType: "insertText" }) {
  act(() => {
    setter(el).call(el, next);
    el.setSelectionRange(next.length, next.length);
    el.dispatchEvent(new InputEvent("input", { bubbles: true, ...init }));
  });
}

const enter = (el: Element, init: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...init });
  act(() => void el.dispatchEvent(event));
  return event;
};

describe("TextField", () => {
  it("is a real text input, uncontrolled from defaultValue, reporting every change", () => {
    const onValueChange = vi.fn();
    const { host } = mount(<TextField placeholder="Name" defaultValue="Ada" onValueChange={onValueChange} />);
    const input = host.querySelector("input")!;
    expect(input.type).toBe("text");
    expect(input.placeholder).toBe("Name");
    expect(input.value).toBe("Ada");
    type(input, "Ada L");
    expect(input.value).toBe("Ada L");
    expect(onValueChange).toHaveBeenLastCalledWith("Ada L");
  });

  it("follows a controlled value", () => {
    function Controlled() {
      const [value, setValue] = useState("one");
      return <TextField value={value} onValueChange={(v) => setValue(v.toUpperCase())} />;
    }
    const { host } = mount(<Controlled />);
    const input = host.querySelector("input")!;
    type(input, "one!");
    expect(input.value).toBe("ONE!");
  });

  it("submits its name and value with a form and passes native attributes through", () => {
    const ref = createRef<HTMLInputElement | HTMLTextAreaElement>();
    const { host } = mount(
      <form>
        <TextField ref={ref} name="email" defaultValue="a@b.c" required autoComplete="email" inputMode="email" aria-invalid="true" maxLength={40} />
        <SecureField name="password" defaultValue="hunter2" autoComplete="current-password" />
        <TextEditor name="notes" defaultValue={"one\ntwo"} />
      </form>,
    );
    const data = new FormData(host.querySelector("form")!);
    expect(data.get("email")).toBe("a@b.c");
    expect(data.get("password")).toBe("hunter2");
    expect(data.get("notes")).toBe("one\ntwo");
    const input = ref.current as HTMLInputElement;
    expect(input).toBe(host.querySelector('input[name="email"]'));
    expect(input.required).toBe(true);
    expect(input.getAttribute("autocomplete")).toBe("email");
    expect(input.getAttribute("inputmode")).toBe("email");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(input.maxLength).toBe(40);
  });

  it("takes its accessible name from its label, and aria-label wins", () => {
    const { host } = mount(
      <>
        <TextField label="Name" placeholder="Required" />
        <TextField label="Email" aria-label="Work email" />
      </>,
    );
    const [a, b] = host.querySelectorAll("input");
    const label = document.getElementById(a.getAttribute("aria-labelledby")!);
    expect(label?.textContent).toBe("Name");
    expect(b.getAttribute("aria-label")).toBe("Work email");
    expect(b.hasAttribute("aria-labelledby")).toBe(false);
  });

  it("ends a one-line field on Return with onSubmit, but not while composing", () => {
    const onSubmit = vi.fn();
    const { host } = mount(<TextField defaultValue="hi" onSubmit={onSubmit} />);
    const input = host.querySelector("input")!;
    act(() => input.focus());
    enter(input, { isComposing: true });
    expect(onSubmit).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(input);
    const event = enter(input);
    expect(onSubmit).toHaveBeenCalledWith("hi");
    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).not.toBe(input);
  });

  it("leaves Return to the form's own submission inside a form", () => {
    vi.useFakeTimers();
    const onSubmit = vi.fn();
    const { host } = mount(
      <form>
        <TextField name="q" onSubmit={onSubmit} />
      </form>,
    );
    const input = host.querySelector("input")!;
    act(() => input.focus());
    const event = enter(input);
    expect(onSubmit).toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    act(() => void vi.runAllTimers());
    expect(document.activeElement).not.toBe(input);
  });

  it("is a textarea that keeps Return as a new line with axis vertical", () => {
    const onSubmit = vi.fn();
    const { host } = mount(<TextField axis="vertical" lineLimit={[2, 4]} onSubmit={onSubmit} />);
    const area = host.querySelector("textarea")!;
    act(() => area.focus());
    const event = enter(area);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it("draws the caret only while focused, after its first wait", () => {
    vi.useFakeTimers();
    const { host } = mount(<TextField defaultValue="abc" />);
    const input = host.querySelector("input")!;
    const caret = host.querySelector<HTMLElement>(".glass-input__caret")!;
    expect(caret.hidden).toBe(true);
    act(() => input.focus());
    act(() => void vi.advanceTimersByTime(200));
    expect(caret.hidden).toBe(false);
    act(() => input.blur());
    expect(caret.hidden).toBe(true);
  });

  it("mounts its edit menu on focus unless editMenu is off", () => {
    const { host } = mount(
      <>
        <TextField defaultValue="a" />
        <TextField defaultValue="b" editMenu={false} />
      </>,
    );
    const [a, b] = host.querySelectorAll("input");
    act(() => a.focus());
    act(() => b.focus());
    const roots = host.querySelectorAll(".glass-input");
    expect(roots[0].querySelectorAll(".glass-input-menu").length).toBe(2);
    expect(roots[1].querySelectorAll(".glass-input-menu").length).toBe(0);
    expect(roots[0].querySelector(".glass-input-menu")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("renders in every fallback mode", () => {
    for (const fallback of ["frost", "none"] as const) {
      const { host } = mount(<TextField placeholder="x" variant="roundedBorder" />, fallback);
      expect(host.querySelector('.glass-input[data-variant="roundedBorder"] input')).not.toBeNull();
    }
  });
});

describe("SecureField", () => {
  it("is a password input that shows the last typed character, except the first into an empty field", () => {
    vi.useFakeTimers();
    const { host } = mount(<SecureField placeholder="Password" />);
    const input = host.querySelector("input")!;
    expect(input.type).toBe("password");
    expect(input.getAttribute("autocorrect")).toBe("off");
    act(() => input.focus());
    type(input, "a");
    expect(host.querySelector(".glass-input__revealed")).toBeNull();
    expect(host.querySelectorAll(".glass-input__bullet").length).toBe(1);
    type(input, "ab");
    expect(host.querySelector(".glass-input__revealed")?.textContent).toBe("b");
    act(() => void vi.advanceTimersByTime(1999));
    expect(host.querySelector(".glass-input__revealed")).not.toBeNull();
    act(() => void vi.advanceTimersByTime(2));
    expect(host.querySelector(".glass-input__revealed")).toBeNull();
    type(input, "abc");
    type(input, "ab", { inputType: "deleteContentBackward" });
    expect(host.querySelector(".glass-input__revealed")).toBeNull();
    type(input, "abx", { inputType: "insertCompositionText", isComposing: true });
    expect(host.querySelector(".glass-input__revealed")).toBeNull();
  });
});

describe("TextEditor", () => {
  it("is a textarea at its fixed height", () => {
    const { host } = mount(<TextEditor defaultValue="one" height={80} aria-label="Notes" />);
    const area = host.querySelector("textarea")!;
    expect(area.style.height).toBe("80px");
    expect(area.getAttribute("aria-label")).toBe("Notes");
    expect(area.placeholder).toBe("");
  });
});

describe("text host", () => {
  function Host({ children }: { children: ReactNode }) {
    const region = useRef<HTMLDivElement>(null);
    return (
      <TextHostProvider surface={[28, 28, 30]} keepFocus={region}>
        <div ref={region} className="region">
          <span className="row-margin">margin</span>
          {children}
        </div>
      </TextHostProvider>
    );
  }

  it("keeps focus on a press inside a host region, and fills the selection over the host's surface", () => {
    const { host } = mount(
      <>
        <Host>
          <TextField defaultValue="abc" />
        </Host>
        <span className="outside">outside</span>
      </>,
    );
    const input = host.querySelector("input")!;
    act(() => input.focus());
    const press = (el: Element) => {
      const event = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
      el.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(press(host.querySelector(".row-margin")!)).toBe(true);
    expect(press(host.querySelector(".outside")!)).toBe(false);
    expect(host.querySelector<HTMLElement>(".glass-input")!.style.getPropertyValue("--input-selection")).toBe("rgb(22, 39, 57)");
  });

  it("lets a press anywhere take the focus with no host", () => {
    const { host } = mount(<TextField defaultValue="abc" />);
    const input = host.querySelector("input")!;
    act(() => input.focus());
    const event = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    document.body.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(host.querySelector<HTMLElement>(".glass-input")!.style.getPropertyValue("--input-selection")).toBe("rgb(204, 221, 237)");
  });
});
