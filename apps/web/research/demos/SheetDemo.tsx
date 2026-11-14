"use client";

import { Plus, Settings2 } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button } from "@adamexu/glass";
import { GlassProvider } from "@adamexu/glass";
import { List, NavigationLink as ListLink, Section, Text } from "@adamexu/glass";
import { NavigationPage, NavigationStack, ToolbarItem } from "@adamexu/glass";
import { PresentationRoot } from "@adamexu/glass";
import type { Idiom } from "@adamexu/glass";
import { Popover } from "@adamexu/glass";
import { CloseGlyph, ConfirmGlyph } from "@adamexu/glass";
import { type Detent, FullScreenCover, Sheet, useSheetMetrics } from "@adamexu/glass";
import { Backdrop } from "./Backdrop";
import { DemoPanel, Segmented, useDemoSettings } from "./Controls";
import "./demo.css";

const SIZES: Record<Idiom, { width: number; height: number; radius: number }> = {
  phone: { width: 402, height: 874, radius: 62 },
  pad: { width: 1032, height: 1376, radius: 26 },
  duoOuter: { width: 466, height: 678, radius: 40 },
  duoInner: { width: 951, height: 669, radius: 40 },
};
type DetentsChoice = "medium+large" | "medium" | "large" | "0.3+large" | "300pt+large";
const DETENTS: Record<DetentsChoice, Detent[]> = {
  "medium+large": ["medium", "large"],
  medium: ["medium"],
  large: ["large"],
  "0.3+large": [{ fraction: 0.3 }, "large"],
  "300pt+large": [{ height: 300 }, "large"],
};
type ContentChoice = "list" | "short" | "field";

function SheetBody({ content, rows, close, nest }: { content: ContentChoice; rows: number; close: () => void; nest?: () => void }) {
  const metrics = useSheetMetrics();
  const [text, setText] = useState("");
  return (
    <NavigationStack
      metrics={metrics}
      root={
        <NavigationPage
          title="Sheet"
          titleDisplayMode="inline"
          toolbar={
            <>
              <ToolbarItem placement="topBarLeading" title="Close" icon={CloseGlyph} onAction={close} />
              <ToolbarItem placement="topBarTrailing" title="Done" icon={ConfirmGlyph} prominent onAction={close} />
            </>
          }
        >
          <List>
            <Section>
              {content === "field" ? (
                <Text key="field">
                  <input aria-label="Name" placeholder="Name" value={text} onChange={(e) => setText(e.target.value)} style={{ all: "unset", font: "inherit", width: "100%" }} />
                </Text>
              ) : null}
              {nest ? (
                <ListLink key="nest" value="nest" disabled={false}>
                  <span onClick={nest}>Show Another</span>
                </ListLink>
              ) : null}
              {Array.from({ length: content === "short" ? 3 : rows }, (_, i) => (
                <Text key={`item-${i}`}>Item {i + 1}</Text>
              ))}
            </Section>
          </List>
        </NavigationPage>
      }
    />
  );
}

