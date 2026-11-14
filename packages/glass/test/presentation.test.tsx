import { act, type ReactNode, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Alert, Button, ConfirmationDialog, FullScreenCover, GlassProvider, Popover, Sheet } from "../src";
import { resetTestingHooks, setTestingHooks } from "../src/internal/testing";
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

function mount(node: ReactNode) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  roots.push(root);
  act(() => root.render(<GlassProvider scheme="light">{node}</GlassProvider>));
  return { host, rerender: (next: ReactNode) => act(() => root.render(<GlassProvider scheme="light">{next}</GlassProvider>)), unmount: () => act(() => root.unmount()) };
}

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 30)));

const press = (el: Element, type: "pointerdown" | "pointerup", x = 0, y = 0) => {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y });
  Object.defineProperty(event, "pointerId", { value: 1 });
  act(() => void el.dispatchEvent(event));
};

const key = (name: string) => act(() => void document.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })));

describe("Alert", () => {
  it("opens from its trigger, labels itself, and an action closes it", async () => {
    const onDelete = vi.fn();
    const onOpenChange = vi.fn();
    const { host } = mount(<Alert title="Delete Item?" message="This can't be undone." actions={[{ label: "Delete", role: "destructive", onAction: onDelete }, { label: "Cancel", role: "cancel" }]} trigger={<Button>Show</Button>} onOpenChange={onOpenChange} />);
    const trigger = host.querySelector("button")!;
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    act(() => trigger.click());
    await settle();
    const panel = document.querySelector<HTMLElement>("[role=alertdialog]")!;
    expect(panel).not.toBeNull();
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(trigger.getAttribute("aria-controls")).toBe(panel.id);
    expect(document.getElementById(panel.getAttribute("aria-labelledby")!)!.textContent).toBe("Delete Item?");
    expect(document.getElementById(panel.getAttribute("aria-describedby")!)!.textContent).toBe("This can't be undone.");
    expect(document.activeElement).toBe(panel);
    const buttons = [...panel.querySelectorAll<HTMLButtonElement>(".glass-pres-button")];
    expect(buttons.map((b) => b.textContent)).toEqual(["Cancel", "Delete"]);
    act(() => buttons[1].click());
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    await settle();
    expect(document.querySelector("[role=alertdialog]")).toBeNull();
  });

  it("takes Escape as its cancel button and refuses a tap outside", async () => {
    const onCancel = vi.fn();
    mount(<Alert defaultOpen title="Sure?" actions={[{ label: "OK" }, { label: "Cancel", role: "cancel", onAction: onCancel }]} />);
    await settle();
    press(document.querySelector(".glass-pres-scrim")!, "pointerdown");
    press(document.querySelector(".glass-pres-scrim")!, "pointerup");
    await settle();
    expect(document.querySelector("[role=alertdialog]")).not.toBeNull();
    key("Escape");
    expect(onCancel).toHaveBeenCalledTimes(1);
    await settle();
    expect(document.querySelector("[role=alertdialog]")).toBeNull();
  });

  it("stays open while a controlled parent keeps it open", async () => {
    const onOpenChange = vi.fn();
    mount(<Alert open title="Hi" onOpenChange={onOpenChange} />);
    await settle();
    act(() => document.querySelector<HTMLButtonElement>(".glass-pres-button")!.click());
    expect(onOpenChange).toHaveBeenCalledWith(false);
    await settle();
    expect(document.querySelector("[role=alertdialog]")).not.toBeNull();
  });

  it("draws plain inks where backdrop filters can't run", async () => {
    mount(<Alert defaultOpen title="Delete?" message="Gone for good." actions={[{ label: "Delete", role: "destructive" }]} />);
    await settle();
    const message = document.querySelector<HTMLElement>(".glass-pres-text--ink .glass-pres-ink-text")!;
    expect(message.style.color).toBe("rgba(0, 0, 0, 0.42)");
    expect(document.querySelector(".glass-pres-ink-layer")).toBeNull();
  });
});

