"use client";

import {
  Children,
  type ComponentType,
  createContext,
  type CSSProperties,
  Fragment,
  isValidElement,
  memo,
  type MouseEvent,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ChevronLeft, Ellipsis, Search } from "lucide-react";
import { MenuAnchor, type MenuNode } from "../menu/Menu";
import { GlassEffect } from "../GlassEffect";
import { GlassEffectContainer } from "../GlassEffectContainer";
import { useGlassSettings } from "../GlassProvider";
import { COLORS, rgb } from "../button/metrics";
import { curveOf, progress } from "../container/motion";
import { EdgeEffect, type EdgeStyle } from "./EdgeEffect";
import {
  type BarGroup,
  type BarItem,
  DIM,
  ICON_IN,
  ICON_OUT,
  type Idiom,
  LARGE_OUT,
  layoutBar,
  layoutBottom,
  lookup,
  type Metrics,
  MORPH_DELAY,
  MORPH_SPRING,
  MORPH_SWELL,
  PARALLAX,
  PHONE,
  type Placement,
  slideLeft,
  TITLE_BLUR,
  TITLE_IN,
  TITLE_RISE,
} from "./metrics";
import "./navigation.css";

type IconComponent = ComponentType<{ size?: number | string; strokeWidth?: number | string; "aria-hidden"?: boolean }>;

export type TitleDisplayMode = "automatic" | "inline" | "large";
export type ScrollEdgeEffectStyle = "automatic" | "soft" | "hard";

/** SwiftUI `ToolbarItem(placement:) { Button(...) }`. */
export function ToolbarItem(_props: {
  placement?: Placement;
  /** The Button's title (its accessibility label when it has an icon). */
  title?: string;
  icon?: IconComponent;
  onAction?: () => void;
  disabled?: boolean;
  /** SwiftUI `.tint(_:)`. */
  tint?: string;
  /** `.buttonStyle(.borderedProminent)`. */
  prominent?: boolean;
  /** `.sharedBackgroundVisibility(.hidden)`. */
  sharedBackground?: boolean;
  /** Stable across pages: a kept item moves with the morph instead of crossfading. Default: its title. */
  id?: string;
  /** SwiftUI `Menu` in the item: a touch opens this menu, from the whole capsule. */
  menu?: MenuNode[];
}) {
  return null;
}
/** SwiftUI `ToolbarItemGroup(placement:)`. */
export function ToolbarItemGroup(_props: { placement?: Placement; children?: ReactNode }) {
  return null;
}
/** SwiftUI `ToolbarSpacer(.flexible / .fixed, placement:)`. */
export function ToolbarSpacer(_props: { sizing?: "flexible" | "fixed"; placement?: Placement }) {
  return null;
}

/** SwiftUI `NavigationLink(value:)`: a press pushes the value on release. */
export function NavigationLink({ value, children, style, className }: { value: unknown; children?: ReactNode; style?: CSSProperties; className?: string }) {
  const nav = useContext(NavContext);
  return (
    <button type="button" className={`nav-row${className ? ` ${className}` : ""}`} style={style} onClick={() => nav?.push(value)}>
      {children}
    </button>
  );
}

/** What a page's content tells the page: the color behind it (a List's grouped background is what the edge effect fades to). */
type PageApi = { setBackground: (color: string | null) => void; idiom: Idiom; width: number; trailingInset: number };
const PageContext = createContext<PageApi | null>(null);
/** The NavigationPage this is in, if any: a List uses its scroll view and sets its background. */
export const useNavigationPage = () => useContext(PageContext);

/** A view inside a NavigationStack: its `.navigationTitle`, `.toolbar` and how its bars sit over it. */
export type NavigationPageProps = {
  /** `.navigationTitle`. */
  title?: string;
  /** `.navigationSubtitle`. */
  subtitle?: string;
  /** `.navigationBarTitleDisplayMode`. */
  titleDisplayMode?: TitleDisplayMode;
  /** `.scrollEdgeEffectStyle(_:for:)`. */
  scrollEdgeEffectStyle?: ScrollEdgeEffectStyle;
  /** `.scrollEdgeEffectHidden`. */
  scrollEdgeEffectHidden?: boolean;
  /** `.toolbar { ... }`: ToolbarItem, ToolbarItemGroup, ToolbarSpacer. */
  toolbar?: ReactNode;
  /** `.searchable`: where the field goes (the field itself comes with the search component: here, its place and look). */
  searchable?: boolean;
  /** `.navigationBarBackButtonHidden`. */
  backButtonHidden?: boolean;
  /** Behind the content: a color, default the system background. */
  background?: string;
  /** Behind the content, under `background`'s place: fixed while the content scrolls. */
  backdrop?: ReactNode;
  children?: ReactNode;
};

/** A page of a NavigationStack (`.navigationTitle`, `.toolbar`... on a view in SwiftUI). */
export function NavigationPage(_props: NavigationPageProps) {
  return null;
}

type NavApi = { push: (value: unknown) => void; pop: () => void; path: unknown[] };
const NavContext = createContext<NavApi | null>(null);
/** SwiftUI's `@Environment(\.dismiss)` and path access. */
export const useNavigation = () => useContext(NavContext);

export type NavigationStackProps = {
  /** The root view: a NavigationPage. */
  root: ReactElement<NavigationPageProps>;
  /** `.navigationDestination(for:)`: the page of a value. */
  destination?: (value: never) => ReactElement<NavigationPageProps>;
  /** SwiftUI's `path`: controlled if given. */
  path?: unknown[];
  onPathChange?: (path: unknown[]) => void;
  idiom?: Idiom;
  /** Bar metrics of this window (default the idiom's). */
  metrics?: Metrics;
  /** Under a TabView's bar: at the `top` (iPad) a root page's title goes and content scrolls under with no edge effect; a pushed page has its inline title in a row below the tabs, and the effect. */
  tabBar?: "top" | "bottom";
  /** An app that swaps the system font (GlassDemo's real tabs) has its inline title this much off the fixtures'. */
  inlineTitleOffset?: number;
  /** The back button's glyph: the app's appearance sets one (the fixtures: Lucide's); `SystemBackChevron` is what a stock app has. */
  backIcon?: IconComponent;
  className?: string;
  style?: CSSProperties;
};