/** The sheet from a real page, a NavigationStack and List inside as in GlassDemo. */
export function SheetDemo() {
  const [settings, setSettings] = useDemoSettings({ backdrop: "aurora" });
  const { scheme } = settings;
  const [device, setDevice] = useState<Idiom>("phone");
  const [detents, setDetents] = useState<DetentsChoice>("medium+large");
  const [content, setContent] = useState<ContentChoice>("list");
  const [grabber, setGrabber] = useState<"automatic" | "visible" | "hidden">("automatic");
  const [locked, setLocked] = useState(false);
  const [page, setPage] = useState<"list" | "backdrop">("list");
  const [open, setOpen] = useState(false);
  const [nested, setNested] = useState(false);
  const [cover, setCover] = useState(false);
  const [adapted, setAdapted] = useState(false);
  const size = SIZES[device];
  const screen = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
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
  const list = useMemo(() => DETENTS[detents], [detents]);
  const actions = (
    <>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
        <Button buttonStyle="glass" onClick={() => setOpen(true)}>Show Sheet</Button>
        <Button buttonStyle="glass" onClick={() => setCover(true)}>Show Cover</Button>
        <Button buttonStyle="glass" onClick={() => setAdapted(true)}>Show Popover</Button>
      </div>
    </>
  );
  return (
    <GlassProvider scheme={scheme}>
      <main data-scheme={scheme} className="demo" style={{ position: "fixed", inset: 0, overflow: "auto", colorScheme: scheme, background: scheme === "dark" ? "#111" : "#d8d8de" }}>
        <div style={{ display: "flex", justifyContent: "center", padding: 24, minWidth: "min-content", minHeight: "min-content" }}>
          <div
            ref={(el) => {
              screen.current = el;
              if (el) setHost(el);
            }}
            className="nav-device pres-demo-screen"
            data-screen
            style={{ position: "relative", overflow: "hidden", width: size.width, height: size.height, borderRadius: size.radius, flex: "none" }}
          >
            <Backdrop id={settings.backdrop} scheme={scheme} />
            <PresentationRoot idiom={device} window={win ? { ...win, x: 0, y: 0 } : undefined} root={host}>
              {page === "list" ? (
                <NavigationStack
                  idiom={device === "pad" ? "pad" : device === "phone" ? "phone" : "duo"}
                  root={
                    <NavigationPage title="Presentation" toolbar={<ToolbarItem placement="topBarTrailing" title="More" icon={Settings2} />}>
                      <List idiom={device === "pad" ? "pad" : device === "phone" ? "phone" : "duo"}>
                        <Section header="Sheets & Popovers">
                          <Text><button type="button" className="sheet-demo-link" onClick={() => setOpen(true)}>Show Sheet</button></Text>
                          <Text><button type="button" className="sheet-demo-link" onClick={() => setCover(true)}>Show Full Screen Cover</button></Text>
                          <Text><button type="button" className="sheet-demo-link" onClick={() => setAdapted(true)}>Show Popover as a Sheet</button></Text>
                        </Section>
                        <Section header="Rows">
                          {Array.from({ length: 24 }, (_, i) => (
                            <Text key={`row-${i}`}>Row {i + 1}</Text>
                          ))}
                        </Section>
                      </List>
                    </NavigationPage>
                  }
                />
              ) : (
                <div style={{ position: "absolute", left: 0, right: 0, top: "50%", transform: "translateY(-50%)" }}>{actions}</div>
              )}
              <Sheet isPresented={open} onDismiss={() => setOpen(false)} detents={list} dragIndicator={grabber} interactiveDismissDisabled={locked} aria-label="Sheet">
                <SheetBody content={content} rows={20} close={() => setOpen(false)} nest={() => setNested(true)} />
                <Sheet isPresented={nested} onDismiss={() => setNested(false)} detents={list} dragIndicator={grabber} aria-label="Another sheet">
                  <SheetBody content="list" rows={12} close={() => setNested(false)} />
                </Sheet>
              </Sheet>
              <FullScreenCover isPresented={cover} onDismiss={() => setCover(false)}>
                <SheetBody content="list" rows={30} close={() => setCover(false)} />
              </FullScreenCover>
              <Popover compactAdaptation="sheet" isPresented={adapted} onDismiss={() => setAdapted(false)} source={{ x: size.width / 2 - 60, y: 300, width: 120, height: 34 }}>
                <span style={{ color: scheme === "dark" ? "#fff" : "#000", padding: 16, display: "block" }}>Hello from a popover</span>
              </Popover>
            </PresentationRoot>
          </div>
        </div>
        <DemoPanel title="Sheet" settings={settings} onChange={setSettings}>
          <Segmented label="Device" value={device} onChange={setDevice} options={[{ value: "phone", label: "iPhone" }, { value: "pad", label: "iPad" }, { value: "duoOuter", label: "Duo out" }, { value: "duoInner", label: "Duo in" }]} />
          <Segmented label="Detents" value={detents} onChange={setDetents} options={(Object.keys(DETENTS) as DetentsChoice[]).map((value) => ({ value, label: value }))} />
          <Segmented label="Content" value={content} onChange={setContent} options={[{ value: "list", label: "List" }, { value: "short", label: "Short" }, { value: "field", label: "Field" }]} />
          <Segmented label="Grabber" value={grabber} onChange={setGrabber} options={[{ value: "automatic", label: "Auto" }, { value: "visible", label: "Show" }, { value: "hidden", label: "Hide" }]} />
          <Segmented label="Page" value={page} onChange={setPage} options={[{ value: "list", label: "List" }, { value: "backdrop", label: "Backdrop" }]} />
          <Segmented label="Dismiss" value={locked ? "locked" : "free"} onChange={(v) => setLocked(v === "locked")} options={[{ value: "free", label: "Interactive" }, { value: "locked", label: "Disabled" }]} />
          <Button buttonStyle="bordered" onClick={() => setOpen(true)}>
            <Plus size={16} /> Present
          </Button>
        </DemoPanel>
      </main>
    </GlassProvider>
  );
}
