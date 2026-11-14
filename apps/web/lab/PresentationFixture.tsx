"use client";

import { Alert, Button, ConfirmationDialog, GlassProvider, Popover } from "@adamexu/glass";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import "./fonts-woff2.css";
import { fallbackMode } from "./forceFallback";

/** The research presentation fixture's scene, from `?scene=` or `window.__setPresentationScene(scene)`. */
export type PresentationScene = {
  scheme?: "light" | "dark";
  backdrop?: string;
  kind?: "alert" | "dialog" | "popover";
  open?: number;
  device?: "phone" | "pad";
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
};

const SIZES = { phone: [402, 874], pad: [1032, 1376] } as const;
const PLACEMENT = { top: "bottom", bottom: "top", leading: "right", trailing: "left" } as const;
/** The research room's popover height, for its line clamp: the window less the safe area (phone) or 89 (pad). */
const maxHeight = (device: "phone" | "pad", h: number) => (device === "phone" ? h - 62 - 34 : h - 89);

export function PresentationFixture() {
  const params = useSearchParams();
  const initial = useMemo<PresentationScene>(() => {
    const raw = params.get("scene");
    return raw ? JSON.parse(raw) : { kind: "alert", title: "Delete Item?", message: "This action can't be undone.", buttons: [{ title: "Delete", role: "destructive" }, { title: "Cancel", role: "cancel" }], backdrop: "aurora" };
  }, [params]);
  const [scene, setScene] = useState(initial);
  const [version, setVersion] = useState(0);
  const [open, setOpen] = useState(!!initial.open);
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__setPresentationScene = (next: PresentationScene) => {
      setOpen(false);
      setScene(next);
      setVersion((v) => v + 1);
      if (next.open) setOpen(true);
    };
    w.__presentationOpen = setOpen;
  }, []);
  return <Scene key={version} scene={scene} open={open} setOpen={setOpen} />;
}

function Scene({ scene, open, setOpen }: { scene: PresentationScene; open: boolean; setOpen: (open: boolean) => void }) {
  const device = scene.device ?? "phone";
  const [W, H] = SIZES[device];
  const [buttonWidth, buttonHeight] = [69, device === "pad" ? 35 : 34.67];
  const src = scene.source ?? { x: 121, y: 400, w: 160, h: 44, title: "Show" };
  const rect = scene.sourceRect
    ? { x: scene.sourceRect[0], y: scene.sourceRect[1], width: scene.sourceRect[2], height: scene.sourceRect[3] }
    : { x: (src.x ?? 0) + ((src.w ?? 160) - buttonWidth) / 2, y: (src.y ?? 0) + ((src.h ?? 44) - buttonHeight) / 2, width: buttonWidth, height: buttonHeight };
  const dark = scene.scheme === "dark";
  const page = dark ? "#000" : "#f2f2f7";
  const backdrop = !scene.backdrop ? page : scene.backdrop.startsWith("#") ? scene.backdrop : `url(/backdrops/${scene.backdrop}.png) 0 0 / ${scene.backdrop.startsWith("padsin") ? "1032px 1376px" : "402px 874px"} no-repeat ${dark ? "#000" : "#fff"}`;
  const act = (title: string) => () => {
    const w = window as unknown as { __presentationActs?: string[] };
    (w.__presentationActs ??= []).push(title);
  };
  const actions = (scene.buttons ?? []).map((b) => ({ label: b.title, role: b.role, onAction: act(b.title) }));
  const onOpenChange = (next: boolean) => setOpen(next);
  const text = (scene.content ?? "Hello from a popover") + "\nAnother line of content".repeat(scene.lines ?? 0);
  return (
    <GlassProvider scheme={dark ? "dark" : "light"} tintAmount={scene.tintAmount} idiom={device} fallback={fallbackMode()}>
      <div style={{ position: "fixed", left: 0, top: 0, width: W, height: H, background: backdrop, overflow: "hidden", colorScheme: dark ? "dark" : "light", fontFamily: "Inter, sans-serif" }}>
        <div data-source style={{ position: "absolute", left: rect.x, top: rect.y }}>
          <Button variant="glass" onClick={() => setOpen(true)}>
            {src.title ?? "Show"}
          </Button>
        </div>
        {scene.kind === "dialog" ? (
          <ConfirmationDialog title={scene.title ?? ""} titleVisibility={scene.titleVisibility ?? "visible"} message={scene.message} actions={actions} anchor={rect} open={open} onOpenChange={onOpenChange} />
        ) : scene.kind === "popover" ? (
          <Popover anchor={rect} placement={scene.arrow ? PLACEMENT[scene.arrow] : undefined} compactAdaptation={scene.compact === "sheet" || scene.compact === "automatic" ? "sheet" : "popover"} open={open} onOpenChange={onOpenChange}>
            <div style={{ boxSizing: "border-box", maxWidth: "100%", padding: 16, font: "400 17px/20.667px Inter, sans-serif", whiteSpace: "pre-line", display: "-webkit-box", WebkitBoxOrient: "vertical", overflow: "hidden", WebkitLineClamp: scene.lines ? Math.floor((maxHeight(device, H) - 32) / 20.667) : 1 }}>{text}</div>
          </Popover>
        ) : (
          <Alert title={scene.title ?? ""} message={scene.message} actions={actions} textField={scene.field ? { placeholder: scene.field } : undefined} open={open} onOpenChange={onOpenChange} />
        )}
      </div>
    </GlassProvider>
  );
}