type Entry = {
  key: number;
  page: ReactElement<NavigationPageProps>;
};

type Tool = BarItem & { menu?: MenuNode[]; title?: string; icon?: IconComponent; onAction?: () => void; disabled?: boolean; tint?: string };

/** Inter is in (before: the first render, as on the server, has nothing measured). */
let measuring = false;

const textWidth = (() => {
  let ctx: CanvasRenderingContext2D | null = null;
  const widths = new Map<string, number>();
  return (text: string, font: string) => {
    if (!measuring) return 0;
    const key = `${font}\0${text}`;
    const cached = widths.get(key);
    if (cached !== undefined) return cached;
    ctx ??= document.createElement("canvas").getContext("2d");
    ctx!.font = font;
    // SwiftUI's labels are as wide as their ceil to the device's pixels (3x).
    const width = Math.ceil(ctx!.measureText(text).width * 3) / 3;
    widths.set(key, width);
    return width;
  };
})();

const toolsOfPage = (p: NavigationPageProps, m: Metrics): Tool[] => [
  ...toolsOf(p.toolbar),
  ...(p.searchable ? [{ id: "__search", placement: m.searchPlacement, kind: "button" as const, title: "Search", icon: Search, hasIcon: true, search: m.searchWidth }] : []),
];

function toolsOf(toolbar: ReactNode): Tool[] {
  const out: Tool[] = [];
  const walk = (node: ReactNode, placement?: Placement) => {
    Children.forEach(node, (child) => {
      if (!isValidElement(child)) return;
      const props = child.props as Record<string, unknown>;
      if (child.type === Fragment) return walk(props.children as ReactNode, placement);
      const where = (props.placement as Placement | undefined) ?? placement ?? "topBarTrailing";
      if (child.type === ToolbarItemGroup) return walk(props.children as ReactNode, where);
      if (child.type === ToolbarSpacer) {
        out.push({ id: `spacer-${out.length}`, placement: where, kind: props.sizing === "fixed" ? "fixedSpacer" : "spacer" });
        return;
      }
      if (child.type !== ToolbarItem) return;
      const title = props.title as string | undefined;
      const icon = props.icon as IconComponent | undefined;
      out.push({
        id: (props.id as string | undefined) ?? title ?? `item-${out.length}`,
        placement: where,
        kind: "button",
        title,
        icon,
        hasIcon: !!icon,
        titleWidth: !icon && title ? textWidth(title, "500 17px Inter") : 0,
        prominent: !!props.prominent,
        bare: props.sharedBackground === false || where === "principal",
        onAction: props.onAction as (() => void) | undefined,
        disabled: !!props.disabled,
        tint: props.tint as string | undefined,
        menu: props.menu as MenuNode[] | undefined,
      });
    });
  };
  walk(toolbar);
  return out;
}

/** A bar item's ink on glass (peaks read off the sim: the glass's vibrancy keeps it off pure black). */
const PRIMARY_INK = { light: "rgb(14, 14, 14)", dark: "rgb(252, 252, 252)" };
const DISABLED_INK = { light: "rgba(0, 0, 0, 0.316)", dark: "rgba(255, 255, 255, 0.24)" };

/**
 * How far off a bar button a release still acts: a box of its own, not the 70 pt of a Button (iOS 27.2, tools/stretch/navscan.py, on the app's touch log; the same wherever the finger
 * came down, and back in it acts). From an icon's 38 pt target or a title's slot: sideways 26 pt (a lone icon 34, a title 23), and up and down to 41 pt from its center (a lone icon 50).
 */
const barReach = (icon: boolean, lone: boolean) => ({ x: icon ? (lone ? 34 : 26) : 23, y: icon && lone ? 50 : 41 });
/** On an iPad the same bar's press ends once the finger has gone this far from where it came down, for good: the touch is cancelled (tools/stretch/padbar.py; in the top band that drags a window). */
const PAD_BAR_TRAVEL = 10;
/** A bar button's box when the press began (it swells and leans under the finger), where it began, and whether it has been cancelled. */
const pressedAt = new WeakMap<HTMLElement, { box: DOMRect; x: number; y: number; gone: boolean }>();
const pageDims = new WeakMap<HTMLElement, HTMLElement | null>();
/** What a TabView's bar at the bottom of a phone takes off a page's scroll view (the sim's last row ends 20 above this). */
const TAB_BAR_INSET = 83;
const PAD_BOTTOM_INSET = 20;
/** UIScrollView's indicator (sim, real tab): 3 wide, 3 in from the edge, inside the insets; black .35 on a light page. How long it lingers is the system's usual, not measured. */
const INDICATOR = { inset: 3, minLength: 36, hold: 450, fade: 220 };
/** A page pushed under an iPad's top tabs (full window, real tab): its title's row and where its bar ends. */
const PUSHED_TITLE_TOP = 97.67;
const PUSHED_BAR_BOTTOM = 139;
/** The safe top those two were measured at. */
const PAD_SAFE_TOP = 32;
/** An icon button's width in a capsule. */
const ICON_TARGET = 38;

type BarsProps = {
  backIcon?: IconComponent;
  tools: Tool[];
  toTools: Tool[] | null;
  morph: number | null;
  depth: number;
  metrics: Metrics;
  size: { width: number; height: number };
  scheme: "light" | "dark";
  onBack: () => void;
  backTitle?: string;
  title?: string;
  backHidden?: boolean;
};

type MorphControl = RefObject<(value: number | null) => void>;

/**
 * Replica of SwiftUI's `NavigationStack` in iOS 27.2: a bar of glass over the page's scrolling content, large titles that scroll away and hand over to an inline one,
 * the scroll edge effect, push and pop, swipe back.
 */
