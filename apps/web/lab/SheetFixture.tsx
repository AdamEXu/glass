"use client";

import { Button, FullScreenCover, GlassProvider, List, NavigationPage, NavigationStack, Section, Sheet, type SheetDetent, type SheetSizing, Text, ToolbarItem } from "@adamexu/glass";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import "./fonts-woff2.css";
import { fallbackMode } from "./forceFallback";

/** The research sheet fixture's scene, from `?scene=` or `window.__setSheetScene(scene)`. Content "nav" (the default) is a navigation stack with a list. */
export type SheetScene = {
  scheme?: "light" | "dark";
  backdrop?: string;
  kind?: "sheet" | "cover";
  device?: "phone" | "pad";
  sizing?: "form" | "page" | "fitted";
  open?: number;
  detents?: string[];
  selected?: number;
  indicator?: "automatic" | "visible" | "hidden";
  radius?: number;
  background?: string;
  contentInteraction?: "resizes" | "scrolls";
  noDismiss?: number;
  content?: "nav" | "text" | "clear" | "field" | "rows";
  flat?: number;
  rows?: number;
  stack?: number;
};

const SIZES = { phone: [402, 874], pad: [1032, 1376] } as const;

const detentOf = (name: string): SheetDetent => (name === "medium" || name === "large" ? name : name.startsWith("f") ? { fraction: Number(name.slice(1)) } : { height: Number(name.slice(1)) });

export function SheetFixture() {
  const params = useSearchParams();
  const initial = useMemo<SheetScene>(() => {
    const raw = params.get("scene");
    return raw ? JSON.parse(raw) : { backdrop: "aurora", detents: ["medium", "large"] };
  }, [params]);
  const [scene, setScene] = useState(initial);
  const [version, setVersion] = useState(0);
  const [open, setOpen] = useState(!!initial.open);
  const [inner, setInner] = useState(false);
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__setSheetScene = (next: SheetScene) => {
      setOpen(false);
      setInner(false);
      setScene(next);
      setVersion((v) => v + 1);
      if (next.open) setTimeout(() => setOpen(true), 30);
    };
    w.__sheetOpen = setOpen;
    w.__sheetInner = setInner;
    w.__sheetDetent = (selected: number) => setScene((current) => ({ ...current, selected }));
  }, []);
  const dark = scene.scheme === "dark";
  const device = scene.device ?? "phone";
  const [W, H] = SIZES[device];
  const page = dark ? "#000" : "#f2f2f7";
  const backdrop = !scene.backdrop ? page : scene.backdrop.startsWith("#") ? scene.backdrop : `url(/backdrops/${scene.backdrop}.png) 0 ${scene.backdrop.startsWith("padsin") ? 0 : Math.min(0, (H - 874) / 2)}px / ${scene.backdrop.startsWith("padsin") ? "1032px 1376px" : "402px 874px"} no-repeat ${device !== "phone" && !dark ? "#fff" : dark ? "#000" : "#fff"}`;
  const detents = useMemo(() => scene.detents?.map(detentOf), [scene.detents]);
  const sizing: SheetSizing | undefined = scene.sizing === "fitted" ? { fittedHeight: 140 } : scene.sizing;
  const text = (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", font: "400 17px Inter", color: dark ? "#fff" : "#000" }}>Hello from a sheet</div>
  );
  const rows = (
    <div style={{ padding: "70px 16px 40px", font: "400 17px/22px Inter", color: dark ? "#fff" : "#000" }}>
      {Array.from({ length: scene.rows ?? 40 }, (_, i) => (
        <div key={i} style={{ height: 44, display: "flex", alignItems: "center" }}>
          Item {i + 1}
        </div>
      ))}
    </div>
  );
  const field = (
    <div style={{ padding: 70, display: "grid", gap: 12 }}>
      <input aria-label="Name" placeholder="Name" style={{ font: "400 17px Inter", padding: 10 }} />
    </div>
  );
  const nav = <SheetPage rows={scene.rows ?? 20} close={() => setOpen(false)} tinted={!scene.flat} />;
  const content = scene.content === "clear" ? null : scene.content === "rows" ? rows : scene.content === "field" ? field : scene.content === "text" ? text : nav;
  return (
    <GlassProvider key={version} scheme={dark ? "dark" : "light"} idiom={device} fallback={fallbackMode()}>
      <div data-screen style={{ position: "fixed", left: 0, top: 0, width: W, height: H, overflow: "hidden", background: backdrop, colorScheme: dark ? "dark" : "light", fontFamily: "Inter, sans-serif" }}>
        <div style={{ position: "absolute", left: (W - 120) / 2, top: (H - 34.67) / 2 + (device === "phone" ? 7 : 0) }}>
          <Button variant="glass" onClick={() => setOpen(true)}>
            Show Sheet
          </Button>
        </div>
        {scene.kind === "cover" ? (
          <FullScreenCover open={open} onOpenChange={setOpen}>
            {content}
          </FullScreenCover>
        ) : (
          <Sheet
            open={open}
            onOpenChange={setOpen}
            detents={detents}
            selectedDetent={scene.selected ?? 0}
            dragIndicator={scene.indicator}
            cornerRadius={scene.radius}
            background={scene.background}
            dismissible={!scene.noDismiss}
            contentInteraction={scene.contentInteraction}
            sizing={sizing}
          >
            {content}
            {scene.stack ? (
              <Sheet open={inner} onOpenChange={setInner} detents={detents}>
                {text}
              </Sheet>
            ) : null}
          </Sheet>
        )}
      </div>
    </GlassProvider>
  );
}

function SheetPage({ rows, close, tinted }: { rows: number; close: () => void; tinted: boolean }) {
  return (
    <NavigationStack>
      <NavigationPage
        title="Sheet"
        titleDisplayMode="inline"
        toolbar={
          <>
            <ToolbarItem placement="leading" role="close" onClick={close} />
            <ToolbarItem placement="trailing" role="confirm" prominent={tinted} onClick={close} />
          </>
        }
      >
        <List>
          <Section>
            {Array.from({ length: rows }, (_, i) => (
              <Text key={i}>Item {i + 1}</Text>
            ))}
          </Section>
        </List>
      </NavigationPage>
    </NavigationStack>
  );
}
