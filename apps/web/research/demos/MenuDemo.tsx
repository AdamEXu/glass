"use client";

import { Bell, Copy, Ellipsis, Funnel, Heart, Inbox, Music, Pencil, Share, Star, Sun, Trash2 } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { GlassProvider } from "@adamexu/glass";
import { Form, LabeledContent, Section } from "@adamexu/glass";
import { ContextMenu, Menu, type MenuNode, MenuPicker } from "@adamexu/glass";
import { duoMetrics, type Metrics, padMetrics, PHONE } from "@adamexu/glass";
import { NavigationPage, NavigationStack, ToolbarItem } from "@adamexu/glass";
import { PresentationRoot } from "@adamexu/glass";
import type { Idiom } from "@adamexu/glass";
import { Backdrop } from "./Backdrop";
import { DemoPanel, Segmented, useDemoSettings } from "./Controls";
import "./demo.css";

const SIZES: Record<Idiom, { width: number; height: number; radius: number }> = {
  phone: { width: 402, height: 874, radius: 62 },
  pad: { width: 1032, height: 1376, radius: 26 },
  duoOuter: { width: 466, height: 678, radius: 40 },
  duoInner: { width: 951, height: 669, radius: 40 },
};
const metricsOf = (device: Idiom): Metrics => (device === "phone" ? PHONE : device === "pad" ? padMetrics(true) : device === "duoOuter" ? duoMetrics("outer") : duoMetrics("innerLandscape"));

type Kind = "button" | "picker" | "context" | "list" | "toolbar" | "overflow";
type Content = "simple" | "rich" | "sections" | "long";
type Place = "middle" | "top" | "bottom" | "left" | "right";

const icon = (I: typeof Copy) => <I size={20} aria-hidden />;