export function NavigationStack({ root, destination, path: controlled, onPathChange, idiom = "phone", metrics, tabBar, backIcon, inlineTitleOffset = 0, className, style }: NavigationStackProps) {
  const { scheme } = useGlassSettings();
  const m = metrics ?? PHONE;
  const [ownPath, setOwnPath] = useState<unknown[]>([]);
  const path = controlled ?? ownPath;
  const setPath = useCallback(
    (next: unknown[]) => {
      if (!controlled) setOwnPath(next);
      onPathChange?.(next);
    },
    [controlled, onPathChange],
  );
  const stack = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 402, height: 874 });
  // Its bars come with its real size: laid out first at the default, their glass would morph across to where it belongs, on every first show (and a sheet waits for that).
  const [measured, setMeasured] = useState(false);
  useLayoutEffect(() => {
    const el = stack.current!;
    const update = () => setSize((s) => (s.width === el.clientWidth && s.height === el.clientHeight ? s : { width: el.clientWidth, height: el.clientHeight }));
    update();
    setMeasured(true);
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const [fontEpoch, setFontsReady] = useState(0);
  // The bars' layout hangs on text widths: re-laid out once Inter is in.
  useEffect(() => {
    void Promise.all(["500 17px Inter", "600 17px Inter", "700 34px Inter", "400 13px Inter"].map((font) => document.fonts.load(font))).then(() => {
      measuring = true;
      setFontsReady(1);
    });
  }, []);

  // Pages stay mounted down the stack (their scroll stays); the top two draw.
  const entries = useRef<Entry[]>([]);
  // (By depth: a path of the same length keeps its pages' identity.)
  const wanted: Entry[] = useMemo(() => {
    const elements = [root, ...path.map((v) => (destination as (value: unknown) => ReactElement<NavigationPageProps>)(v))];
    return elements.map((page, key) => ({ key, page }));
  }, [root, path, destination]);

  /** Pages drawn: leaving ones stay until they've slid out. */
  const [leaving, setLeaving] = useState<Entry[]>([]);
  const elements = useRef(new Map<number, HTMLElement>());
  const registerPage = useCallback((key: number, el: HTMLElement | null) => {
    if (el) elements.current.set(key, el);
    else elements.current.delete(key);
  }, []);
  const transition = useRef({ frame: 0 });
  /** A page is sliding: the one beneath the top is drawn too. */
  const [sliding, setSliding] = useState(false);
  const [barDepth, setBarDepth] = useState(path.length);

  const place = useCallback(
    (over: Entry | undefined, under: Entry | undefined, r: number) => {
      const W = stack.current?.clientWidth ?? 402;
      const a = over && elements.current.get(over.key);
      const b = under && elements.current.get(under.key);
      if (a) a.style.transform = r ? `translate3d(${W * r}px,0,0)` : "";
      if (b) {
        b.style.transform = r < 1 ? `translate3d(${-PARALLAX * W * (1 - r)}px,0,0)` : "";
        let dim = pageDims.get(b);
        if (dim === undefined) {
          dim = b.querySelector<HTMLElement>(":scope > .nav-page__dim");
          pageDims.set(b, dim);
        }
        if (dim) dim.style.opacity = String(DIM[scheme] * (1 - r));
      }
    },
    [scheme],
  );

  const settle = useCallback((over: Entry | undefined, under: Entry | undefined, from: number, to: number, done: () => void) => {
    cancelAnimationFrame(transition.current.frame);
    // From the first frame it can be seen in, whatever mounting it took.
    let start = 0;
    const a = over && elements.current.get(over.key);
    if (a) a.dataset.moving = "true";
    const tick = (now: number) => {
      start ||= now;
      const left = slideLeft(now - start);
      const r = to + (from - to) * left;
      place(over, under, r);
      if (left > 0.0008) transition.current.frame = requestAnimationFrame(tick);
      else {
        place(over, under, to);
        if (a) delete a.dataset.moving;
        done();
      }
    };
    transition.current.frame = requestAnimationFrame(tick);
  }, [place]);

  const swiping = useRef(false);
  // The path changed: a push or a pop.
  const shown = useRef(wanted.length);
  useLayoutEffect(() => {
    const before = entries.current;
    entries.current = wanted;
    const had = shown.current;
    shown.current = wanted.length;
    if (swiping.current) return;
    // The glass sets off a little after the pages.
    const depth = wanted.length - 1;
    const timer = wanted.length === had ? 0 : window.setTimeout(() => setBarDepth(depth), MORPH_DELAY);
    if (!timer) setBarDepth(depth);
    if (wanted.length !== had) swellChanged(stack.current);
    if (wanted.length > had && had > 0) {
      const over = wanted[wanted.length - 1];
      const under = wanted[wanted.length - 2];
      place(over, under, 1);
      setSliding(true);
      settle(over, under, 1, 0, () => setSliding(false));
    } else if (wanted.length < had) {
      const over = before[had - 1];
      const under = wanted[wanted.length - 1];
      setLeaving([over]);
      setSliding(true);
      settle(over, under, 0, 1, () => {
        setLeaving([]);
        setSliding(false);
      });
    }
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted.length]);

  // Swipe back: from the leading edge, the page follows the finger; let go, it goes on or springs back.
  const swipe = useRef<{ id: number; x: number; y: number; last: number; lastT: number; v: number; active: boolean } | null>(null);
  const morphRef = useRef<(value: number | null) => void>(() => {});
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || wanted.length < 2) return;
    // From anywhere but the bar's buttons (the sim's content swipe goes back too).
    if ((event.target as Element).closest?.(".nav-bar .nav-item")) return;
    swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY, last: event.clientX, lastT: event.timeStamp, v: 0, active: false };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const s = swipe.current;
    if (!s || event.pointerId !== s.id) return;
    // Nothing's down any more: its lift went to a row that popped this page before the event got here. A mouse just passing must not drag the page.
    if (event.buttons === 0 && event.pointerType === "mouse") {
      if (s.active) endSwipe(event);
      else swipe.current = null;
      return;
    }
    if (wanted.length < 2) return void (swipe.current = null);
    const dx = event.clientX - s.x;
    if (!s.active) {
      if (Math.abs(event.clientY - s.y) > 12 && Math.abs(event.clientY - s.y) > dx) return void (swipe.current = null);
      if (dx < 10 || dx < Math.abs(event.clientY - s.y) * 1.2) return;
      s.active = true;
      swiping.current = true;
      stack.current!.setPointerCapture(event.pointerId);
      cancelAnimationFrame(transition.current.frame);
      const over = wanted[wanted.length - 1];
      const a = elements.current.get(over.key);
      if (a) a.dataset.moving = "true";
      const under = wanted[wanted.length - 2];
      setSliding(true);
      setSwipePages({ over, under });
    }
    const W = stack.current!.clientWidth;
    const dt = Math.max(1, event.timeStamp - s.lastT);
    s.v = (event.clientX - s.last) / dt;
    s.last = event.clientX;
    s.lastT = event.timeStamp;
    const r = Math.max(0, Math.min(1, dx / W));
    place(wanted[wanted.length - 1], wanted[wanted.length - 2], r);
    morphRef.current(r);
  };
  const [swipePages, setSwipePages] = useState<{ over: Entry; under: Entry } | null>(null);
  const endSwipe = (event: PointerEvent<HTMLDivElement>) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s?.active) return;
    swiping.current = false;
    const W = stack.current!.clientWidth;
    const r = Math.max(0, Math.min(1, (event.clientX - s.x) / W));
    const go = event.type !== "pointercancel" && (r > 0.5 || s.v > 1);
    const over = wanted[wanted.length - 1];
    const under = wanted[wanted.length - 2];
    morphRef.current(null);
    if (go) {
      setLeaving([over]);
      setBarDepth(wanted.length - 2);
      settle(over, under, r, 1, () => {
        setLeaving([]);
        setSwipePages(null);
        setSliding(false);
      });
      shown.current = wanted.length - 1;
      setPath(path.slice(0, -1));
    } else {
      settle(over, under, r, 0, () => {
        setSwipePages(null);
        setSliding(false);
      });
    }
  };

  const api = useMemo<NavApi>(() => ({ push: (value) => setPath([...path, value]), pop: () => setPath(path.slice(0, -1)), path }), [path, setPath]);

  const drawn = [...wanted, ...leaving.filter((l) => !wanted.some((w) => w.key === l.key))];
  // `automatic` takes the mode of the page beneath (the root's is large).
  const largeOf = (entry: Entry) => {
    let large = true;
    for (const e of [...wanted, ...leaving].filter((x) => x.key <= entry.key).sort((a, b) => a.key - b.key)) {
      const mode = e.page.props.titleDisplayMode ?? "automatic";
      if (mode !== "automatic") large = mode === "large";
    }
    return large;
  };
  const topIndex = wanted.length - 1;
  const barEntry = wanted[Math.min(barDepth, topIndex)] ?? wanted[topIndex];
  const swipeTo = swipePages?.under ?? null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const tools = useMemo(() => toolsOfPage(barEntry.page.props, m), [barEntry.page.props, m, fontEpoch]);

  return (
    <NavContext.Provider value={api}>
      <div
        ref={stack}
        className={`nav-stack${className ? ` ${className}` : ""}`}
        data-scheme={scheme}
        data-idiom={idiom}
        style={{ color: scheme === "dark" ? "#fff" : "#000", ...style }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endSwipe}
        onPointerCancel={endSwipe}
      >
        {drawn.map((entry, index) => {
          const depth = wanted.indexOf(entry);
          const isTop = depth === topIndex;
          const under = depth >= 0 && depth === topIndex - 1;
          // Beneath the page on top, its filters run only while that moves. (It stays painted: repainting a long page to uncover it stalls ~240 ms.)
          const hidden = depth >= 0 && !isTop && !(under && sliding);
          return (
            <PageView
              key={entry.key}
              inheritedLarge={largeOf(entry)}
              idiom={idiom}
              entry={entry}
              metrics={m}
              size={size}
              scheme={scheme}
              back={depth > 0}
              hidden={hidden}
              zIndex={depth < 0 ? wanted.length + index : depth}
              tabBar={tabBar}
              inlineTitleOffset={inlineTitleOffset}
              fontEpoch={fontEpoch}
              register={registerPage}
            />
          );
        })}
        {measured ? <MorphingBars morphRef={morphRef} swipeTo={swipeTo} backIcon={backIcon} tools={tools} depth={barDepth} metrics={m} size={size} scheme={scheme} onBack={() => setPath(path.slice(0, -1))} backTitle={barDepth > 0 ? wanted[barDepth - 1]?.page.props.title : undefined} title={barEntry.page.props.title} backHidden={barEntry.page.props.backButtonHidden} /> : null}
      </div>
    </NavContext.Provider>
  );
}

