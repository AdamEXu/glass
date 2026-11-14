"use client";

import { Bell, Copy, Ellipsis, Funnel, Heart, Inbox, Music, Pencil, Share, Star, Sun, Trash2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { GlassProvider } from "@adamexu/glass";
import { Form, Section, LabeledContent } from "@adamexu/glass";
import { ContextMenu, Menu, MenuPicker, type MenuNode } from "@adamexu/glass";
import { duoMetrics, type Metrics, padMetrics, PHONE } from "@adamexu/glass";
import { NavigationPage, NavigationStack, ToolbarItem } from "@adamexu/glass";
import { PresentationRoot } from "@adamexu/glass";
import type { Idiom } from "@adamexu/glass";

/** Web side of GlassDemo's menu fixture (MenuFixture.swift): the same JSON scene, from `?scene=` or `window.__setMenuScene(scene)`. `sourceRect`: where the sim's button really was. */
export type MenuItemSpec = { kind?: string; title?: string; subtitle?: string; icon?: string; role?: "destructive" | "cancel"; disabled?: number; on?: number; size?: "small" | "medium"; inline?: number; items?: MenuItemSpec[] };
export type MenuSceneSpec = {
  scheme?: "light" | "dark";
  backdrop?: string;
  kind?: string;
  device?: Idiom;
  source?: { x?: number; y?: number; w?: number; h?: number; title?: string };
  sourceRect?: [number, number, number, number];
  order?: "automatic" | "fixed" | "priority";
  selection?: string;
  preview?: number;
  shift?: [number, number];
  items?: MenuItemSpec[];
  open?: number;
};

declare global {
  interface Window {
    __setMenuScene?: (scene: MenuSceneSpec) => void;
    __menuActs?: string[];
    __menuOpen?: number[];
  }
}

const metricsOf = (device: Idiom): Metrics => (device === "phone" ? PHONE : device === "pad" ? padMetrics(true) : device === "duoOuter" ? duoMetrics("outer") : duoMetrics("innerLandscape"));
const SIZES: Record<Idiom, [number, number]> = { phone: [402, 874], pad: [1032, 1376], duoOuter: [466, 678], duoInner: [951, 669] };
const ICONS: Record<string, typeof Copy> = { copy: Copy, share: Share, heart: Heart, star: Star, pencil: Pencil, "trash-2": Trash2, ellipsis: Ellipsis, funnel: Funnel, bell: Bell, music: Music, inbox: Inbox, sun: Sun };
const icon = (name?: string): ReactNode => {
  const I = name ? ICONS[name] : null;
  return I ? <I size={20} aria-hidden /> : undefined;
};

function toNodes(items: MenuItemSpec[] = []): MenuNode[] {
  return items.map((item): MenuNode => {
    switch (item.kind) {
      case "divider":
        return { kind: "divider" };
      case "section":
        return { kind: "section", title: item.title, items: toNodes(item.items) };
      case "menu":
        return { kind: "menu", title: item.title ?? "", icon: icon(item.icon), disabled: !!item.disabled, items: toNodes(item.items) };
      case "group":
        return { kind: "group", size: item.size ?? "medium", items: toNodes(item.items) };
      case "picker":
        return item.inline
          ? { kind: "section", items: (item.items ?? []).map((o) => ({ kind: "button", title: o.title ?? "", checkable: true, checked: !!o.on, action: () => act(o.title ?? "") })) }
          : { kind: "menu", title: item.title ?? "", icon: icon(item.icon), items: (item.items ?? []).map((o) => ({ kind: "button", title: o.title ?? "", checkable: true, checked: !!o.on, action: () => act(o.title ?? "") })) };
      case "toggle":
        return { kind: "button", title: item.title ?? "", icon: icon(item.icon), checkable: true, checked: !!item.on, disabled: !!item.disabled, action: () => act(item.title ?? "") };
      default:
        return { kind: "button", title: item.title ?? "", subtitle: item.subtitle, icon: icon(item.icon), role: item.role, disabled: !!item.disabled, action: () => act(item.title ?? "") };
    }
  });
}
function act(title: string) {
  (window.__menuActs ??= []).push(title);
}

export function MenuFixture() {
  const params = useSearchParams();
  const initial = useMemo<MenuSceneSpec>(() => {
    const raw = params.get("scene");
    return raw ? JSON.parse(raw) : { kind: "menu", backdrop: "aurora", source: { x: 121, y: 400, w: 160, h: 44, title: "Show" }, items: [{ title: "Copy", icon: "copy" }, { title: "Share", icon: "share" }, { title: "Favorite", icon: "heart" }] };
  }, [params]);
  const [scene, setScene] = useState(initial);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    window.__setMenuScene = (next) => {
      setScene(next);
      setVersion((v) => v + 1);
    };
  }, []);
  return <Scene key={version} scene={scene} />;
}

