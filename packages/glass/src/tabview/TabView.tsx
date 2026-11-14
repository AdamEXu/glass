"use client";

import {
  Children,
  type CSSProperties,
  Fragment,
  isValidElement,
  memo,
  type ReactElement,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useGlassSettings, useIdiom } from "../internal/settings";
import { type NavigationHost, NavigationHostContext } from "../navigation/host";
import { TabFontContext, useResolvedFontFamily } from "./font";
import { DEFAULT_ICONS, TabIconsContext, type TabViewIcons } from "./icons";
import { useScrollMinimize } from "./Minimize";
import { MoreList, MorePushed } from "./MorePage";
import { PadTabBar } from "./PadBars";
import type { Insets } from "./padLayout";
import { padMode } from "./padLayout";
import { useEnvInsets } from "./safeArea";
import { TabA11yContext } from "./a11y";
import { MORE_VALUE, TabBar } from "./TabBar";

export type TabValue = string | number;

export type TabProps<T extends TabValue = TabValue> = {
  value: T;
  label: string;
  /** Drawn 24 px square in `currentColor`. */
  icon: ReactNode;
  /** A count or short text; 0 and "" hide it. */
  badge?: number | string;
  role?: "search";
  customizationId?: string;
  /** `disabled`: a bare sidebar row and a dimmed bar item; `reorderable`: no checkmark, it cannot be hidden. */
  customizationBehavior?: TabCustomizationBehavior;
  /** `sidebarOnly` never goes to the bar; `optional` starts off the bar and keeps its capsule in a sidebar-only section. */
  placement?: "automatic" | "pinned" | "sidebarOnly" | "optional";
  /** `hidden`: starts off the bar, in the sidebar, and can be dragged onto it. */
  defaultVisibility?: "automatic" | "hidden";
  sidebarItem?: TabSidebarItem;
  children?: ReactNode;
};

export type TabCustomizationBehavior = "automatic" | "reorderable" | "disabled";

export type TabSidebarItem = {
  /** Shows a delete control in Edit mode; called once the row has gone. */
  onDelete?: () => void;
  /** An image URL drawn as is, in place of `icon`. */
  thumbnail?: string;
  /** Long labels wrap to two lines and the row grows. */
  wraps?: boolean;
  locked?: boolean;
  /** No reorder control. */
  fixedInSection?: boolean;
};

export function Tab<T extends TabValue>(props: TabProps<T>): ReactNode {
  void props;
  return null;
}

export type TabSectionProps = {
  label: string;
  customizationId?: string;
  /** `sidebarOnly`: the section is not one item in the bar; its tabs can go there alone. */
  placement?: "automatic" | "sidebarOnly";
  children?: ReactNode;
};

export function TabSection(props: TabSectionProps): ReactNode {
  void props;
  return null;
}

export type TabViewStyle = "automatic" | "sidebarAdaptable" | "tabBarOnly";
export type TabBarMinimizeBehavior = "automatic" | "onScrollDown" | "onScrollUp" | "never";
export type TabViewIdiom = "auto" | "phone" | "pad" | "duo";
export type TabBarPlacement = "automatic" | "sidebar" | "tabBar";
export type TabViewInsets = { top: number; left: number; bottom: number; right: number };

