"use client";

import { GlassProvider, NavigationLink, NavigationPage, NavigationStack, ToolbarItem, ToolbarItemGroup, ToolbarSpacer, type ToolbarPlacement } from "@adamexu/glass";
import * as Icons from "lucide-react";
import { useSearchParams } from "next/navigation";
import { type ComponentType, type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import "./fonts-woff2.css";
import { fallbackMode } from "./forceFallback";

/** The research navigation fixture's scene, from `?scene=` or `window.__setNavigationScene(scene)`. */
type Item = { kind?: string; placement?: string; title?: string; icon?: string; style?: string; tint?: string; disabled?: number; shared?: number; role?: "close" | "confirm"; items?: Item[] };
type Page = { title?: string; subtitle?: string; mode?: string; edge?: string; edgeHidden?: number; hidesBack?: number; backdrop?: string; content?: string; count?: number; palette?: string[]; bandHeight?: number; image?: string; search?: string; items?: Item[] };
export type NavigationScene = { scheme?: "light" | "dark"; path?: number; device?: "phone" | "padFull"; pages?: Page[] };

const PLACEMENT: Record<string, ToolbarPlacement> = { topBarLeading: "leading", topBarTrailing: "trailing", principal: "principal", bottomBar: "bottom", status: "status" };

export const iconOf = (name?: string, size?: number): ReactNode => {
  if (!name) return undefined;
  const key = name
    .split("-")
    .map((p) => p[0].toUpperCase() + p.slice(1))
    .join("");
  const I = (Icons as unknown as Record<string, ComponentType<{ size?: number | string }>>)[key];
  return I ? <I size={size} /> : undefined;
};

const PALETTE = ["#FF3B30", "#FF9500", "#FFCC00", "#34C759", "#00C7BE", "#32ADE6", "#007AFF", "#5856D6", "#AF52DE", "#FF2D55", "#000000", "#FFFFFF"];

const ROW = { position: "relative", display: "flex", alignItems: "center", gap: 12, boxSizing: "border-box", width: "100%", height: 72, padding: "0 16px", fontFamily: "Inter, sans-serif" } as const;

function NavigationRow({ row, secondary }: { row: number; secondary: string }) {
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

const log = (what: string) => {
  const w = window as unknown as { __navigationActions?: string[] };
  (w.__navigationActions ??= []).push(what);
};

function tool(item: Item, index: number): ReactNode {
  const key = `${item.kind ?? "button"}-${index}`;
  const placement = item.placement ? PLACEMENT[item.placement] : undefined;
  if (item.kind === "spacer") return <ToolbarSpacer key={key} placement={placement} />;
  if (item.kind === "fixedSpacer") return <ToolbarSpacer key={key} variant="fixed" placement={placement} />;
  if (item.kind === "group") return <ToolbarItemGroup key={key} placement={placement}>{(item.items ?? []).map(tool)}</ToolbarItemGroup>;
  return (
    <ToolbarItem
      key={key}
      placement={placement}
      label={item.title}
      icon={iconOf(item.icon)}
      role={item.role}
      tint={item.tint}
      disabled={!!item.disabled}
      prominent={item.style === "prominent" || item.style === "glassProminent" || undefined}
      sharedBackground={item.shared === 0 ? false : undefined}
      onClick={() => log(item.title ?? item.icon ?? "")}
    />
  );
}

export function NavigationFixture() {
  const params = useSearchParams();
  const [scene, setScene] = useState<NavigationScene>(() => JSON.parse(params.get("scene") ?? '{"pages":[{"title":"Title","mode":"large"}]}'));
  const [path, setPath] = useState<number[]>(() => Array.from({ length: scene.path ?? 0 }, (_, i) => i));
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__setNavigationScene = (next: NavigationScene) => {
      setScene(next);
      setPath(Array.from({ length: next.path ?? 0 }, (_, i) => i));
      setVersion((v) => v + 1);
    };
    w.__setNavigationPath = (depth: number) => setPath(Array.from({ length: depth }, (_, i) => i));
    w.__navigationScroll = (y: number) => {
      for (const s of document.querySelectorAll(".glass-nav-page__scroller")) s.scrollTop = y;
    };
  }, []);
  const scheme = scene.scheme ?? "light";
  const pageOf = useCallback(
    (index: number) => {
      const pages = scene.pages ?? [{}];
      const p = pages[Math.min(index, pages.length - 1)];
      const secondary = scheme === "dark" ? "rgba(235, 235, 245, 0.6)" : "rgba(60, 60, 67, 0.6)";
      const count = p.count ?? 40;
      const palette = p.palette ?? PALETTE;
      return (
        <NavigationPage
          title={p.title ?? "Title"}
          subtitle={p.subtitle}
          titleDisplayMode={(p.mode as never) ?? "automatic"}
          scrollEdgeEffect={p.edgeHidden ? "hidden" : ((p.edge as never) ?? "automatic")}
          hideBackButton={!!p.hidesBack}
          searchable={!!p.search}
          background={p.backdrop?.startsWith("#") ? p.backdrop : undefined}
          toolbar={<>{(p.items ?? []).map(tool)}</>}
        >
          {p.content === "bands"
            ? Array.from({ length: count }, (_, i) => <div key={i} style={{ height: p.bandHeight ?? 40, background: palette[i % palette.length] }} />)
            : p.content === "image"
              ? Array.from({ length: count }, (_, i) => <img key={i} alt="" src={`/backdrops/${p.image ?? "aurora"}.png`} style={{ display: "block", width: 402 }} />)
              : p.content === "plain"
                ? null
                : Array.from({ length: count }, (_, i) => (
                    <NavigationLink key={i} value={index} style={ROW}>
                      <NavigationRow row={i} secondary={secondary} />
                    </NavigationLink>
                  ))}
        </NavigationPage>
      );
    },
    [scene, scheme],
  );
  const root = useMemo(() => pageOf(0), [pageOf]);
  const destination = useCallback((value: number) => pageOf(value + 1), [pageOf]);
  return (
    <main data-scheme={scheme} style={{ position: "fixed", inset: 0, colorScheme: scheme, background: scheme === "dark" ? "#000" : "#fff" }}>
      <GlassProvider scheme={scheme} idiom={scene.device === "padFull" ? "pad" : "phone"} fallback={fallbackMode()}>
        <NavigationStack key={version} destination={destination} path={path} onPathChange={setPath}>
          {root}
        </NavigationStack>
      </GlassProvider>
    </main>
  );
}
