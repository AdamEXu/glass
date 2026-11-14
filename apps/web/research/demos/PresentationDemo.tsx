"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button } from "@adamexu/glass";
import { GlassProvider } from "@adamexu/glass";
import { PresentationRoot } from "@adamexu/glass";
import type { Idiom } from "@adamexu/glass";
import { Alert, ConfirmationDialog, Popover, type PresentationAction } from "@adamexu/glass";
import { Backdrop } from "./Backdrop";
import { DemoPanel, Segmented, useDemoSettings } from "./Controls";
import "./demo.css";

const SIZES: Record<Idiom, { width: number; height: number; radius: number }> = {
  phone: { width: 402, height: 874, radius: 62 },
  pad: { width: 1032, height: 1376, radius: 26 },
  duoOuter: { width: 466, height: 678, radius: 40 },
  duoInner: { width: 951, height: 669, radius: 40 },
};
type Kind = "alert" | "dialog" | "popover";
type Place = "middle" | "top" | "bottom" | "left" | "right";
type Content = "short" | "long" | "field" | "many";

const LONG = "This is a much longer message that explains what is going to happen and has to wrap on to several lines of text inside the panel.";
const BUTTONS: Record<string, PresentationAction[]> = {
  "1": [{ title: "OK" }],
  "2": [{ title: "Delete", role: "destructive" }, { title: "Cancel", role: "cancel" }],
  "3": [{ title: "Save" }, { title: "Discard", role: "destructive" }, { title: "Cancel", role: "cancel" }],
  "4": [{ title: "Save" }, { title: "Save a Copy" }, { title: "Discard", role: "destructive" }, { title: "Cancel", role: "cancel" }],
};

/** A real glass button over a page, presenting one of the three. */
export function PresentationDemo() {
  const [settings, setSettings] = useDemoSettings({ backdrop: "aurora" });
  const { scheme } = settings;
  const [device, setDevice] = useState<Idiom>("phone");
  const [kind, setKind] = useState<Kind>("alert");
  const [count, setCount] = useState("2");
  const [content, setContent] = useState<Content>("short");
  const [place, setPlace] = useState<Place>("middle");
  const [open, setOpen] = useState(false);
  const [last, setLast] = useState("");
  const [text, setText] = useState("");
  const size = SIZES[device];
  const screen = useRef<HTMLDivElement>(null);
  const source = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  const [win, setWin] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const r = screen.current?.getBoundingClientRect();
      if (r) setWin((w) => (w && w.x === r.x && w.y === r.y && w.width === r.width && w.height === r.height ? w : { x: r.x, y: r.y, width: r.width, height: r.height }));
    };
    measure();
    window.addEventListener("resize", measure);
    const main = screen.current?.closest("main");
    main?.addEventListener("scroll", measure, { passive: true });
    return () => {
      window.removeEventListener("resize", measure);
      main?.removeEventListener("scroll", measure);
    };
  }, [device]);
  const many = useMemo(() => Array.from({ length: 12 }, (_, i) => ({ title: `Option ${i + 1}` })), []);
  const actions: PresentationAction[] = (content === "many" ? many : BUTTONS[count]).map((a) => ({ ...a, action: () => setLast(a.title) }));
  const message = content === "long" ? LONG : kind === "alert" ? "This action can't be undone." : undefined;
  const at: React.CSSProperties = {
    middle: { left: "50%", top: "50%", transform: "translate(-50%, -50%)" },
    top: { left: "50%", top: 130, transform: "translateX(-50%)" },
    bottom: { left: "50%", bottom: 90, transform: "translateX(-50%)" },
    left: { left: 16, top: "50%", transform: "translateY(-50%)" },
    right: { right: 16, top: "50%", transform: "translateY(-50%)" },
  }[place];
  const words = kind === "popover" ? "Show Popover" : kind === "dialog" ? "Show Dialog" : "Show Alert";
  return (
    <GlassProvider scheme={scheme}>
      <main data-scheme={scheme} className="demo" style={{ position: "fixed", inset: 0, overflow: "auto", colorScheme: scheme, background: scheme === "dark" ? "#111" : "#d8d8de" }}>
        <div style={{ display: "flex", justifyContent: "center", padding: 24, minWidth: "min-content", minHeight: "min-content" }}>
          <div
            ref={(el) => {
              screen.current = el;
              if (el !== frame) setFrame(el);
            }}
            className="nav-device pres-demo-screen"
            data-screen
            style={{ position: "relative", overflow: "hidden", width: size.width, height: size.height, borderRadius: size.radius, flex: "none" }}
          >
            <Backdrop id={settings.backdrop} scheme={scheme} />
            {last ? (
              <div style={{ position: "absolute", left: 0, right: 0, top: 80, textAlign: "center", font: "400 15px Inter, sans-serif", color: scheme === "dark" ? "#fff" : "#000" }}>Last action: {last}</div>
            ) : null}
            <div ref={source} data-source style={{ position: "absolute", ...at }}>
              <Button buttonStyle="glass" onClick={() => setOpen(true)}>
                {words}
              </Button>
            </div>
            {win && frame ? (
              <PresentationRoot idiom={device} window={win} root={frame}>
                {kind === "alert" ? (
                  <Alert title="Delete Item?" message={message} actions={actions} field={content === "field" ? { placeholder: "Name", value: text, onChange: setText } : undefined} isPresented={open} onDismiss={() => setOpen(false)} />
                ) : kind === "dialog" ? (
                  <ConfirmationDialog title="Choose an Option" titleVisibility="visible" message={message} actions={actions} source={source} isPresented={open} onDismiss={() => setOpen(false)} />
                ) : (
                  <Popover source={source} isPresented={open} onDismiss={() => setOpen(false)}>
                    <div style={{ padding: 16, font: "400 17px/20.667px Inter, sans-serif", whiteSpace: "pre" }}>{content === "long" ? "Hello from a popover\nAnother line of content\nAnd one more\nAnd the last line" : "Hello from a popover"}</div>
                  </Popover>
                )}
              </PresentationRoot>
            ) : null}
          </div>
        </div>
        <DemoPanel title="Alert, Dialog and Popover" settings={settings} onChange={setSettings}>
          <Segmented label="Kind" value={kind} options={[{ value: "alert", label: "Alert" }, { value: "dialog", label: "Dialog" }, { value: "popover", label: "Popover" }]} onChange={setKind} />
          <Segmented label="Device" value={device} options={[{ value: "phone", label: "iPhone" }, { value: "pad", label: "iPad" }, { value: "duoOuter", label: "Duo outer" }, { value: "duoInner", label: "Duo inner" }]} onChange={setDevice} />
          <Segmented label="Buttons" value={count} options={[{ value: "1", label: "1" }, { value: "2", label: "2" }, { value: "3", label: "3" }, { value: "4", label: "4" }]} onChange={setCount} />
          <Segmented label="Content" value={content} options={[{ value: "short", label: "Short" }, { value: "long", label: "Long" }, { value: "field", label: "Field" }, { value: "many", label: "Many" }]} onChange={setContent} />
          <Segmented label="Source" value={place} options={[{ value: "middle", label: "Middle" }, { value: "top", label: "Top" }, { value: "bottom", label: "Bottom" }, { value: "left", label: "Left" }, { value: "right", label: "Right" }]} onChange={setPlace} />
        </DemoPanel>
      </main>
    </GlassProvider>
  );
}
