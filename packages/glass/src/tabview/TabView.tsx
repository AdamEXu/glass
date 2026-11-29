"use client";

import {
  Children,
  type CSSProperties,
  Fragment,
  isValidElement,
  memo,
  type ReactElement,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useGlassSettings } from "../GlassProvider";
import { PadTabBar } from "./PadBars";
import type { Insets } from "./padLayout";
import { padMode } from "./padLayout";
import { useScrollMinimize } from "./Minimize";
import { safeInsets } from "../system/safeArea";
import { MoreList, MorePushed } from "./MorePage";
import { MORE_VALUE, TabBar } from "./TabBar";
import "./tabview.css";

/** SwiftUI `Tab`. Its `children` is the tab's content. */
export type TabProps<V extends string | number = string | number> = {
  value: V;
  title: string;
  /** A 24pt icon, e.g. a Lucide icon. Drawn in `currentColor`. */
  icon: ReactNode;
  /** `.badge(_:)`: a count or short text. 0 and empty hide it. */
  badge?: number | string;
  /** `Tab(role: .search)`. */
  role?: "search";
  /** `.customizationID(_:)`. */
  customizationId?: string;
  /** `.customizationBehavior(_:for:)`: `disabled` is a bare row and a dimmed bar item, `reorderable` drops the checkmark (it can't be hidden). */
  customizationBehavior?: TabCustomizationBehavior;
  /**
   * `.tabPlacement(_:)`. `sidebarOnly` never goes to the bar; it and `pinned` lose their capsule if they can't be hidden either.
   * `optional` is UIKit's `UITab.Placement` (SwiftUI has none): off the bar at first, and it keeps its capsule in a sidebar-only section, as Photos' rows do.
   */
  tabPlacement?: "automatic" | "pinned" | "sidebarOnly" | "optional";
  /** `.defaultVisibility(.hidden, for: .tabBar)`: starts off the bar, in the sidebar, and can be dragged onto it. */
  defaultVisibility?: "automatic" | "hidden";
  /** What UIKit's `UITabSidebarItem` adds in its sidebar row (Photos does; SwiftUI has no modifier for these). */
  sidebarItem?: TabSidebarItem;
  children?: ReactNode;
};

export type TabCustomizationBehavior = "automatic" | "reorderable" | "disabled";

export type TabSidebarItem = {
  /** `UICellAccessory.delete(displayed: .whenEditing)`: the red minus. Called once the row has gone. */
  onDelete?: () => void;
  /** The row's image, drawn as is (`UITab.image`, original rendering), in place of `icon`. */
  thumbnail?: string;
  /** `textProperties.numberOfLines = 2`: long titles wrap and the row grows. */
  wraps?: boolean;
  /** A `.customView` accessory: the lock. */
  locked?: boolean;
  /** No reorder control (Photos' All Albums, first in its section). */
  fixedInSection?: boolean;
};

/** SwiftUI `Tab`: declares one tab. Rendered by `TabView`. */
export function Tab(props: TabProps): ReactNode {
  void props;
  return null;
}

export type TabSectionProps = {
  title: string;
  /** `.customizationID(_:)`. */
  customizationId?: string;
  /** `.tabPlacement(.sidebarOnly)`: the section isn't one item in the bar; its tabs can go there alone. */
  tabPlacement?: "automatic" | "sidebarOnly";
  children?: ReactNode;
};

/** SwiftUI `TabSection`: groups tabs under a header in the sidebar. */
export function TabSection(props: TabSectionProps): ReactNode {
  void props;
  return null;
}

export type TabViewStyle = "automatic" | "sidebarAdaptable" | "tabBarOnly";
export type TabBarMinimizeBehavior = "automatic" | "onScrollDown" | "onScrollUp" | "never";

/**
 * The device the tab view runs on. SwiftUI reads these from the trait
 * collection; on the web the page says what it is emulating. Size comes from
 * the TabView's own box. `auto` (the default): a resizable browser window is
 * an iPad window, so the TabView lays out as iPadOS does for a window that
 * size (the bottom bar under 668 pt wide, the top bar or sidebar above).
 */
