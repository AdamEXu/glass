"use client";

import { ContextMenu, GlassProvider, Menu, MenuCheckboxItem, MenuGroup, MenuItem, MenuPicker, MenuRadioGroup, MenuRadioItem, MenuSection, MenuSeparator, Submenu } from "@adamexu/glass";
import { Bell, Copy, Ellipsis, Funnel, Heart, Inbox, Music, Pencil, Share, Star, Sun, Trash2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { fallbackMode } from "./forceFallback";
import "./fonts-woff2.css";

/** The research menu fixture's scene, from `?scene=` or `window.__setMenuScene(scene)`. */
export type MenuItemSpec = { kind?: string; title?: string; subtitle?: string; icon?: string; role?: "destructive" | "cancel"; disabled?: number; on?: number; size?: "small" | "medium"; inline?: number; items?: MenuItemSpec[] };
export type MenuSceneSpec = {
  scheme?: "light" | "dark";
  backdrop?: string;
  kind?: string;
  device?: "phone" | "pad";
  source?: { x?: number; y?: number; w?: number; h?: number; title?: string };
  sourceRect?: [number, number, number, number];
  order?: "automatic" | "fixed" | "priority";
  selection?: string;
  preview?: number;
  shift?: [number, number];
  items?: MenuItemSpec[];
  open?: number;
};

const SIZES = { phone: [402, 874], pad: [1032, 1376] } as const;
const ICONS: Record<string, typeof Copy> = { copy: Copy, share: Share, heart: Heart, star: Star, pencil: Pencil, "trash-2": Trash2, ellipsis: Ellipsis, funnel: Funnel, bell: Bell, music: Music, inbox: Inbox, sun: Sun };
const icon = (name?: string): ReactNode => {
  const I = name ? ICONS[name] : null;
  return I ? <I size={20} aria-hidden /> : undefined;
};

function act(title: string) {
  const w = window as unknown as { __menuActs?: string[] };
  (w.__menuActs ??= []).push(title);
}

function items(list: MenuItemSpec[] = []): ReactNode {
  return list.map((item, i) => {
    const title = item.title ?? "";
    switch (item.kind) {
      case "divider":
        return <MenuSeparator key={i} />;
      case "section":
        return (
          <MenuSection key={i} title={item.title}>
            {items(item.items)}
          </MenuSection>
        );
      case "menu":
        return (
          <Submenu key={i} label={title} icon={icon(item.icon)} disabled={!!item.disabled}>
            {items(item.items)}
          </Submenu>
        );
      case "group":
        return (
          <MenuGroup key={i} size={item.size ?? "medium"}>
            {items(item.items)}
          </MenuGroup>
        );
      case "picker": {
        const on = item.items?.find((o) => o.on)?.title ?? "";
        const radios = (
          <MenuRadioGroup value={on} onValueChange={act}>
            {(item.items ?? []).map((o, k) => (
              <MenuRadioItem key={k} value={o.title ?? ""}>
                {o.title ?? ""}
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        );
        return item.inline ? (
          <MenuSection key={i}>{radios}</MenuSection>
        ) : (
          <Submenu key={i} label={title} icon={icon(item.icon)}>
            {radios}
          </Submenu>
        );
      }
      case "toggle":
        return (
          <MenuCheckboxItem key={i} checked={!!item.on} onCheckedChange={() => act(title)} icon={icon(item.icon)} disabled={!!item.disabled}>
            {title}
          </MenuCheckboxItem>
        );
      default:
        return (
          <MenuItem key={i} subtitle={item.subtitle} icon={icon(item.icon)} role={item.role === "destructive" ? "destructive" : undefined} disabled={!!item.disabled} onSelect={() => act(title)}>
            {title}
          </MenuItem>
        );
    }
  });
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
    (window as unknown as { __setMenuScene?: (scene: MenuSceneSpec) => void }).__setMenuScene = (next) => {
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
  const [shiftX, shiftY] = scene.shift ?? [0, 0];
  const backdrop = !scene.backdrop ? page : scene.backdrop.startsWith("#") ? scene.backdrop : `url(/backdrops/${scene.backdrop}.png) ${shiftX}px ${shiftY}px / ${scene.backdrop.startsWith("padsin") ? "1032px 1376px" : "402px 874px"} no-repeat ${dark ? "#000" : "#fff"}`;
  const [flavor, setFlavor] = useState(scene.selection ?? scene.items?.[0]?.title ?? "");
  const options = useMemo(() => (scene.items ?? []).map((i) => ({ value: i.title ?? "", label: i.title ?? "" })), [scene.items]);
  const kind = scene.kind ?? "menu";
  const box = { position: "absolute", left: rect[0], top: rect[1], width: rect[2], height: rect[3], display: "flex", justifyContent: "center", alignItems: "center" } as const;
  return (
    <GlassProvider scheme={dark ? "dark" : "light"} idiom={device} fallback={fallbackMode()}>
      <div style={{ position: "fixed", left: 0, top: 0, width: W, height: H, background: backdrop, overflow: "hidden", colorScheme: dark ? "dark" : "light" }}>
        {kind === "picker" ? (
          <div data-source="" style={box}>
            <MenuPicker options={options} value={flavor} onValueChange={setFlavor} aria-label="Flavor" />
          </div>
        ) : kind === "context" ? (
          <div data-source="" style={{ position: "absolute", left: (src.x ?? 121) + shiftX, top: (src.y ?? 400) + shiftY }}>
            <ContextMenu menu={items(scene.items)} preview={scene.preview ? <div style={{ width: 240, height: 160, borderRadius: 16, background: "rgb(51, 102, 230)", color: "#fff", font: "400 17px Inter, sans-serif", display: "flex", alignItems: "center", justifyContent: "center" }}>Preview</div> : undefined}>
              <div style={{ width: src.w ?? 160, height: src.h ?? 44, borderRadius: 16, background: "rgb(230, 77, 77)", color: "#fff", font: "400 17px Inter, sans-serif", display: "flex", alignItems: "center", justifyContent: "center" }}>{src.title ?? "Show"}</div>
            </ContextMenu>
          </div>
        ) : (
          <div data-source="" style={box}>
            <Menu label={src.title ?? "Show"} order={scene.order} defaultOpen={!!scene.open}>
              {items(scene.items)}
            </Menu>
          </div>
        )}
      </div>
    </GlassProvider>
  );
}