describe("ConfirmationDialog", () => {
  it("doesn't draw its cancel action; a tap outside and Escape dismiss", async () => {
    const onCancel = vi.fn();
    const onOpenChange = vi.fn();
    function Page() {
      const [open, setOpen] = useState(false);
      return (
        <ConfirmationDialog
          title="Choose"
          titleVisibility="visible"
          actions={[{ label: "Save" }, { label: "Cancel", role: "cancel", onAction: onCancel }]}
          trigger={<Button>Pick</Button>}
          open={open}
          onOpenChange={(next) => {
            onOpenChange(next);
            setOpen(next);
          }}
        />
      );
    }
    const { host } = mount(<Page />);
    host.querySelector("button")!.focus();
    act(() => host.querySelector("button")!.click());
    await settle();
    const panel = document.querySelector<HTMLElement>("[role=dialog]")!;
    expect([...panel.querySelectorAll(".glass-pres-button")].map((b) => b.textContent)).toEqual(["Save"]);
    press(document.querySelector(".glass-pres-scrim")!, "pointerdown");
    press(document.querySelector(".glass-pres-scrim")!, "pointerup");
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    expect(onCancel).not.toHaveBeenCalled();
    await settle();
    expect(document.querySelector("[role=dialog]")).toBeNull();
    expect(document.activeElement).toBe(host.querySelector("button"));
    act(() => host.querySelector("button")!.click());
    await settle();
    key("Escape");
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe("Popover", () => {
  it("mounts its content once, in the bubble when open", async () => {
    let mounts = 0;
    function Content() {
      useState(() => (mounts += 1));
      return <span className="content">Hello</span>;
    }
    const { host } = mount(
      <Popover trigger={<Button>Info</Button>} aria-label="Info">
        <Content />
      </Popover>,
    );
    expect(document.querySelectorAll(".content")).toHaveLength(1);
    act(() => host.querySelector("button")!.click());
    await settle();
    expect(document.querySelectorAll(".content")).toHaveLength(1);
    const panel = document.querySelector<HTMLElement>("[role=dialog]")!;
    expect(panel.getAttribute("aria-label")).toBe("Info");
    expect(panel.querySelector(".content")).not.toBeNull();
    expect(mounts).toBe(2);
    key("Escape");
    await settle();
    expect(document.querySelector("[role=dialog]")).toBeNull();
  });
});

describe("Sheet", () => {
  it("opens from its trigger as a modal dialog and closes on Escape, giving focus back", async () => {
    const onOpenChange = vi.fn();
    const { host } = mount(
      <Sheet trigger={<Button>Open</Button>} detents={["medium", "large"]} aria-label="Details" onOpenChange={onOpenChange}>
        <p>Inside</p>
      </Sheet>,
    );
    const trigger = host.querySelector("button")!;
    trigger.focus();
    act(() => trigger.click());
    await settle();
    const sheet = document.querySelector<HTMLElement>(".glass-sheet")!;
    expect(sheet.getAttribute("role")).toBe("dialog");
    expect(sheet.getAttribute("aria-modal")).toBe("true");
    expect(sheet.getAttribute("aria-label")).toBe("Details");
    expect(document.querySelector(".glass-sheet-grabber")).not.toBeNull();
    expect(document.activeElement).toBe(sheet);
    key("Escape");
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    await settle();
    expect(document.querySelector(".glass-sheet")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("can't be dismissed when not dismissible", async () => {
    const onOpenChange = vi.fn();
    mount(
      <Sheet defaultOpen dismissible={false} onOpenChange={onOpenChange}>
        <p>Inside</p>
      </Sheet>,
    );
    await settle();
    key("Escape");
    press(document.querySelector(".glass-sheet-scrim")!, "pointerdown");
    press(document.querySelector(".glass-sheet-scrim")!, "pointerup");
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(document.querySelector(".glass-sheet")).not.toBeNull();
  });

  it("draws one colour where glass can't run under reduced transparency", async () => {
    media.set("(prefers-reduced-transparency: reduce)", true);
    mount(
      <Sheet defaultOpen detents={["medium"]}>
        <p>Inside</p>
      </Sheet>,
    );
    await settle();
    const fill = document.querySelector<HTMLElement>(".glass-sheet-opaque")!;
    expect(fill.style.display).toBe("block");
    expect(fill.style.opacity).toBe("1");
    expect(document.querySelector(".glass-sheet-frost")).toBeNull();
  });

  it("draws a frosted stand-in for its glass outside Chromium", async () => {
    mount(
      <Sheet defaultOpen detents={["medium"]}>
        <p>Inside</p>
      </Sheet>,
    );
    await settle();
    expect(document.querySelector(".glass-sheet-frost")).not.toBeNull();
    expect(document.querySelector<HTMLElement>(".glass-sheet-opaque")!.style.display).toBe("none");
  });
});

describe("FullScreenCover", () => {
  it("covers the window and closes on Escape", async () => {
    const onOpenChange = vi.fn();
    mount(
      <FullScreenCover defaultOpen aria-label="Cover" onOpenChange={onOpenChange}>
        <p>All of it</p>
      </FullScreenCover>,
    );
    await settle();
    const cover = document.querySelector<HTMLElement>("[role=dialog]")!;
    expect(cover.getAttribute("aria-label")).toBe("Cover");
    key("Escape");
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    await settle();
    expect(document.querySelector("[role=dialog]")).toBeNull();
  });
});
