"use client";

import * as Icons from "lucide-react";
import { useSearchParams } from "next/navigation";
import { type ComponentType, useCallback, useEffect, useMemo, useState } from "react";
import { GlassProvider } from "@adamexu/glass";
import { duoMetrics, padMetrics, PHONE } from "@adamexu/glass";
import { NavigationStackLink as NavigationLink, NavigationPage, NavigationStack, ToolbarItem, ToolbarItemGroup, ToolbarSpacer } from "@adamexu/glass";

/** Web side of GlassDemo's navigation fixture (NavigationFixture.swift): the same JSON scene, from `?scene=` or `window.__setNavigationScene(scene)`. */
type Item = { kind?: string; placement?: string; title?: string; icon?: string; style?: string; tint?: string; disabled?: number; shared?: number; items?: Item[] };
type Page = { title?: string; subtitle?: string; mode?: string; edge?: string; edgeHidden?: number; hidesBack?: number; backdrop?: string; content?: string; count?: number; palette?: string[]; bandHeight?: number; image?: string; search?: string; items?: Item[] };
export type NavigationSceneSpec = { scheme?: "light" | "dark"; path?: number; device?: "phone" | "padFull" | "padWindow" | "duoOuter" | "duoLandscape" | "duoPortrait"; pages?: Page[] };

const METRICS = { phone: PHONE, padFull: padMetrics(true), padWindow: padMetrics(false), duoOuter: duoMetrics("outer"), duoLandscape: duoMetrics("innerLandscape"), duoPortrait: duoMetrics("innerPortrait") };

declare global {
  interface Window {
    __setNavigationScene?: (scene: NavigationSceneSpec) => void;
    __setNavigationPath?: (depth: number) => void;
    __navigationActions?: string[];
    __navigationScroll?: (y: number) => void;
  }
}

const iconOf = (name?: string) => {
  if (!name) return undefined;
  const key = name.split("-").map((p) => p[0].toUpperCase() + p.slice(1)).join("");
  return (Icons as unknown as Record<string, ComponentType<{ size?: number | string }>>)[key];
};

const PALETTE = ["#FF3B30", "#FF9500", "#FFCC00", "#34C759", "#00C7BE", "#32ADE6", "#007AFF", "#5856D6", "#AF52DE", "#FF2D55", "#000000", "#FFFFFF"];

/** SwiftUI's `NavigationRow` in the fixture. */
export function NavigationRow({ row, secondary }: { row: number; secondary: string }) {
  return (
    <>
      <span style={{ width: 48, height: 48, borderRadius: 10, background: PALETTE[row % PALETTE.length], flex: "none" }} />
      <span style={{ display: "grid", gap: 2 }}>
        <span style={{ fontSize: 17, fontWeight: 500, lineHeight: "20px" }}>Row {row + 1}</span>
        <span style={{ fontSize: 13, fontWeight: 400, lineHeight: "16px", color: secondary, transform: "translateY(0.33px)" }}>The quick brown fox jumps</span>
      </span>
    </>
  );
}

function tool(item: Item, index: number) {
  const key = `${item.kind ?? "button"}-${index}`;
  const placement = item.placement as never;
  if (item.kind === "spacer") return <ToolbarSpacer key={key} placement={placement} />;
  if (item.kind === "fixedSpacer") return <ToolbarSpacer key={key} sizing="fixed" placement={placement} />;
  if (item.kind === "group") return <ToolbarItemGroup key={key} placement={placement}>{(item.items ?? []).map(tool)}</ToolbarItemGroup>;
  return (
    <ToolbarItem
      key={key}
      placement={placement}
      title={item.title}
      icon={iconOf(item.icon) as never}
      tint={item.tint}
      disabled={!!item.disabled}
      prominent={item.style === "prominent" || item.style === "glassProminent"}
      sharedBackground={item.shared === 0 ? false : undefined}
      onAction={() => (window.__navigationActions ??= []).push(item.title ?? item.icon ?? "")}
    />
  );
}

export function NavigationFixture() {
  const params = useSearchParams();
  const [scene, setScene] = useState<NavigationSceneSpec>(() => JSON.parse(params.get("scene") ?? '{"pages":[{"title":"Title","mode":"large"}]}'));
  const [path, setPath] = useState<number[]>(() => Array.from({ length: scene.path ?? 0 }, (_, i) => i));
  const [version, setVersion] = useState(0);
  useEffect(() => {
    window.__setNavigationScene = (next) => {
      setScene(next);
      setPath(Array.from({ length: next.path ?? 0 }, (_, i) => i));
      setVersion((v) => v + 1);
    };
    window.__setNavigationPath = (depth) => setPath(Array.from({ length: depth }, (_, i) => i));
    window.__navigationScroll = (y) => {
      for (const s of document.querySelectorAll(".nav-page__scroller")) s.scrollTop = y;
    };
  }, []);
  const scheme = scene.scheme ?? "light";
  const pageOf = useCallback(
    (index: number) => {
      const pages = scene.pages ?? [{}];
      const p = pages[Math.min(index, pages.length - 1)];
      const secondary = scheme === "dark" ? "rgba(235, 235, 245, 0.6)" : "rgba(60, 60, 67, 0.6)";
      const count = p.count ?? 40;
      return (
        <NavigationPage
          title={p.title ?? "Title"}
          subtitle={p.subtitle}
          titleDisplayMode={(p.mode as never) ?? "automatic"}
          scrollEdgeEffectStyle={(p.edge as never) ?? "automatic"}
          scrollEdgeEffectHidden={!!p.edgeHidden}
          backButtonHidden={!!p.hidesBack}
          searchable={!!p.search}
          background={p.backdrop?.startsWith("#") ? p.backdrop : undefined}
          toolbar={<>{(p.items ?? []).map(tool)}</>}
        >
          {p.content === "bands"
            ? Array.from({ length: count }, (_, i) => <div key={i} style={{ height: p.bandHeight ?? 40, background: (p.palette ?? PALETTE)[i % (p.palette ?? PALETTE).length] }} />)
            : p.content === "image"
              ? Array.from({ length: count }, (_, i) => <img key={i} alt="" src={`/backdrops/${p.image ?? "aurora"}.png`} style={{ display: "block", width: 402 }} />)
              : p.content === "plain"
                ? null
                : Array.from({ length: count }, (_, i) => (
                    <NavigationLink key={i} value={index}>
                      <NavigationRow row={i} secondary={secondary} />
                    </NavigationLink>
                  ))}
        </NavigationPage>
      );
    },
    [scene, scheme],
  );
  const root = useMemo(() => pageOf(0), [pageOf]);
  const destination = useCallback((value: never) => pageOf((value as number) + 1), [pageOf]);
  return (
    <main data-scheme={scheme} style={{ position: "fixed", inset: 0, colorScheme: scheme, background: scheme === "dark" ? "#000" : "#fff" }}>
      <GlassProvider scheme={scheme}>
        <NavigationStack key={version} metrics={METRICS[scene.device ?? "phone"]} root={root} destination={destination} path={path} onPathChange={(next) => setPath(next as number[])} />
      </GlassProvider>
    </main>
  );
}