export type TabViewProps<T extends TabValue> = {
  value?: T;
  defaultValue?: T;
  onValueChange?: (value: T) => void;
  /** `sidebarAdaptable`: wide pad windows show a sidebar and the top bar a sidebar toggle. */
  variant?: TabViewStyle;
  /** Phone only: minimize the bar into the selected tab's circle while the content scrolls. */
  minimizeBehavior?: TabBarMinimizeBehavior;
  /** Phone only: glass above the bar (a now-playing row), which moves beside the minimized bar. */
  accessory?: ReactNode;
  /** Default: the provider's idiom. `duo`: the foldable layouts (a vertical strip, or a floating sidebar with `placement="sidebar"`). */
  idiom?: TabViewIdiom;
  /** Duo only, with `variant="sidebarAdaptable"`: `sidebar` floats a sidebar on the inner screen. */
  placement?: TabBarPlacement;
  /** Pad: the sidebar's Edit button and holding a top-bar item to customize the bar. */
  customizable?: boolean;
  /** Pad: the selected sidebar row drawn as with keyboard focus (blue, the default) or without (gray). */
  sidebarFocused?: boolean;
  /** Overrides `env(safe-area-inset-*)`, per side. Pad and Duo bars keep at least the iOS window margins (10, or 24 on Duo). */
  safeAreaInsets?: Partial<TabViewInsets>;
  /** Glyphs the pad bars draw, as 24-unit SVG content in `currentColor` (Lucide geometry by default). */
  icons?: Partial<TabViewIcons>;
  className?: string;
  style?: CSSProperties;
  "aria-label"?: string;
  children: ReactNode;
};

export type TabItem = {
  value: TabValue;
  title: string;
  icon: ReactNode;
  badge?: number | string;
  role?: "search";
  customizationId?: string;
  customizationBehavior?: TabCustomizationBehavior;
  tabPlacement?: TabProps["placement"];
  defaultVisibility?: TabProps["defaultVisibility"];
  sidebarItem?: TabSidebarItem;
  content: ReactNode;
  section?: string;
  sectionPlacement?: TabSectionProps["placement"];
};

function collectTabs(children: ReactNode, section?: string, sectionPlacement?: TabSectionProps["placement"]): TabItem[] {
  const tabs: TabItem[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    if (child.type === Tab) {
      const { children: content, label, placement, ...rest } = (child as ReactElement<TabProps>).props;
      tabs.push({ ...rest, title: label, tabPlacement: placement, content, section, sectionPlacement });
    } else if (child.type === Fragment) {
      tabs.push(...collectTabs((child as ReactElement<{ children?: ReactNode }>).props.children, section, sectionPlacement));
    } else if (child.type === TabSection) {
      const props = (child as ReactElement<TabSectionProps>).props;
      tabs.push(...collectTabs(props.children, props.label, props.placement));
    }
  });
  return tabs;
}

/** The iOS window margins a page without a status bar keeps (pt). */
const REST: Record<"phone" | "pad" | "duo", TabViewInsets> = {
  phone: { top: 16, left: 0, bottom: 0, right: 0 },
  pad: { top: 10, left: 0, bottom: 10, right: 0 },
  duo: { top: 24, left: 0, bottom: 0, right: 0 },
};
/** The More list's measured layout is for this top inset (the iPhone's status bar and island). */
const MORE_TOP = 62;
const DUO_INNER_WIDTH = 600;