export type TabViewIdiom = "auto" | "phone" | "pad" | "duo";
/** `.defaultTabBarPlacement(_:)` (iPhone Duo). */
export type TabBarPlacement = "automatic" | "sidebar" | "tabBar";

export type TabViewProps<V extends string | number> = {
  selection: V;
  onSelectionChange?: (value: V) => void;
  /** `.tabViewStyle(_:)`. */
  tabViewStyle?: TabViewStyle;
  /** `.tabBarMinimizeBehavior(_:)`. */
  minimizeBehavior?: TabBarMinimizeBehavior;
  /** `.tabViewBottomAccessory { }`. */
  bottomAccessory?: ReactNode;
  /** `.defaultTabBarPlacement(_:)`: on the iPhone Duo's inner screen, `.sidebar` (with `.sidebarAdaptable`) floats a sidebar. */
  defaultTabBarPlacement?: TabBarPlacement;
  idiom?: TabViewIdiom;
  /**
   * The window's safe-area insets (pt), which UIKit gives the TabView. iPad
   * full screen: 32 top (status bar), 20 bottom (home indicator); a window
   * that does not fill the screen: 10 and 10. Defaults to full screen.
   */
  safeAreaInsets?: Partial<Insets>;
  /**
   * For comparisons with iOS only: the iPad top bar's cell widths as UIKit
   * laid them out (it sizes cells with SF; these replace the Inter-derived ones).
   */
  debugCellWidths?: number[];
  /**
   * `.tabViewCustomization($customization)`: the sidebar's Edit button and
   * holding a top-bar cell to customize. Off by default, as in SwiftUI.
   */
  customization?: boolean;
  /** For comparisons with iOS only: start an iPad sidebar in Edit mode (`.tabViewCustomization`). */
  debugEditing?: boolean;
  /** The selected sidebar row as with focus (blue, the default) or without (gray). */
  sidebarFocus?: boolean;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
};

export type TabItem = Omit<TabProps, "children"> & { content: ReactNode; section?: string; sectionPlacement?: TabSectionProps["tabPlacement"] };

/** Flattens `Tab`s and `TabSection`s, in order. */
function collectTabs(children: ReactNode, section?: string, sectionPlacement?: TabSectionProps["tabPlacement"]): TabItem[] {
  const tabs: TabItem[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    if (child.type === Tab) {
      const { children: content, ...rest } = (child as ReactElement<TabProps>).props;
      tabs.push({ ...rest, content, section, sectionPlacement });
    } else if (child.type === Fragment) {
      tabs.push(...collectTabs((child as ReactElement<{ children?: ReactNode }>).props.children, section, sectionPlacement));
    } else if (child.type === TabSection) {
      const props = (child as ReactElement<TabSectionProps>).props;
      tabs.push(...collectTabs(props.children, props.title, props.tabPlacement));
    }
  });
  return tabs;
}

/**
 * Replica of SwiftUI `TabView` with Liquid Glass bars. The selected tab's
 * content fills the view; the tab bar floats over it.
 */
const padFullScreen = (): Insets => {
  const { top, bottom, leading, trailing } = safeInsets("pad");
  return { top, left: leading, bottom, right: trailing };
};
/** The iPhone Duo's inner screen is 669 pt across its short side (outer: 466). */
const DUO_INNER_WIDTH = 600;