function Scene({ scene }: { scene: MenuSceneSpec }) {
  const device = scene.device ?? "phone";
  const [W, H] = SIZES[device];
  const src = scene.source ?? { x: 121, y: 400, w: 160, h: 44, title: "Show" };
  const [bw, bh] = [69, device === "pad" ? 35 : 34.67];
  const rect = scene.sourceRect ?? [(src.x ?? 0) + ((src.w ?? 160) - bw) / 2 + (scene.shift?.[0] ?? 0), (src.y ?? 0) + ((src.h ?? 44) - bh) / 2 + (scene.shift?.[1] ?? 0), bw, bh];
  const dark = scene.scheme === "dark";
  const page = dark ? "#000" : "#f2f2f7";
  // On the Duo the sim's whole fixture lies off the numbers, its backdrop with it: `shift` says by how much.
  const [shiftX, shiftY] = scene.shift ?? [0, 0];
  const backdrop = !scene.backdrop ? page : scene.backdrop.startsWith("#") ? scene.backdrop : `url(/backdrops/${scene.backdrop}.png) ${shiftX}px ${shiftY}px / ${scene.backdrop.startsWith("padsin") ? "1032px 1376px" : "402px 874px"} no-repeat ${dark ? "#000" : "#fff"}`;
  const nodes = useMemo(() => toNodes(scene.items), [scene.items]);
  const flavor = useState(scene.selection ?? scene.items?.[0]?.title ?? "");
  const options = useMemo(() => (scene.items ?? []).map((i) => ({ value: i.title ?? "", title: i.title ?? "" })), [scene.items]);
  const kind = scene.kind ?? "menu";
  return (
    <GlassProvider scheme={dark ? "dark" : "light"}>
      <PresentationRoot idiom={device} window={{ x: 0, y: 0, width: W, height: H }}>
        <div style={{ position: "fixed", left: 0, top: 0, width: W, height: H, background: backdrop, overflow: "hidden", colorScheme: dark ? "dark" : "light" }}>
          {kind === "toolbar" || kind === "overflow" ? (
            <NavigationStack
              metrics={metricsOf(device)}
              root={
                <NavigationPage
                  title={src.title ?? "Title"}
                  titleDisplayMode="inline"
                  toolbar={
                    kind === "toolbar" ? (
                      <ToolbarItem title="More" icon={Ellipsis} menu={nodes} />
                    ) : (
                      (scene.items ?? []).map((item) => <ToolbarItem key={item.title} title={item.title} icon={ICONS[item.icon ?? "star"] ?? Star} onAction={() => act(item.title ?? "")} />)
                    )
                  }
                >
                  <div style={{ height: 1400, background: backdrop }} />
                </NavigationPage>
              }
            />
          ) : kind === "list" ? (
            <NavigationStack
              metrics={metricsOf(device)}
              root={
                <NavigationPage title={src.title ?? "Controls"}>
                  <Form>
                    <Section header="Menu">
                      <Menu buttonStyle="none" label={<span style={{ color: dark ? "rgb(0, 145, 255)" : "rgb(0, 136, 255)" }}>Options</span>} items={nodes} />
                      <LabeledContent title="Menu Picker">
                        <MenuPicker options={options} selection={flavor[0]} onChange={flavor[1]} aria-label="Menu Picker" />
                      </LabeledContent>
                    </Section>
                  </Form>
                </NavigationPage>
              }
            />
          ) : kind === "picker" ? (
            <div data-source style={{ position: "absolute", left: rect[0], top: rect[1], width: rect[2], height: rect[3], display: "flex", justifyContent: "center", alignItems: "center" }}>
              <MenuPicker options={options} selection={flavor[0]} onChange={flavor[1]} aria-label="Flavor" />
            </div>
          ) : kind === "context" ? (
            <div data-source style={{ position: "absolute", left: (src.x ?? 121) + shiftX, top: (src.y ?? 400) + shiftY }}>
              <ContextMenu items={nodes} preview={scene.preview ? <div style={{ width: 240, height: 160, borderRadius: 16, background: "rgb(51, 102, 230)", color: "#fff", font: "400 17px Inter, sans-serif", display: "flex", alignItems: "center", justifyContent: "center" }}>Preview</div> : undefined}>
                <div style={{ width: src.w ?? 160, height: src.h ?? 44, borderRadius: 16, background: "rgb(230, 77, 77)", color: "#fff", font: "400 17px Inter, sans-serif", display: "flex", alignItems: "center", justifyContent: "center" }}>{src.title ?? "Show"}</div>
              </ContextMenu>
            </div>
          ) : (
            <div data-source style={{ position: "absolute", left: rect[0], top: rect[1], width: rect[2], height: rect[3], display: "flex", justifyContent: "center", alignItems: "center" }}>
              <Menu label={src.title ?? "Show"} items={nodes} order={scene.order} defaultOpen={!!scene.open} />
            </div>
          )}
        </div>
      </PresentationRoot>
    </GlassProvider>
  );
}