export function TabView<T extends TabValue>({
  value,
  defaultValue,
  onValueChange,
  variant = "automatic",
  minimizeBehavior = "automatic",
  accessory,
  idiom: idiomProp = "auto",
  placement = "automatic",
  customizable = false,
  sidebarFocused,
  safeAreaInsets,
  icons,
  className,
  style,
  "aria-label": ariaLabel,
  children,
}: TabViewProps<T>) {
  const tabs = collectTabs(children);
  const providerIdiom = useIdiom();
  const idiom = idiomProp === "auto" ? providerIdiom : idiomProp;
  const root = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const size = useSize(root);
  const fontProbe = useRef<HTMLSpanElement>(null);
  const family = useResolvedFontFamily(fontProbe);
  const allIcons = useMemo(() => ({ ...DEFAULT_ICONS, ...icons }), [icons]);
  const [uncontrolled, setUncontrolled] = useState<TabValue | undefined>(defaultValue);
  const selection = value !== undefined ? value : uncontrolled;
  const select = useCallback(
    (next: TabValue) => {
      if (value === undefined) setUncontrolled(next);
      onValueChange?.(next as T);
    },
    [value, onValueChange],
  );
  const [minimized, setMinimized] = useScrollMinimize(content, idiom === "phone" ? minimizeBehavior : "never");
  const { scheme } = useGlassSettings();
  const selected = tabs.find((tab) => tab.value === selection) ?? tabs[0];
  const [moreList, setMoreList] = useState(false);
  const phoneBar = idiom === "phone";
  const overflow = phoneBar && tabs.length > 5 ? tabs.slice(4) : [];
  const pushed = overflow.length > 0 && selected !== undefined && tabs.indexOf(selected) >= 4;
  const showMoreList = overflow.length > 0 && moreList;
  const env = useEnvInsets();
  const rest = REST[idiom];
  const safe: Insets = {
    top: safeAreaInsets?.top ?? Math.max(rest.top, env.top),
    left: safeAreaInsets?.left ?? Math.max(rest.left, env.left),
    bottom: safeAreaInsets?.bottom ?? Math.max(rest.bottom, env.bottom),
    right: safeAreaInsets?.right ?? Math.max(rest.right, env.right),
  };
  const moreShift = safe.top - MORE_TOP;
  const pageContent = showMoreList ? (
    <MoreList
      tabs={overflow}
      scheme={scheme}
      shift={moreShift}
      onPick={(picked) => {
        setMoreList(false);
        select(picked);
      }}
    />
  ) : pushed ? (
    <MorePushed scheme={scheme} shift={moreShift} onBack={() => setMoreList(true)}>
      {selected?.content}
    </MorePushed>
  ) : null;
  // A tab keeps its view once shown (its scroll and state); hidden ones run no filters or layout.
  const [visited, setVisited] = useState<ReadonlySet<TabValue>>(new Set());
  if (selected && !pageContent && !visited.has(selected.value)) setVisited(new Set(visited).add(selected.value));
  const pages = overflow.length ? null : tabs.filter((tab) => visited.has(tab.value) || tab === selected);
  // iOS swaps the page in one frame ~25 ms after the lift, first show or not, so a tab's first show must not be when it is built.
  const unbuilt = pages ? tabs.find((tab) => !visited.has(tab.value) && tab !== selected)?.value : undefined;
  const preparing = usePreparedTab(content, unbuilt, (next) => setVisited((last) => new Set(last).add(next)));
  const layout = idiom === "phone" && size && size.height < size.width ? "inline" : "stacked";
  const duoSidebar = idiom === "duo" && size !== null && size.width >= DUO_INNER_WIDTH && variant === "sidebarAdaptable" && placement === "sidebar";
  const duoVertical = idiom === "duo" && size !== null && !duoSidebar && (size.width < DUO_INNER_WIDTH || size.width > size.height);

  const navTabBar = !size || duoSidebar || duoVertical ? undefined : idiom === "pad" && padMode(size, variant) !== "compact" ? "top" : "bottom";
  const navHost = useMemo<NavigationHost>(() => ({ tabBar: navTabBar }), [navTabBar]);

  const baseId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const a11y = useMemo(
    () => ({
      tabId: (tab: TabValue) => `${baseId}-tab-${String(tab).replace(/[^a-zA-Z0-9_-]/g, "_")}`,
      panelId: (tab: TabValue) => `${baseId}-panel-${String(tab).replace(/[^a-zA-Z0-9_-]/g, "_")}`,
      label: ariaLabel,
    }),
    [baseId, ariaLabel],
  );

  const bar = !size ? null : duoSidebar ? (
    <PadTabBar
      tabs={tabs}
      selection={selected?.value}
      onSelect={select}
      style={variant}
      width={size.width}
      height={size.height}
      safeArea={{ top: safe.top, left: 0, bottom: 0, right: 0, ...safeAreaInsets }}
      customizable={customizable}
      content={content}
      forceSidebar
    />
  ) : idiom === "pad" && padMode(size, variant) !== "compact" ? (
    <PadTabBar
      tabs={tabs}
      selection={selected?.value}
      onSelect={select}
      style={variant}
      width={size.width}
      height={size.height}
      safeArea={safe}
      content={content}
      customizable={customizable}
      sidebarFocus={sidebarFocused}
    />
  ) : (
    <TabBar
      tabs={tabs}
      selection={selected?.value}
      onSelect={(next) => {
        if (next === MORE_VALUE) return setMoreList(true);
        setMoreList(false);
        select(next);
      }}
      moreActive={showMoreList || pushed}
      layout={duoVertical ? "vertical" : layout}
      width={size.width}
      height={size.height}
      padSafeBottom={idiom === "pad" ? safe.bottom : undefined}
      minimized={layout === "stacked" && minimized}
      onExpand={() => setMinimized(false)}
      accessory={idiom === "phone" && layout === "stacked" ? accessory : undefined}
    />
  );

  return (
    <div ref={root} className={`tab-view${className ? ` ${className}` : ""}`} data-scheme={scheme} style={style}>
      <span ref={fontProbe} className="tab-view__font" aria-hidden="true" />
      <TabFontContext.Provider value={family}>
        <TabIconsContext.Provider value={allIcons}>
          <TabA11yContext.Provider value={a11y}>
            <div ref={content} className="tab-view__content">
              <NavigationHostContext.Provider value={navHost}>
                {pages
                  ? pages.map((tab) => (
                      <TabPage
                        key={tab.value}
                        id={a11y.panelId(tab.value)}
                        labelledBy={a11y.tabId(tab.value)}
                        hidden={tab !== selected}
                        preparing={tab !== selected && tab.value === preparing}
                        content={tab.content}
                      />
                    ))
                  : pageContent ?? (
                      <div className="tab-view__page" role="tabpanel" id={selected ? a11y.panelId(selected.value) : undefined} aria-labelledby={selected ? a11y.tabId(selected.value) : undefined}>
                        {selected?.content}
                      </div>
                    )}
              </NavigationHostContext.Provider>
            </div>
            {bar}
          </TabA11yContext.Provider>
        </TabIconsContext.Provider>
      </TabFontContext.Provider>
    </div>
  );
}