export function TabView<V extends string | number>({
  selection,
  onSelectionChange,
  tabViewStyle = "automatic",
  minimizeBehavior = "automatic",
  bottomAccessory,
  defaultTabBarPlacement = "automatic",
  idiom: idiomProp = "auto",
  safeAreaInsets,
  debugCellWidths,
  customization = false,
  debugEditing,
  sidebarFocus,
  className,
  style,
  children,
}: TabViewProps<V>) {
  const tabs = useMemo(() => collectTabs(children), [children]);
  const idiom = idiomProp === "auto" ? "pad" : idiomProp;
  const root = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const size = useSize(root);
  // iPhone (portrait) only: an iPad keeps its bars.
  const [minimized, setMinimized] = useScrollMinimize(content, idiom === "phone" ? minimizeBehavior : "never");
  const { scheme } = useGlassSettings();
  const selected = tabs.find((tab) => tab.value === selection) ?? tabs[0];
  // iPhone's More (6+ tabs): its list is showing (`more` true), or a tab past the fourth is selected (pushed from it).
  const [moreList, setMoreList] = useState(false);
  const phoneBar = idiom === "phone";
  const overflow = phoneBar && tabs.length > 5 ? tabs.slice(4) : [];
  const pushed = overflow.length > 0 && selected !== undefined && tabs.indexOf(selected) >= 4;
  const showMoreList = overflow.length > 0 && moreList;
  const pageContent = showMoreList ? (
    <MoreList
      tabs={overflow}
      scheme={scheme}
      onPick={(value) => {
        setMoreList(false);
        onSelectionChange?.(value as V);
      }}
    />
  ) : pushed ? (
    <MorePushed scheme={scheme} onBack={() => setMoreList(true)}>
      {selected?.content}
    </MorePushed>
  ) : null;
  // SwiftUI keeps a tab's view alive once it's been shown: its scroll, path and state. The others' filters and layout don't run.
  const [visited, setVisited] = useState<ReadonlySet<string | number>>(new Set());
  if (selected && !pageContent && !visited.has(selected.value)) setVisited(new Set(visited).add(selected.value));
  const pages = overflow.length ? null : tabs.filter((tab) => visited.has(tab.value) || tab === selected);
  // iOS swaps the page in one frame ~25 ms after the lift, every device, first show or not (tools/tabswitch), so a tab's first show mustn't be when it's built.
  const unbuilt = pages ? tabs.find((tab) => !visited.has(tab.value) && tab !== selected)?.value : undefined;
  const preparing = usePreparedTab(content, unbuilt, (value) => setVisited((last) => new Set(last).add(value)));
  // iPhone: a compact-height window (landscape) lays items inline.
  const layout = idiom === "phone" && size && size.height < size.width ? "inline" : "stacked";
  // iPhone Duo: the outer screen (compact width) and the inner one in landscape stack their bars in a
  // vertical column at the trailing edge; the inner screen floats a sidebar when one is asked for.
  const duoSidebar = idiom === "duo" && size !== null && size.width >= DUO_INNER_WIDTH && tabViewStyle === "sidebarAdaptable" && defaultTabBarPlacement === "sidebar";
  const duoVertical = idiom === "duo" && size !== null && !duoSidebar && (size.width < DUO_INNER_WIDTH || size.width > size.height);
  const safe: Insets = { ...padFullScreen(), ...safeAreaInsets };

  return (
    <div ref={root} className={`tab-view${className ? ` ${className}` : ""}`} data-scheme={scheme} style={style}>
      <div ref={content} className="tab-view__content">
        {pages ? (
          pages.map((tab) => <TabPage key={tab.value} hidden={tab !== selected} preparing={tab !== selected && tab.value === preparing} content={tab.content} />)
        ) : (
          pageContent ?? selected?.content
        )}
      </div>
      {size && duoSidebar ? (
        <PadTabBar
          tabs={tabs}
          selection={selected?.value}
          onSelect={(value) => onSelectionChange?.(value as V)}
          style={tabViewStyle}
          width={size.width}
          height={size.height}
          // The Duo's sidebar navigation bar is 48 pt tall from 24 down (DUO_SIDEBAR): rows from 81.
          safeArea={{ top: safeInsets("duoInnerLandscape").top, left: 0, bottom: 0, right: 0, ...safeAreaInsets }}
          customizable={customization}
          content={content}
          forceSidebar
        />
      ) : size && idiom === "pad" && padMode(size, tabViewStyle) !== "compact" ? (
        <PadTabBar
          tabs={tabs}
          selection={selected?.value}
          onSelect={(value) => onSelectionChange?.(value as V)}
          style={tabViewStyle}
          width={size.width}
          height={size.height}
          safeArea={safe}
          cellWidths={debugCellWidths}
          content={content}
          customizable={customization || debugEditing}
          debugEditing={debugEditing}
          sidebarFocus={sidebarFocus}
        />
      ) : size ? (
        <TabBar
          tabs={tabs}
          selection={selected?.value}
          onSelect={(value) => {
            // More (6+ tabs on iPhone): its list; any other tab leaves it.
            if (value === MORE_VALUE) return setMoreList(true);
            setMoreList(false);
            onSelectionChange?.(value as V);
          }}
          moreActive={showMoreList || pushed}
          layout={duoVertical ? "vertical" : layout}
          width={size.width}
          height={size.height}
          padSafeBottom={idiom === "pad" ? safe.bottom : undefined}
          minimized={layout === "stacked" && minimized}
          onExpand={() => setMinimized(false)}
          accessory={idiom === "phone" && layout === "stacked" ? bottomAccessory : undefined}
        />
      ) : null}
    </div>
  );
}