function MorphingBars({ morphRef, swipeTo, metrics: m, ...rest }: Omit<BarsProps, "toTools" | "morph"> & { morphRef: MorphControl; swipeTo: Entry | null }) {
  const [morph, setMorph] = useState<number | null>(null);
  useLayoutEffect(() => {
    morphRef.current = setMorph;
    return () => {
      morphRef.current = () => {};
    };
  }, [morphRef]);
  const toProps = swipeTo && morph !== null ? swipeTo.page.props : null;
  const toTools = useMemo(() => (toProps ? toolsOfPage(toProps, m) : null), [toProps, m]);
  return <Bars {...rest} metrics={m} morph={morph} toTools={toTools} />;
}

/** Every capsule swells through a push or pop: a scale on its member, which its container follows. */
function swellChanged(root: HTMLElement | null) {
  const members = [...(root?.querySelectorAll<HTMLElement>(".nav-bar .glass-effect--member") ?? [])];
  if (!members.length) return;
  let start = 0;
  const tick = (now: number) => {
    start ||= now;
    const t = now - start;
    const s = lookup(MORPH_SWELL, t);
    for (const el of members) if (el.isConnected && !el.dataset.pressed) el.style.transform = t >= 500 ? "" : `scale(${s})`;
    if (t < 500) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/** One page: its content scrolling under the bars, the large title with it, the inline title and the edge effects. */
const PageView = memo(function PageView({ inheritedLarge, idiom, entry, metrics: m, size, scheme, back, hidden, zIndex, register, tabBar, inlineTitleOffset, fontEpoch }: { inlineTitleOffset: number; inheritedLarge: boolean; idiom: Idiom; entry: Entry; metrics: Metrics; size: { width: number; height: number }; scheme: "light" | "dark"; back: boolean; hidden: boolean; zIndex: number; register: (key: number, el: HTMLElement | null) => void; tabBar?: "top" | "bottom"; fontEpoch: number }) {
  const p = entry.page.props;
  const pageRef = useCallback((el: HTMLElement | null) => register(entry.key, el), [register, entry.key]);
  // Pushed under an iPad's top tabs a page's title is inline, in a row of its own below them (real tab: not large, whatever a phone does).
  const pushedUnderTabs = tabBar === "top" && back;
  const wantsLarge = inheritedLarge && !pushedUnderTabs;
  // On the Duo a large title stays in the bar, for good.
  const large = wantsLarge && !m.largeInBar;
  const largeInBar = wantsLarge && m.largeInBar;
  const scroller = useRef<HTMLDivElement>(null);
  const inline = useRef<HTMLDivElement>(null);
  const largeTitle = useRef<HTMLDivElement>(null);
  const keyline = useRef<HTMLDivElement>(null);
  const collapsed = useRef(!large);
  const frame = useRef(0);
  const indicatorTimer = useRef(0);
  const scrollInsetTop = useRef(0);
  const scrollInsetBottom = useRef(0);
  const [contentUnder, setScrolledOver] = useState(false);
  const [atTop, setAtTop] = useState(true);
  const barBottom = pushedUnderTabs ? PUSHED_BAR_BOTTOM + m.safeTop - PAD_SAFE_TOP : m.safeTop + m.barHeight;
  const [contentBackground, setContentBackground] = useState<string | null>(null);
  const pageApi = useMemo<PageApi>(() => ({ setBackground: setContentBackground, idiom, width: size.width, trailingInset: m.column ? m.column.right + m.column.width + m.gap : 0 }), [idiom, size.width, m.column, m.gap]);
  // A subtitle under a large title (at 161, 11 pt, on the iPhone) lowers the title 3 pt and the content 19.33; under an inline one it shares the bar.
  const top = barBottom + (large ? m.largeTitleHeight + (p.subtitle ? 19.33 : 0) : 0);

  const setTitle = useCallback((v: number, lg: number) => {
    const t = inline.current;
    if (t) {
      t.style.opacity = String(v);
      t.style.transform = `translate3d(0,${TITLE_RISE * (1 - v)}px,0)`;
      t.style.filter = v >= 0.999 || v <= 0.001 ? "" : `blur(${TITLE_BLUR * (1 - v)}px)`;
    }
    if (largeTitle.current) largeTitle.current.style.opacity = String(lg);
  }, []);
  // (The inline title mounts only once Inter's measured: the first page of a stack gets here twice, and a new title must start hidden under a large one.)
  const hasTitle = !!p.title && textWidth(p.title, "600 17px Inter") > 0;
  useLayoutEffect(() => {
    if (large && !collapsed.current) setTitle(0, 1);
    else setTitle(1, 0);
    return () => cancelAnimationFrame(frame.current);
  }, [large, hasTitle, setTitle]);

  const animateTitle = useCallback(
    (out: boolean) => {
      cancelAnimationFrame(frame.current);
      const start = performance.now();
      const tick = (now: number) => {
        const t = now - start;
        const inV = lookup(TITLE_IN, t);
        const lg = lookup(LARGE_OUT, t);
        if (out) setTitle(inV, lg);
        else setTitle(1 - inV, 1 - lg);
        if (t < 540) frame.current = requestAnimationFrame(tick);
      };
      frame.current = requestAnimationFrame(tick);
    },
    [setTitle],
  );

  // The scroll indicator, while it moves: a transform and a fade, on the compositor.
  const indicator = useRef<HTMLDivElement>(null);
  const showIndicator = (el: HTMLElement) => {
    const bar = indicator.current;
    if (!bar) return;
    const trackTop = (scrollInsetTop.current || 0) + INDICATOR.inset;
    const track = el.clientHeight - trackTop - scrollInsetBottom.current - INDICATOR.inset;
    const room = el.scrollHeight - el.clientHeight;
    if (room <= 0 || track <= 0) return;
    const length = Math.max(INDICATOR.minLength, (track * el.clientHeight) / el.scrollHeight);
    bar.style.height = `${length}px`;
    bar.style.transform = `translate3d(0,${trackTop + (track - length) * Math.max(0, Math.min(1, el.scrollTop / room))}px,0)`;
    bar.style.transition = "none";
    bar.style.opacity = "1";
    clearTimeout(indicatorTimer.current);
    indicatorTimer.current = window.setTimeout(() => {
      bar.style.transition = `opacity ${INDICATOR.fade}ms linear`;
      bar.style.opacity = "0";
    }, INDICATOR.hold);
  };
  const onScroll = () => {
    const y = scroller.current?.scrollTop ?? 0;
    if (scroller.current) showIndicator(scroller.current);
    if (large) {
      // Past where the large title has gone under the bar (filmed: 58 pt up, 48 pt back).
      if (!collapsed.current && y > 58) {
        collapsed.current = true;
        animateTitle(true);
      } else if (collapsed.current && y < 48) {
        collapsed.current = false;
        animateTitle(false);
      }
      const over = y >= m.largeTitleHeight;
      setScrolledOver((was) => (was === over ? was : over));
    }
    const at = y <= 0;
    setAtTop((was) => (was === at ? was : at));
  };

  const style = p.scrollEdgeEffectStyle ?? "automatic";
  // Nothing under the bar yet, `automatic` draws no film or keyline (at the top, exactly the page's own pixels).
  const scrolledOver = large ? contentUnder : !atTop;
  // Large at the top: only the status bar's blur, until content reaches the bar.
  const edge: EdgeStyle = style === "soft" ? "soft" : style === "hard" ? "hard" : scrolledOver ? "hard" : "blur";
  const topTabs = tabBar === "top" && !back;
  const background = p.background ?? contentBackground ?? (scheme === "dark" ? "#000000" : "#FFFFFF");
  const secondary = scheme === "dark" ? "rgba(235, 235, 245, 0.6)" : "rgba(60, 60, 67, 0.6)";
  const edgeHeight = edge === "soft" ? 128 : edge === "blur" ? m.safeTop : barBottom;
  // (Pocket: the bar's bottom, whose 10 pt below the glass are in `barHeight`.)
  const keylineHidden = style === "automatic" && !scrolledOver;
  const tools = useMemo(() => {
    void fontEpoch;
    return toolsOfPage(p, m);
  }, [p, m, fontEpoch]);
  const hasTop = !!p.title || tools.some((t) => t.placement !== "bottomBar" && t.placement !== "status") || back;
  // (The Duo's bottom items are in its column, a search field floats free, and `automatic` leaves bottom bars without one: no pocket.)
  const hasBottom = !m.column && style !== "automatic" && tools.some((t) => !t.search && (t.placement === "bottomBar" || t.placement === "status"));
  const layout = useMemo(() => layoutBar(tools, back && !p.backButtonHidden, size.width, p.title ? textWidth(p.title, "600 17px Inter") : 0, m), [tools, back, p.backButtonHidden, size.width, p.title, m]);
  const title = layout.title;
  // (Under an iPad's top tabs nothing's at the bottom but the home indicator's inset.)
  const bottomInset = (tabBar === "bottom" && !m.column ? TAB_BAR_INSET : tabBar === "top" ? PAD_BOTTOM_INSET : m.contentBottom) + (hasBottom ? m.bottomHeight : 0);
  useLayoutEffect(() => {
    scrollInsetTop.current = barBottom;
    scrollInsetBottom.current = bottomInset;
  });
  return (
    <section
      ref={pageRef}
      className="nav-page"
      data-covered={hidden || undefined}
      style={{ zIndex, ["--nav-background" as string]: background, ["--nav-corner" as string]: `${m.pageCorner}px`, ["--nav-bar-bottom" as string]: `${barBottom}px` }}
      aria-label={p.title}
    >
      <div className="nav-page__clip">
        {p.backdrop}
        <div ref={scroller} className="nav-page__scroller" onScroll={onScroll} tabIndex={-1} style={{ scrollbarWidth: "none" }}>
          <div style={{ position: "relative", paddingTop: top, paddingBottom: bottomInset }}>
            {large && p.title ? (
              <div ref={largeTitle} style={{ position: "absolute", left: 0, top: 0 }}>
                <div className="nav-large-title" role="heading" aria-level={1} style={{ left: m.largeSide, top: barBottom + 3 + (p.subtitle ? 3 : 0) }}>
                  {p.title}
                </div>
                {p.subtitle ? (
                  <div className="nav-subtitle" style={{ left: m.largeSide, top: barBottom + 45, fontSize: 11, lineHeight: "13.33px", fontWeight: 500, color: secondary }}>
                    {p.subtitle}
                  </div>
                ) : null}
              </div>
            ) : null}
            {/* (The Duo's: in the bar's place, 28 pt, and it scrolls away with the content: real tab.) */}
            {largeInBar && title && title.width > 0 ? (
              <div className="nav-large-title" role="heading" aria-level={1} style={{ left: title.x, top: m.safeTop + 7, fontSize: 28, lineHeight: "34px" }}>
                {p.title}
              </div>
            ) : null}
            <PageContext.Provider value={pageApi}>{p.children}</PageContext.Provider>
          </div>
        </div>
        <div ref={indicator} className="nav-scroll-indicator" data-scheme={scheme} />
        {hasTop && !p.scrollEdgeEffectHidden && !topTabs && !largeInBar ? (
          <div ref={keyline} data-keyline-hidden={keylineHidden || undefined} className="nav-page__edge">
            <EdgeEffect style={edge} height={edgeHeight} background={background} scheme={scheme} />
          </div>
        ) : null}
        {hasBottom && !p.scrollEdgeEffectHidden ? <EdgeEffect edge="bottom" style={style === "soft" ? "soft" : "hard"} height={m.bottomPocket} background={background} scheme={scheme} /> : null}
        {largeInBar ? null : title && title.width > 0 && !topTabs ? (
          <div ref={inline} style={{ position: "absolute", left: 0, top: 0 }}>
            <div className="nav-title" style={{ left: pushedUnderTabs ? (size.width - title.width) / 2 : title.x, top: pushedUnderTabs ? PUSHED_TITLE_TOP + m.safeTop - PAD_SAFE_TOP : m.safeTop + (m.itemHeight - 20.67) / 2 + 1 + inlineTitleOffset - (p.subtitle ? 7.33 : 0), width: title.width + 1 }} role={large ? undefined : "heading"} aria-level={large ? undefined : 1}>
              {p.title}
            </div>
            {p.subtitle ? (
              <div className="nav-subtitle" style={{ left: 0, width: size.width, textAlign: "center", top: m.safeTop + 25, color: secondary }}>
                {p.subtitle}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      <div className="nav-page__dim" />
    </section>
  );
});

/** The top bar's and the bottom bar's glass, one container each, as iOS draws them (and the Duo's column, by region). */
function Bars({ backIcon, tools, toTools, morph, depth, metrics: m, size, scheme, onBack, backTitle, title, backHidden }: BarsProps) {
  const titleWidth = title ? textWidth(title, "600 17px Inter") : 0;
  const layout = useMemo(() => layoutBar(tools, depth > 0 && !backHidden, size.width, titleWidth, m), [tools, depth, backHidden, size.width, titleWidth, m]);
  const toLayout = useMemo(() => (toTools ? layoutBar(toTools, depth > 1, size.width, 0, m) : null), [toTools, depth, size.width, m]);
  const bottom = useMemo(() => layoutBottom(tools, size.width, size.height, m), [tools, size.width, size.height, m]);
  const lerped = (g: BarGroup, ox: number, oy: number) => {
    let f = g.frame;
    const to = morph !== null && toLayout ? toLayout.groups.find((o) => o.id === g.id) : null;
    if (to && morph !== null) {
      const p = swipeMorph(morph);
      const lerp = (a: number, b: number) => a + (b - a) * p;
      f = { x: lerp(f.x, to.frame.x), y: lerp(f.y, to.frame.y), width: lerp(f.width, to.frame.width), height: lerp(f.height, to.frame.height) };
    }
    return { ...f, x: f.x - ox, y: f.y - oy };
  };
  const shownIds = useMemo(() => new Set([...layout.groups, ...bottom].flatMap((g: BarGroup) => g.items.map((i) => i.item.id))), [layout, bottom]);
  const shared = { backIcon, tools, scheme, onBack, backTitle, column: !!m.column, shownIds };
  const rowGroups = layout.groups.filter((g) => !g.bare && !g.id.startsWith("column"));
  const columnGroups = layout.groups.filter((g) => !g.bare && g.id.startsWith("column"));
  const bottomGroups = bottom.filter((g) => !g.bare);
  const region = (groups: BarGroup[], key: string, box: { x: number; y: number; width: number; height: number }) =>
    groups.length ? (
      <GlassEffectContainer key={key} spacing={12} animation={MORPH_SPRING} tintLayer={m.tintLayer} style={{ position: "absolute", left: box.x, top: box.y, width: box.width, height: box.height }}>
        {groups.map((g) => (
          <GlassGroupView key={g.id} group={g} frame={lerped(g, box.x, box.y)} {...shared} />
        ))}
      </GlassEffectContainer>
    ) : null;
  const span = (groups: BarGroup[]) => {
    const y = Math.min(...groups.map((g) => g.frame.y));
    return { x: size.width - m.column!.right - m.column!.width, y, width: m.column!.width, height: Math.max(...groups.map((g) => g.frame.y + g.frame.height)) - y };
  };
  return (
    <div className="nav-bar" style={{ zIndex: 1000 }}>
      {region(rowGroups, "row", { x: 0, y: m.safeTop, width: size.width, height: m.itemHeight })}
      {m.column ? region(columnGroups, "column", columnGroups.length ? span(columnGroups) : { x: 0, y: 0, width: 0, height: 0 }) : null}
      {m.column ? region(bottomGroups, "bottom", bottomGroups.length ? span(bottomGroups) : { x: 0, y: 0, width: 0, height: 0 }) : region(bottomGroups, "bottom", { x: 0, y: size.height - m.bottomInset - m.bottomHeight, width: size.width, height: m.bottomHeight })}
      {layout.groups.filter((g) => g.bare).map((g) => (
        <div key={g.id} style={{ position: "absolute", left: g.frame.x, top: g.frame.y, width: g.frame.width, height: g.frame.height, color: scheme === "dark" ? "#fff" : "#000" }}>
          <GroupItems group={g} {...shared} />
        </div>
      ))}
    </div>
  );
}

/** How far the capsule has morphed toward the page beneath at a swipe's progress (traced: 0.07 at 0.29, 0.2 at 0.51, 0.34 at 0.76). */
const swipeMorph = (r: number) => lookup([[0, 0], [0.29, 0.07], [0.51, 0.2], [0.76, 0.34], [1, 1]], r);

type GroupProps = { backIcon?: IconComponent; group: BarGroup; tools: Tool[]; scheme: "light" | "dark"; onBack: () => void; backTitle?: string; column: boolean; shownIds: Set<string> };

/** A stock app's back chevron (the sim's real tab, 3x: 11.3 x 18.7 across its round caps). */
export function SystemBackChevron({ size = 24 }: { size?: number | string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 3.95 6.3 12 15 20.05" />
    </svg>
  );
}

/** The items the bar has no room for, as menu rows. */
function overflowMenu(tools: Tool[], shown: Set<string>): MenuNode[] {
  return tools
    .filter((t) => t.kind === "button" && !t.search && !shown.has(t.id) && t.placement !== "bottomBar" && t.placement !== "status")
    .map((t) => {
      const Icon = t.icon;
      return { kind: "button", title: t.title ?? t.id, icon: Icon ? <Icon size={24} strokeWidth={2} aria-hidden /> : undefined, disabled: t.disabled, action: t.onAction };
    });
}

function GlassGroupView({ group, frame, ...rest }: GroupProps & { frame: BarGroup["frame"] }) {
  const { tools, scheme } = rest;
  const tool = tools.find((t) => t.id === group.items[0]?.item.id);
  const accent = group.prominent ? (tool?.tint ?? rgb(COLORS[scheme].accent)) : undefined;
  return (
    <GlassEffect
      id={group.id}
      glass={{ interactive: !group.items.every((s) => tools.find((t) => t.id === s.item.id)?.disabled), tint: accent }}
      // (Always a capsule, even as a circle: a changed shape would be drawn inscribed at once, and the morph lost.)
      shape={{ type: "capsule" }}
      width={frame.width}
      height={frame.height}
      style={{ position: "absolute", left: frame.x, top: frame.y }}
    >
      <GroupItems group={group} {...rest} />
    </GlassEffect>
  );
}

/**
 * A capsule's buttons, anchored to the end they stay near as the capsule morphs. What a push or pop changes: an item that stays moves with the capsule's
 * spring, a new one grows from a dot, a gone one (a copy, here) shrinks to one, blurring as they go.
 */
function GroupItems({ backIcon, group, tools, scheme, onBack, backTitle, column: columns, shownIds }: GroupProps) {
  const { idiom } = useGlassSettings();
  const pad = () => (idiom === "auto" ? window.innerWidth >= 668 : idiom === "pad");
  const rest = shownIds;
  // (In the Duo's bar, titles stay in a row.)
  const column = columns && (group.id.startsWith("column") || group.placement === "bottomBar");
  const box = group.frame.width;
  const host = useRef<HTMLSpanElement>(null);
  const before = useRef(new Map<string, number>());
  const copies = useRef(new Map<string, HTMLElement>());
  const keyed = group.items.map(({ item }) => item.id).join("|");
  useLayoutEffect(() => {
    const root = host.current;
    if (!root) return;
    const old = before.current;
    const now = new Map<string, number>();
    const buttons = [...root.querySelectorAll<HTMLElement>(":scope > .nav-item")];
    for (const el of buttons) {
      const id = el.dataset.item!;
      // From the capsule's center, which is what the container keeps its content on as the glass moves.
      now.set(id, column ? el.offsetTop + el.offsetHeight / 2 - group.frame.height / 2 : el.offsetLeft + el.offsetWidth / 2 - box / 2);
    }
    if (old.size) {
      for (const el of buttons) {
        const id = el.dataset.item!;
        const ink = el.firstElementChild as HTMLElement | null ?? el;
        if (!old.has(id)) {
          ink.animate(sampled(ICON_IN, (s, t) => ({ transform: `scale(${s})`, opacity: Math.min(1, Math.max(0, (t - 70) / 100)), filter: `blur(${Math.max(0, 4 * (1 - (t - 70) / 130))}px)` })), { duration: 470, easing: "linear" });
        } else if (old.get(id) !== now.get(id)) {
          const d = (old.get(id) ?? 0) - (now.get(id) ?? 0);
          const axis = column ? "Y" : "X";
          const curve = curveOf(MORPH_SPRING);
          const keys: Keyframe[] = [];
          for (let t = 0; t <= 500; t += 16.67) keys.push({ transform: `translate${axis}(${d * (1 - progress(curve, t))}px)` });
          keys.push({ transform: "none" });
          el.animate(keys, { duration: 500, easing: "linear" });
        }
      }
      for (const [id, copy] of copies.current) {
        if (now.has(id)) continue;
        root.appendChild(copy);
        const ink = (copy.firstElementChild as HTMLElement | null) ?? copy;
        ink.animate(sampled(ICON_OUT, (s, t) => ({ transform: `scale(${s})`, opacity: Math.max(0, 1 - Math.max(0, t - 70) / 230), filter: `blur(${Math.min(6, Math.max(0, t - 70) / 40)}px)` })), { duration: 333, easing: "linear", fill: "forwards" }).onfinish = () => copy.remove();
      }
    }
    // Copies, for what the next change drops.
    copies.current = new Map(
      buttons.map((el) => {
        const copy = el.cloneNode(true) as HTMLElement;
        copy.classList.add("nav-item--leaving");
        copy.setAttribute("aria-hidden", "true");
        copy.tabIndex = -1;
        return [el.dataset.item!, copy];
      }),
    );
    before.current = now;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyed, box]);
  const shownKey = JSON.stringify([...rest]);
  const overflow = useMemo(() => overflowMenu(tools, new Set(JSON.parse(shownKey) as string[])), [tools, shownKey]);
  return (
    <span ref={host} className="nav-group">
      {group.items.map(({ item, x, width }) => {
        const back = item.id === "__back";
        const more = item.id === "__overflow";
        const tool = tools.find((t) => t.id === item.id);
        const Icon = back ? (backIcon ?? ChevronLeft) : more ? Ellipsis : tool?.icon;
        const label = back ? (backTitle ?? "Back") : more ? "More" : tool?.title;
        const disabled = !!tool?.disabled;
        const color = disabled ? DISABLED_INK[scheme] : group.prominent ? "#fff" : (tool?.tint ?? PRIMARY_INK[scheme]);
        const place: CSSProperties = column ? { left: 0, right: 0, top: x, height: width, bottom: "auto" } : { left: x, width };
        // What the bar has no room for goes in "More"; a tool can carry a menu of its own.
        const menu = more ? overflow : tool?.menu;
        if (menu) {
          return (
            <MenuAnchor key={item.id} items={menu} aria-label={label}>
              {(source) => (
                <button {...source} type="button" className="nav-item" data-item={item.id} aria-label={label} disabled={disabled} style={{ ...place, color }}>
                  <span className="nav-item__ink">{Icon ? <Icon size={24} strokeWidth={2} aria-hidden /> : label}</span>
                </button>
              )}
            </MenuAnchor>
          );
        }
        return (
          <button
            key={item.id}
            type="button"
            className="nav-item"
            data-item={item.id}
            aria-label={Icon ? label : undefined}
            disabled={disabled}
            onPointerDown={(event) => void pressedAt.set(event.currentTarget, { box: event.currentTarget.getBoundingClientRect(), x: event.clientX, y: event.clientY, gone: false })}
            onPointerMove={(event) => {
              const at = pressedAt.get(event.currentTarget);
              if (at && pad() && event.buttons & 1 && Math.hypot(event.clientX - at.x, event.clientY - at.y) > PAD_BAR_TRAVEL) at.gone = true;
            }}
            onClick={(event: MouseEvent<HTMLButtonElement>) => {
              // On release near it: the pressed glass captures the pointer, so a click comes wherever it lifts.
              const at = pressedAt.get(event.currentTarget);
              if (event.detail !== 0 && at?.gone) return;
              const b = at?.box ?? event.currentTarget.getBoundingClientRect();
              // (An icon's own target is narrower than its slot, whose gaps go halfway to its neighbours.)
              const half = Icon && !column ? Math.min(b.width / 2, ICON_TARGET / 2) : b.width / 2;
              const reach = barReach(!!Icon, group.items.length === 1);
              const off = event.detail !== 0 && (Math.abs(event.clientX - (b.left + b.right) / 2) > half + reach.x || Math.abs(event.clientY - (b.top + b.bottom) / 2) > reach.y);
              if (off) return;
              if (back) onBack();
              else tool?.onAction?.();
            }}
            style={{ ...place, color }}
          >
            {item.search && item.search > 48 ? (
              <span className="nav-item__ink" style={{ position: "absolute", left: 12, gap: 8.67, fontSize: 17, color: scheme === "dark" ? "rgba(235, 235, 245, 0.6)" : "rgba(60, 60, 67, 0.6)" }}>
                <Search size={20} strokeWidth={2} color={PRIMARY_INK[scheme]} aria-hidden />
                Search
              </span>
            ) : (
              <span className="nav-item__ink">{Icon ? <Icon size={24} strokeWidth={2} aria-hidden /> : label}</span>
            )}
          </button>
        );
      })}
    </span>
  );
}

/** Keyframes from a table at even times. */
function sampled(table: readonly (readonly [number, number])[], frame: (value: number, t: number) => Keyframe): Keyframe[] {
  const end = table[table.length - 1][0];
  const out: Keyframe[] = [];
  for (let t = 0; t <= end; t += 16.67) out.push(frame(lookup(table, t), t));
  out.push(frame(lookup(table, end), end));
  return out;
}