/** A real glass button, a picker, a long press, a List row and a toolbar, over a page that shows the glass bending it. */
export function MenuDemo() {
  const [settings, setSettings] = useDemoSettings({ backdrop: "aurora" });
  const { scheme } = settings;
  const [device, setDevice] = useState<Idiom>("phone");
  const [kind, setKind] = useState<Kind>("button");
  const [content, setContent] = useState<Content>("rich");
  const [place, setPlace] = useState<Place>("middle");
  const [pinned, setPinned] = useState(true);
  const [flavor, setFlavor] = useState("Chocolate");
  const [last, setLast] = useState("");
  const size = SIZES[device];
  const screen = useRef<HTMLDivElement>(null);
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
  const items = useMemo<MenuNode[]>(() => {
    const act = (title: string) => () => setLast(title);
    const button = (title: string, I?: typeof Copy, extra?: Partial<Extract<MenuNode, { kind: "button" }>>): MenuNode => ({ kind: "button", title, icon: I ? icon(I) : undefined, action: act(title), ...extra });
    switch (content) {
      case "simple":
        return [button("Copy", Copy), button("Share", Share), button("Favorite", Heart)];
      case "sections":
        return [
          { kind: "section", title: "Sort", items: [button("By Name"), button("By Date", undefined, { disabled: true })] },
          { kind: "section", title: "View", items: [button("Icons", Star), button("List", Inbox)] },
          { kind: "divider" },
          button("Delete", Trash2, { role: "destructive" }),
        ];
      case "long":
        return Array.from({ length: 24 }, (_, i) => button(`Option ${i + 1}`, Star));
      default:
        return [
          { kind: "group", size: "medium", items: [button("Copy", Copy), button("Share", Share), button("Pencil", Pencil)] },
          button("Rename", Pencil),
          button("Subtitled", Star, { subtitle: "With a second line" }),
          { kind: "button", title: "Pinned", icon: icon(Heart), checkable: true, checked: pinned, action: () => setPinned((p) => !p) },
          { kind: "section", title: "Sort", items: [button("By Name"), button("By Date", undefined, { disabled: true })] },
          { kind: "menu", title: "More", icon: icon(Ellipsis), items: [button("One", Star), button("Two"), { kind: "menu", title: "Deeper", items: [button("Three"), button("Four")] }] },
          button("Delete", Trash2, { role: "destructive" }),
        ];
    }
  }, [content, pinned]);
  const at: React.CSSProperties = {
    middle: { left: "50%", top: "50%", transform: "translate(-50%, -50%)" },
    top: { left: "50%", top: 130, transform: "translateX(-50%)" },
    bottom: { left: "50%", bottom: 90, transform: "translateX(-50%)" },
    left: { left: 16, top: "50%", transform: "translateY(-50%)" },
    right: { right: 16, top: "50%", transform: "translateY(-50%)" },
  }[place];
  const accent = scheme === "dark" ? "rgb(0, 145, 255)" : "rgb(0, 136, 255)";
  const flavors = useMemo(() => ["Vanilla", "Chocolate", "Strawberry"].map((t) => ({ value: t, title: t })), []);
  const metrics = metricsOf(device);
  const body =
    kind === "toolbar" || kind === "overflow" ? (
      <NavigationStack
        key={`${kind}-${device}`}
        metrics={metrics}
        root={
          <NavigationPage
            title="Toolbar"
            titleDisplayMode="inline"
            toolbar={
              kind === "toolbar" ? (
                <ToolbarItem title="More" icon={Ellipsis} menu={items} />
              ) : (
                [["Copy", Copy], ["Share", Share], ["Star", Star], ["Heart", Heart], ["Bell", Bell], ["Pencil", Pencil], ["Trash", Trash2], ["Music", Music], ["Inbox", Inbox], ["Sun", Sun]].map(([t, I]) => <ToolbarItem key={t as string} title={t as string} icon={I as typeof Copy} onAction={() => setLast(t as string)} />)
              )
            }
          >
            <div style={{ height: 1400, background: "transparent" }} />
          </NavigationPage>
        }
      />
    ) : kind === "list" ? (
      <NavigationStack
        key={`list-${device}`}
        metrics={metrics}
        root={
          <NavigationPage title="Controls">
            <Form>
              <Section header="Menu">
                <Menu buttonStyle="none" label={<span style={{ color: accent }}>Options</span>} items={items} />
                <LabeledContent title="Menu Picker">
                  <MenuPicker options={flavors} selection={flavor} onChange={setFlavor} aria-label="Menu Picker" />
                </LabeledContent>
              </Section>
            </Form>
          </NavigationPage>
        }
      />
    ) : (
      <div style={{ position: "absolute", ...at }}>
        {kind === "picker" ? (
          <MenuPicker options={flavors} selection={flavor} onChange={setFlavor} aria-label="Flavor" />
        ) : kind === "context" ? (
          <ContextMenu items={items}>
            <div style={{ width: 160, height: 44, borderRadius: 16, background: "rgb(230, 77, 77)", color: "#fff", font: "400 17px Inter, sans-serif", display: "flex", alignItems: "center", justifyContent: "center" }}>Hold me</div>
          </ContextMenu>
        ) : (
          <Menu label="Options" items={items} />
        )}
      </div>
    );
  return (
    <GlassProvider scheme={scheme}>
      <main data-scheme={scheme} className="demo" style={{ position: "fixed", inset: 0, overflow: "auto", colorScheme: scheme, background: scheme === "dark" ? "#111" : "#d8d8de" }}>
        <div style={{ display: "flex", justifyContent: "center", padding: 24, minWidth: "min-content", minHeight: "min-content" }}>
          <div
            ref={(el) => {
              screen.current = el;
              if (el !== frame) setFrame(el);
            }}
            className="nav-device"
            data-screen
            style={{ position: "relative", overflow: "hidden", width: size.width, height: size.height, borderRadius: size.radius, flex: "none" }}
          >
            <Backdrop id={settings.backdrop} scheme={scheme} />
            {last ? <div style={{ position: "absolute", left: 0, right: 0, top: 200, textAlign: "center", font: "400 15px Inter, sans-serif", color: scheme === "dark" ? "#fff" : "#000" }}>Chose {last}</div> : null}
            {win && frame ? (
              <PresentationRoot idiom={device} window={win} root={frame}>
                {body}
              </PresentationRoot>
            ) : null}
          </div>
        </div>
        <DemoPanel title="Menu" settings={settings} onChange={setSettings}>
          <Segmented label="Source" value={kind} options={[{ value: "button", label: "Button" }, { value: "picker", label: "Picker" }, { value: "context", label: "Long press" }, { value: "list", label: "List" }, { value: "toolbar", label: "Toolbar" }, { value: "overflow", label: "More" }]} onChange={(v) => setKind(v as Kind)} />
          <Segmented label="Device" value={device} options={[{ value: "phone", label: "iPhone" }, { value: "pad", label: "iPad" }, { value: "duoOuter", label: "Duo outer" }, { value: "duoInner", label: "Duo inner" }]} onChange={(v) => setDevice(v as Idiom)} />
          <Segmented label="Content" value={content} options={[{ value: "simple", label: "Simple" }, { value: "rich", label: "Rich" }, { value: "sections", label: "Sections" }, { value: "long", label: "Long" }]} onChange={(v) => setContent(v as Content)} />
          <Segmented label="Place" value={place} options={[{ value: "middle", label: "Middle" }, { value: "top", label: "Top" }, { value: "bottom", label: "Bottom" }, { value: "left", label: "Left" }, { value: "right", label: "Right" }]} onChange={(v) => setPlace(v as Place)} />
        </DemoPanel>
      </main>
    </GlassProvider>
  );
}
