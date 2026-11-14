"use client";

import { useSearchParams } from "next/navigation";
import { CloseGlyph, ConfirmGlyph } from "@adamexu/glass";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@adamexu/glass";
import { GlassProvider } from "@adamexu/glass";
import { List, Section, Text } from "@adamexu/glass";
import { NavigationPage, NavigationStack, ToolbarItem } from "@adamexu/glass";
import { PresentationRoot } from "@adamexu/glass";
import type { Idiom } from "@adamexu/glass";
import { type Detent, FullScreenCover, Sheet, type Sizing, useSheetMetrics } from "@adamexu/glass";

/** Web side of GlassDemo's sheet fixture (SheetFixture.swift): the same JSON scene, from `?scene=` or `window.__setSheetScene(scene)`. */
export type SheetSceneSpec = {
  scheme?: "light" | "dark";
  backdrop?: string;
  page?: "bare" | "list";
  kind?: "sheet" | "cover" | "popover";
  device?: Idiom;
  sizing?: "form" | "page" | "fitted";
  open?: number;
  detents?: string[];
  selected?: number;
  indicator?: "automatic" | "visible" | "hidden";
  radius?: number;
  background?: string;
  contentInteraction?: "resizes" | "scrolls";
  noDismiss?: number;
  content?: "nav" | "text" | "clear" | "field";
  rows?: number;
  glass?: { frostSize?: number; tableSize?: number; tintAmount?: number };
};

declare global {
  interface Window {
    __setSheetScene?: (scene: SheetSceneSpec) => void;
    __sheetOpen?: (open: boolean) => void;
    __sheetDetent?: (index: number) => void;
  }
}

const detentOf = (name: string): Detent => (name === "medium" || name === "large" ? name : name.startsWith("f") ? { fraction: Number(name.slice(1)) } : { height: Number(name.slice(1)) });

export function SheetFixture() {
  const params = useSearchParams();
  const initial = useMemo<SheetSceneSpec>(() => {
    const raw = params.get("scene");
    return raw ? JSON.parse(raw) : { backdrop: "aurora", detents: ["medium", "large"] };
  }, [params]);
  const [scene, setScene] = useState(initial);
  const [version, setVersion] = useState(0);
  const [open, setOpen] = useState(!!initial.open);
  useEffect(() => {
    window.__setSheetScene = (next) => {
      setOpen(false);
      setScene(next);
      setVersion((v) => v + 1);
      if (next.open) setTimeout(() => setOpen(true), 30);
    };
    window.__sheetOpen = setOpen;
    window.__sheetDetent = (selected) => setScene((current) => ({ ...current, selected }));
  }, []);
  const dark = scene.scheme === "dark";
  const page = dark ? "#000" : "#f2f2f7";
  const backdrop = !scene.backdrop ? page : scene.backdrop.startsWith("#") ? scene.backdrop : `url(/backdrops/${scene.backdrop}.png) 0 ${scene.backdrop.startsWith("padsin") ? 0 : Math.min(0, (SIZES[scene.device ?? "phone"][1] - 874) / 2)}px / ${scene.backdrop.startsWith("padsin") ? "1032px 1376px" : "402px 874px"} no-repeat ${scene.device && scene.device !== "phone" && !dark ? "#fff" : dark ? "#000" : "#fff"}`;
  const detents = useMemo(() => scene.detents?.map(detentOf), [scene.detents]);
  const rows = scene.rows ?? 20;
  const device = scene.device ?? "phone";
  const [W, H] = SIZES[device];
  const content = scene.content === "text" ? (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", font: "400 17px Inter", color: dark ? "#fff" : "#000" }}>Hello from a sheet</div>
  ) : scene.content === "clear" ? null : (
    <SheetPage rows={rows} close={() => setOpen(false)} tinted={!(scene as { flat?: number }).flat} />
  );
  const sizing: Sizing | undefined = scene.sizing === "fitted" ? { fittedHeight: 140 } : scene.sizing;
  return (
    <GlassProvider key={version} scheme={dark ? "dark" : "light"}>
      <div data-screen style={{ position: "fixed", left: 0, top: 0, width: W, height: H, overflow: "hidden", background: backdrop, colorScheme: dark ? "dark" : "light" }}>
        <div style={{ position: "absolute", left: (W - 120) / 2, top: (H - 34.67) / 2 + (device === "phone" ? 7 : 0) }}>
          <Button buttonStyle="glass" onClick={() => setOpen(true)}>
            Show Sheet
          </Button>
        </div>
        <PresentationRoot idiom={device} window={{ x: 0, y: 0, width: W, height: H }}>
          {scene.kind === "cover" ? (
            <FullScreenCover isPresented={open} onDismiss={() => setOpen(false)}>
              {content}
            </FullScreenCover>
          ) : (
            <Sheet isPresented={open} onDismiss={() => setOpen(false)} detents={detents} selectedDetent={scene.selected ?? 0} dragIndicator={scene.indicator} cornerRadius={scene.radius} background={scene.background} interactiveDismissDisabled={!!scene.noDismiss} contentInteraction={scene.contentInteraction} sizing={sizing} glass={scene.glass}>
              {content}
            </Sheet>
          )}
        </PresentationRoot>
      </div>
    </GlassProvider>
  );
}

const SIZES: Record<Idiom, [number, number]> = { phone: [402, 874], pad: [1032, 1376], duoOuter: [466, 678], duoInner: [951, 669] };

function SheetPage({ rows, close, tinted }: { rows: number; close: () => void; tinted: boolean }) {
  const metrics = useSheetMetrics();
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
              <ToolbarItem placement="topBarTrailing" title="Done" icon={ConfirmGlyph} prominent={tinted} onAction={close} />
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
      }
    />
  );
}