/** A page. Hidden ones don't re-render when the selection changes, if the owner's `content` elements are stable. */
const TabPage = memo(function TabPage({ hidden, preparing, content }: { hidden: boolean; preparing: boolean; content: ReactNode }) {
  return (
    <div className="tab-view__page" data-tab-hidden={hidden ? "" : undefined} data-tab-preparing={preparing ? "" : undefined} inert={hidden}>
      {content}
    </div>
  );
});

const PREPARE = { delay: 800, idleTimeout: 1000, poll: 100, limit: 3000 };

// Safari has no requestIdleCallback.
const hasIdle = typeof requestIdleCallback === "function";
const whenIdle = (run: () => void, timeout: number) => (hasIdle ? requestIdleCallback(run, { timeout }) : window.setTimeout(run, 1));
const cancelIdle = (id: number) => (hasIdle ? cancelIdleCallback(id) : window.clearTimeout(id));

/**
 * Builds `next` (a tab not shown yet) when the page is idle, laid out but invisible until its glass has its maps (a page under `content-visibility: hidden` gets
 * no sizes), then under `content-visibility: hidden` like any other hidden tab. Returns the tab being prepared. `?noprepare`: off, for A/B.
 */
function usePreparedTab<V extends string | number>(content: React.RefObject<HTMLElement | null>, next: V | undefined, build: (value: V) => void) {
  const [preparing, setPreparing] = useState<V | undefined>(undefined);
  const latest = useRef(build);
  useLayoutEffect(() => {
    latest.current = build;
  });
  useEffect(() => {
    if (next === undefined || preparing !== undefined || new URLSearchParams(window.location.search).has("noprepare")) return;
    let idle = 0;
    const timer = setTimeout(() => {
      idle = whenIdle(() => {
        latest.current(next);
        setPreparing(next);
      }, PREPARE.idleTimeout);
    }, PREPARE.delay);
    return () => {
      clearTimeout(timer);
      cancelIdle(idle);
    };
  }, [next, preparing]);
  useEffect(() => {
    if (preparing === undefined) return;
    const start = performance.now();
    let timer = 0;
    const check = () => {
      const glass = content.current?.querySelectorAll<HTMLElement>("[data-tab-preparing] .glass-effect:not(.glass-effect--member), [data-tab-preparing] .glass-container") ?? [];
      if (performance.now() - start > PREPARE.limit || [...glass].every((el) => el.dataset.ready === "true")) setPreparing(undefined);
      else timer = window.setTimeout(check, PREPARE.poll);
    };
    timer = window.setTimeout(check, PREPARE.poll);
    return () => clearTimeout(timer);
  }, [preparing, content]);
  return preparing;
}

function useSize(ref: React.RefObject<HTMLElement | null>) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize((last) => (last && last.width === width && last.height === height ? last : { width, height }));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}