/** Hidden pages do not re-render when the selection changes, if the owner's `content` elements are stable. */
const TabPage = memo(function TabPage({ id, labelledBy, hidden, preparing, content }: { id: string; labelledBy: string; hidden: boolean; preparing: boolean; content: ReactNode }) {
  return (
    <div
      className="tab-view__page"
      role="tabpanel"
      id={id}
      aria-labelledby={labelledBy}
      data-tab-hidden={hidden ? "" : undefined}
      data-tab-preparing={preparing ? "" : undefined}
      inert={hidden}
    >
      {content}
    </div>
  );
});

const PREPARE = { delay: 800, idleTimeout: 1000, poll: 100, limit: 3000 };

const idle = (callback: () => void, timeout: number) =>
  typeof requestIdleCallback === "function" ? requestIdleCallback(callback, { timeout }) : (setTimeout(callback, 1) as unknown as number);
const cancelIdle = (handle: number) => (typeof cancelIdleCallback === "function" ? cancelIdleCallback(handle) : clearTimeout(handle));

/**
 * Builds `next` (a tab not shown yet) when the page is idle, laid out but invisible until its glass has its maps (a page under
 * `content-visibility: hidden` gets no sizes), then hides it like any other tab.
 */
function usePreparedTab(content: RefObject<HTMLElement | null>, next: TabValue | undefined, build: (value: TabValue) => void) {
  const [preparing, setPreparing] = useState<TabValue | undefined>(undefined);
  const latest = useRef(build);
  useLayoutEffect(() => {
    latest.current = build;
  });
  useEffect(() => {
    if (next === undefined || preparing !== undefined) return;
    let handle = 0;
    const timer = setTimeout(() => {
      handle = idle(() => {
        latest.current(next);
        setPreparing(next);
      }, PREPARE.idleTimeout);
    }, PREPARE.delay);
    return () => {
      clearTimeout(timer);
      cancelIdle(handle);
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

function useSize(ref: RefObject<HTMLElement | null>) {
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
