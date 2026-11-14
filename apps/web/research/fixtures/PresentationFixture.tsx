"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@adamexu/glass";
import { GlassProvider } from "@adamexu/glass";
import { PresentationRoot } from "@adamexu/glass";
import { type Frame, type Idiom, roomOf } from "@adamexu/glass";
import { Alert, ConfirmationDialog, Popover } from "@adamexu/glass";

/** Web side of GlassDemo's presentation fixture (PresentationFixture.swift): the same JSON scene, from `?scene=` or `window.__setPresentationScene(scene)`. `sourceRect`: where the sim's button really was. */
export type PresentationSceneSpec = {
  scheme?: "light" | "dark";
  backdrop?: string;
  kind?: "alert" | "dialog" | "popover";
  open?: number;
  device?: Idiom;
  source?: { x?: number; y?: number; w?: number; h?: number; title?: string };
  sourceRect?: [number, number, number, number];
  title?: string;
  message?: string;
  titleVisibility?: "visible" | "hidden" | "automatic";
  buttons?: { title: string; role?: "destructive" | "cancel" }[];
  field?: string;
  content?: string;
  lines?: number;
  compact?: string;
  arrow?: "top" | "bottom" | "leading" | "trailing";
  tintAmount?: number;
  /** Fitting: which measured sizes draw the glass. */
  glass?: { frostSize?: number; tableSize?: number };
};

declare global {
  interface Window {
    __setPresentationScene?: (scene: PresentationSceneSpec) => void;
    __presentationOpen?: (open: boolean) => void;
    __presentationActs?: string[];
  }
}

const SIZES: Record<Idiom, [number, number]> = { phone: [402, 874], pad: [1032, 1376], duoOuter: [466, 678], duoInner: [951, 669] };

export function PresentationFixture() {
  const params = useSearchParams();
  const initial = useMemo<PresentationSceneSpec>(() => {
    const raw = params.get("scene");
    return raw ? JSON.parse(raw) : { kind: "alert", title: "Delete Item?", message: "This action can't be undone.", buttons: [{ title: "Delete", role: "destructive" }, { title: "Cancel", role: "cancel" }], backdrop: "aurora", source: { x: 121, y: 400, w: 160, h: 44, title: "Show" } };
  }, [params]);
  const [scene, setScene] = useState(initial);
  const [version, setVersion] = useState(0);
  const [open, setOpen] = useState(!!initial.open);
  useEffect(() => {
    window.__setPresentationScene = (next) => {
      setOpen(false);
      setScene(next);
      setVersion((v) => v + 1);
      if (next.open) setOpen(true);
    };
    window.__presentationOpen = setOpen;
  }, []);
  return <Scene key={version} scene={scene} open={open} setOpen={setOpen} />;
}

function Scene({ scene, open, setOpen }: { scene: PresentationSceneSpec; open: boolean; setOpen: (open: boolean) => void }) {
  const device = scene.device ?? "phone";
  const [W, H] = SIZES[device];
  const source = useRef<HTMLDivElement>(null);
  const [buttonWidth, buttonHeight] = [69, device === "pad" ? 35 : 34.67];
  const src = scene.source ?? { x: 121, y: 400, w: 160, h: 44, title: "Show" };
  const rect: Frame = scene.sourceRect
    ? { x: scene.sourceRect[0], y: scene.sourceRect[1], width: scene.sourceRect[2], height: scene.sourceRect[3] }
    : { x: (src.x ?? 0) + ((src.w ?? 160) - buttonWidth) / 2, y: (src.y ?? 0) + ((src.h ?? 44) - buttonHeight) / 2, width: buttonWidth, height: buttonHeight };
  const dark = scene.scheme === "dark";
  const page = dark ? "#000" : "#f2f2f7";
  // On the Duo the sim's whole fixture sits off the numbers, its backdrop with it: where its button really was says by how much.
  const shiftX = scene.sourceRect ? scene.sourceRect[0] - ((src.x ?? 0) + ((src.w ?? 160) - buttonWidth) / 2) : 0;
  const shiftY = scene.sourceRect ? scene.sourceRect[1] - ((src.y ?? 0) + ((src.h ?? 44) - buttonHeight) / 2) : 0;
  const backdrop = !scene.backdrop ? page : scene.backdrop.startsWith("#") ? scene.backdrop : `url(/backdrops/${scene.backdrop}.png) ${device.startsWith("duo") ? shiftX : 0}px ${device.startsWith("duo") ? shiftY : 0}px / ${scene.backdrop.startsWith("padsin") ? "1032px 1376px" : "402px 874px"} no-repeat ${dark ? "#000" : "#fff"}`;
  const act = (title: string) => () => {
    (window.__presentationActs ??= []).push(title);
  };
  const buttons = (scene.buttons ?? []).map((b) => ({ ...b, action: act(b.title) }));
  const close = () => setOpen(false);
  const text = (scene.content ?? "Hello from a popover") + "\nAnother line of content".repeat(scene.lines ?? 0);
  return (
    <GlassProvider scheme={dark ? "dark" : "light"} tintAmount={scene.tintAmount}>
      <PresentationRoot idiom={device} window={{ x: 0, y: 0, width: W, height: H }}>
        <div style={{ position: "fixed", left: 0, top: 0, width: W, height: H, background: backdrop, overflow: "hidden", colorScheme: dark ? "dark" : "light" }}>
          <div ref={source} data-source style={{ position: "absolute", left: rect.x, top: rect.y }}>
            <Button buttonStyle="glass" onClick={() => setOpen(true)}>
              {src.title ?? "Show"}
            </Button>
          </div>
          {scene.kind === "dialog" ? (
            <ConfirmationDialog title={scene.title ?? ""} titleVisibility={scene.titleVisibility ?? "visible"} message={scene.message} actions={buttons} source={rect} isPresented={open} onDismiss={close} glass={scene.glass} />
          ) : scene.kind === "popover" ? (
            (scene.compact === "sheet" || scene.compact === "automatic") && (device === "phone" || device === "duoOuter") ? null : (
              <Popover source={rect} arrowEdge={scene.arrow} isPresented={open} onDismiss={close} glass={scene.glass}>
                <div style={{ boxSizing: "border-box", maxWidth: "100%", padding: 16, font: "400 17px/20.667px Inter, sans-serif", whiteSpace: "pre-line", display: "-webkit-box", WebkitBoxOrient: "vertical", overflow: "hidden", WebkitLineClamp: scene.lines ? Math.floor((roomOf(device, W, H).maxHeight - 32) / 20.667) : 1 }}>{text}</div>
              </Popover>
            )
          ) : (
            <Alert title={scene.title ?? ""} message={scene.message} actions={buttons} field={scene.field ? { placeholder: scene.field, value: "", onChange: () => {} } : undefined} isPresented={open} onDismiss={close} glass={scene.glass} />
          )}
        </div>
      </PresentationRoot>
    </GlassProvider>
  );
}
