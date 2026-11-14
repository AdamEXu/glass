import { createContext, useContext, useLayoutEffect, useState, type RefObject } from "react";
import { bakeEnabled } from "../internal/testing";

/**
 * Glass whose backdrop can't change under it. A backdrop filter runs again every frame the page moves (~65 render passes per
 * glass, whatever it reads), but glass in a list row moves with all it reads: the row, the rows before it, and the page's flat
 * colour behind. So at rest a bake draws it once, into the scroller's own tiles: the same filters, as plain `filter:` on a copy
 * of what's under it (nothing composited, so Chrome rasterizes it with the page and just moves those tiles). The same pixels,
 * and no passes at all while scrolling.
 *
 * What's under it is what's painted before it (rows after it paint over its margin: they aren't in its backdrop), so the copy
 * holds, in paint order, what lies in reach of its layer box, with the glass before it as they're baked themselves.
 *
 * Anything that could change the backdrop puts the glass in reach back on its live filters (`data-live`) until things have
 * been still for a moment: a press, a mutation or an animation near it. A backdrop that doesn't move with the glass (no flat
 * colour under the root, or something else there) never bakes.
 *
 * The root needs nothing painted over it that glass could read (bars are above, and aren't read), and is told by `useBakeRoot`.
 */
export type BakeLayers = {
  /** The layer box, on screen (px). */
  box: DOMRect;
  /** `url(#...)` filters, first stage first. */
  filters: string[];
  /** Only this much of the result is drawn (on screen, px): as far as the glass changes anything. */
  reach?: DOMRect;
  /** Drawn between the filters' first and second stage, moved with the box: an SrgbBlend's children. */
  content?: HTMLElement[];
};

export type BakeMember = {
  /** The glass or blend (or its parent): carries `data-baked` and `data-live`. */
  element: HTMLElement;
  /** Empty, in paint order where the layers are: the bake goes in here. */
  host: HTMLElement;
  /** Its content is in the bake (an SrgbBlend's): a change in it is a change to the bake. */
  flat?: boolean;
  /** Its layers now; null when they're not drawable as they stand (maps building, no box). */
  layers: () => BakeLayers | null;
};

export type BakeApi = {
  register: (member: BakeMember) => () => void;
  /** Something about a member may have changed: look again soon. */
  touch: () => void;
  /** A press is on this member: live until released. */
  hold: (element: HTMLElement, held: boolean) => void;
};

type BakeRoot = BakeApi & { attach: (element: HTMLElement) => () => void };

const BakeContext = createContext<BakeApi | null>(null);
export const BakeProvider = BakeContext.Provider;
export const useBake = () => useContext(BakeContext);

/**
 * A root for what's inside `root` (a List's element), as a context value: `<BakeProvider value={bake}>`. `rigid`: the backdrop is inside the root too, in one
 * piece with its glass (a page that scrolls with its background), so it needn't be a flat colour.
 */
export function useBakeRoot(root: RefObject<HTMLElement | null>, { rigid = false }: { rigid?: boolean } = {}) {
  const [bake, setBake] = useState<BakeRoot | null>(null);
  useLayoutEffect(() => {
    const made = createBakeRoot(rigid);
    // Only on the client, once mounted: server and first render agree.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setBake(made);
    return made && root.current ? made.attach(root.current) : undefined;
  }, [root, rigid]);
  return bake;
}

/** Quiet for this long (ms) before anything's baked again. */
const QUIET = 300;
/** A menu source's label found clear of all glass isn't looked at again for this long (ms): a scroll may bring it into reach, and no open lasts longer. */
const CLEAR_FOR = 1000;

type Entry = BakeMember & { baked: string; live: boolean; held: boolean };

/**
 * Off with `?nobake`, and at a scale other than 1, 2 or 4: a layer's snap to the device's pixels can't be worked out from layout at 3x
 * (emulated: 1/64 of a CSS px doesn't hold a device pixel; 436.625 snaps down a third, 371.96 and 501.29 to the nearest), so a bake would sit a pixel off.
 */
const disabled = () => !bakeEnabled() || ![1, 2, 4].includes(window.devicePixelRatio);

const hit = (a: { left: number; right: number; top: number; bottom: number }, b: { left: number; right: number; top: number; bottom: number }) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** The flat colour under `root`: the nearest opaque background above it, if nothing else is in between. */
function flatBackdrop(root: HTMLElement): string | null {
  const chain: Element[] = [];
  let color: string | null = null;
  for (let el: HTMLElement | null = root; el; el = el.parentElement) {
    const style = getComputedStyle(el);
    if (el !== root && (style.opacity !== "1" || style.filter !== "none" || style.mixBlendMode !== "normal")) return null;
    if (style.backgroundImage !== "none") return null;
    const parsed = /rgba?\(([^)]+)\)/.exec(style.backgroundColor)?.[1].split(/[, /]+/).map(Number);
    chain.push(el);
    if (parsed && (parsed.length < 4 || parsed[3] === 1)) {
      color = style.backgroundColor;
      break;
    }
    if (parsed && parsed[3] > 0) return null;
  }
  if (!color) return null;
  // Nothing else painted between them, at a point of the root that's on screen.
  const r = root.getBoundingClientRect();
  const x = Math.min(Math.max(r.left + r.width / 2, 1), innerWidth - 1);
  const y = Math.min(Math.max(r.top + 1, 1), innerHeight - 1);
  const stack = document.elementsFromPoint(x, y);
  const from = stack.findIndex((el) => root.contains(el));
  if (from < 0) return color;
  for (const el of stack.slice(from)) {
    if (el === chain[chain.length - 1]) break;
    if (!root.contains(el) && !chain.includes(el)) return null;
  }
  return color;
}

/** Painted in its own turn among its stacking context's positioned elements. */
function positioned(style: CSSStyleDeclaration) {
  return style.position !== "static" || style.opacity !== "1" || style.transform !== "none" || style.filter !== "none";
}

/**
 * `real` as it's painted before `member`, as far as it's in reach of `box`: `past` turns true at the member. Positioned elements
 * after it paint over it (they aren't in its backdrop); static ones paint first, wherever they are. What's out of reach only keeps
 * its place in the layout.
 */
function copyOf(real: Element, member: Entry, box: DOMRect, past: { value: boolean }, kept: [HTMLElement, Element][]): Element | null {
  if (real.classList.contains("glass-effect__defs") || real.classList.contains("glass-effect__layer") || real.classList.contains("srgb-blend") || real.classList.contains("glass-effect__exposure")) return null;
  if (real === member.element) {
    // Only its own box (a shadow is under its layers).
    past.value = true;
    const shell = real.cloneNode(false) as HTMLElement;
    shell.removeAttribute("id");
    shell.removeAttribute("data-live");
    return shell;
  }
  if (real.classList.contains("glass-bake")) {
    if (past.value) return null;
    const copy = real.cloneNode(true) as Element;
    copy.querySelector(":scope > .glass-bake__anchor")?.remove();
    // (Their own backdrop comes through them too faintly to reach 8 bits: measured, nothing changes without it, and a chain of rows doesn't grow with its length.)
    for (const inner of copy.querySelectorAll(".glass-bake")) inner.replaceChildren();
    return copy;
  }
  const style = getComputedStyle(real);
  const late = positioned(style) && (past.value || Number(style.zIndex) > 0);
  if (real instanceof SVGElement) return late ? null : (real.cloneNode(true) as Element);
  const shell = real.cloneNode(false) as HTMLElement;
  shell.removeAttribute("id");
  shell.removeAttribute("data-live");
  if (style.display !== "contents" && !real.contains(member.element)) {
    const rect = real.getBoundingClientRect();
    if (late || !hit(rect, box)) {
      shell.style.visibility = "hidden";
      if (style.display === "inline") return real.cloneNode(true) as Element;
      Object.assign(shell.style, { width: `${rect.width}px`, height: `${rect.height}px`, minHeight: "0", padding: "0", boxSizing: "border-box", flex: "none" });
      return shell;
    }
  }
  kept.push([shell, real]);
  for (const child of real.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) shell.appendChild(child.cloneNode());
    else if (child.nodeType === Node.ELEMENT_NODE) {
      const copy = copyOf(child as Element, member, box, past, kept);
      if (copy) shell.appendChild(copy);
    }
  }
  return shell;
}

const wrap = (width: number, height: number, filter?: string) => {
  const box = document.createElement("div");
  Object.assign(box.style, { position: "absolute", left: "0", top: "0", width: `${width}px`, height: `${height}px` });
  if (filter) box.style.filter = filter;
  return box;
};

/** The filters over the copy, placed in the host. */
function buildBake(root: HTMLElement, member: Entry, layers: BakeLayers, color: string, dpr: number): HTMLElement {
  const { box, filters, reach, content } = layers;
  // A layer of its own snaps to the device's pixels.
  const x = Math.round(box.left * dpr) / dpr;
  const y = Math.round(box.top * dpr) / dpr;
  const here = member.host.parentElement!.getBoundingClientRect();
  const source = wrap(box.width, box.height);
  source.style.overflow = "hidden";
  source.style.background = color;
  const at = root.getBoundingClientRect();
  const scrolls = getComputedStyle(root).overflowY !== "visible";
  const kept: [HTMLElement, Element][] = [];
  const copy = copyOf(root, member, box, { value: false }, kept) as HTMLElement;
  Object.assign(copy.style, { position: "absolute", margin: "0", left: `${at.left - x}px`, top: `${at.top - y - (scrolls ? root.scrollTop : 0)}px`, width: `${at.width}px`, height: `${scrolls ? root.scrollHeight : at.height}px`, overflow: "visible", visibility: "visible" });
  source.appendChild(copy);
  let node = source;
  filters.forEach((filter, i) => {
    const stage = wrap(box.width, box.height, filter);
    stage.appendChild(node);
    node = stage;
    if (i === 0 && content?.length) {
      const over = wrap(box.width, box.height);
      over.appendChild(stage);
      // (A layer of their own, as they are live: what's translucent rounds as it does in one.)
      const group = wrap(box.width, box.height, "opacity(1)");
      over.appendChild(group);
      for (const el of content) {
        const r = el.getBoundingClientRect();
        const moved = el.cloneNode(true) as HTMLElement;
        moved.removeAttribute("data-bake-content");
        Object.assign(moved.style, { position: "absolute", margin: "0", left: `${r.left - x}px`, top: `${r.top - y}px` });
        group.appendChild(moved);
      }
      node = over;
    }
  });
  const outer = wrap(box.width, box.height);
  // Laid out on a whole CSS px (layout keeps 1/64 of one, and the filters' images a hair off a device pixel land between pixels), moved the rest of the way by a transform.
  Object.assign(outer.style, { left: `${Math.round(x) - here.left}px`, top: `${Math.round(y) - here.top}px`, transform: `translate(${x - Math.round(x)}px, ${y - Math.round(y)}px)` });
  // (Past it the filters only round what's there, and what's there is on the page already.)
  if (reach) outer.style.clipPath = `inset(${reach.top - y}px ${x + box.width - reach.right}px ${y + box.height - reach.bottom}px ${reach.left - x}px)`;
  outer.appendChild(node);
  outer.className = "glass-bake__outer";
  // (Copies of buttons and links: not for focus or the accessibility tree.)
  outer.inert = true;
  // Whatever left out changed in the layout (a margin that collapsed through what's gone) is put back: each thing kept where it really is.
  member.host.parentElement!.appendChild(outer);
  outer.style.visibility = "hidden";
  const origin = source.getBoundingClientRect();
  for (const [shell, real] of kept) {
    if (shell === copy || getComputedStyle(shell).display === "contents" || getComputedStyle(shell).display === "inline") continue;
    const a = shell.getBoundingClientRect();
    const b = real.getBoundingClientRect();
    const dx = b.left - x - (a.left - origin.left);
    const dy = b.top - y - (a.top - origin.top);
    if (Math.abs(dx) < 1 / 128 && Math.abs(dy) < 1 / 128) continue;
    const style = getComputedStyle(shell);
    const from = (v: string) => (v === "auto" ? 0 : parseFloat(v));
    if (style.position === "static") shell.style.position = "relative";
    shell.style.left = `${from(style.left) + dx}px`;
    shell.style.top = `${from(style.top) + dy}px`;
  }
  outer.style.visibility = "";
  outer.remove();
  return outer;
}

/** A root's bakes: its members in paint order, baked at rest. Null with `?nobake`. */
export function createBakeRoot(rigid = false): BakeRoot | null {
  if (disabled()) return null;
  let root!: HTMLElement;
  const entries = new Map<HTMLElement, Entry>();
  let timer = 0;
  let visible = false;
  let lastUse = 0;
  // Something asked for a bake while the root was off screen (or nothing's been baked yet). Otherwise coming back on screen (a tab switch) has nothing to do: walking every member to find that out took ~50 ms.
  let stale = true;

  const ordered = () =>
    [...entries.values()].sort((a, b) => (a.element === b.element ? 0 : a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));

  const setLive = (e: Entry, live: boolean) => {
    if (e.live === live) return;
    e.live = live;
    if (live) e.element.dataset.live = "";
    else delete e.element.dataset.live;
  };

  const schedule = (delay = QUIET) => {
    clearTimeout(timer);
    timer = window.setTimeout(run, delay);
  };

  const animatedIn = (box: DOMRect) => root.getAnimations({ subtree: true }).some((a) => {
    const target = (a.effect as KeyframeEffect | null)?.target;
    return a.playState === "running" && !!target && hit(target.getBoundingClientRect(), box);
  });

  function run() {
    timer = 0;
    if (!visible) stale = true;
    if (!root || !visible || !entries.size) return;
    const wait = lastUse + QUIET - performance.now();
    if (wait > 0) return schedule(wait);
    stale = false;
    const color = rigid ? "transparent" : flatBackdrop(root);
    if (!color) {
      for (const e of entries.values()) {
        delete e.element.dataset.baked;
        e.baked = "";
        setLive(e, false);
        e.host.replaceChildren();
      }
      return;
    }
    const dpr = window.devicePixelRatio || 1;
    let again = false;
    for (const e of ordered()) {
      if (e.held) continue;
      const layers = e.layers();
      if (!layers || !layers.box.width) {
        // Not drawable as it stands (or hidden); it stays as it was.
        if (e.element.style.transform || layers) again = true;
        continue;
      }
      if (animatedIn(layers.box)) {
        setLive(e, true);
        again = true;
        continue;
      }
      const made = buildBake(root, e, layers, color, dpr);
      const signature = made.outerHTML;
      if (signature !== e.baked) {
        // (A layer before it, as its live layers would be: what paints before it stays on a layer of its own.)
        const anchor = wrap(layers.box.width, layers.box.height);
        anchor.className = "glass-bake__anchor";
        Object.assign(anchor.style, { left: made.style.left, top: made.style.top, transform: made.style.transform });
        e.host.replaceChildren(anchor, made);
        e.baked = signature;
      }
      for (const el of layers.content ?? []) el.dataset.bakeContent = "";
      e.element.dataset.baked = "";
      setLive(e, false);
    }
    if (again) schedule();
  }

  return {
    register(member) {
      const entry: Entry = { ...member, baked: "", live: false, held: false };
      entries.set(member.element, entry);
      schedule(0);
      return () => {
        if (entries.get(member.element) === entry) entries.delete(member.element);
        delete member.element.dataset.baked;
        delete member.element.dataset.live;
        member.host.replaceChildren();
        schedule();
      };
    },
    touch: () => schedule(),
    hold(element, held) {
      const e = entries.get(element);
      if (!e || e.held === held) return;
      e.held = held;
      if (held) setLive(e, true);
      schedule();
    },
    attach(element) {
      root = element;
      const clear = new WeakMap<Element, number>();
      const mutations = new MutationObserver((records) => {
        let touched = false;
        for (const record of records) {
          const target = record.target.nodeType === Node.ELEMENT_NODE ? (record.target as Element) : record.target.parentElement;
          if (!target || target.closest(".glass-bake, .glass-bake__outer")) continue;
          if (record.type === "attributes" && (record.attributeName === "data-baked" || record.attributeName === "data-live" || record.attributeName === "data-bake-content")) continue;
          if (record.type === "childList" && [...record.addedNodes, ...record.removedNodes].every((n) => n instanceof Element && (n.classList.contains("glass-bake") || n.classList.contains("glass-bake__outer")))) continue;
          // A plain menu source fades its label every frame of an open (opacity and blur: nothing moves). Clear of all glass that's nothing to a bake, and it was a look at every layer each frame and a rebuild of them all after.
          if (record.type === "attributes" && target.closest("[data-menu-source]") && !target.querySelector(".glass-effect")) {
            if (performance.now() < (clear.get(target) ?? 0)) continue;
            const r = target.getBoundingClientRect();
            if (![...entries.values()].some((e) => { const l = e.layers(); return l && hit(r, l.box); })) {
              clear.set(target, performance.now() + CLEAR_FOR);
              continue;
            }
          }
          touched = true;
          const rect = target.getBoundingClientRect();
          for (const e of entries.values()) {
            if (e.live || !e.baked) continue;
            // (Its own label is over it, not under.)
            if (e.element.contains(target) && !e.element.hasAttribute("data-blend-baked") && !target.closest(".glass-bake")) continue;
            const box = e.host.parentElement?.getBoundingClientRect();
            const layers = e.layers();
            if (box && layers && hit(rect, layers.box)) setLive(e, true);
          }
        }
        if (touched) schedule();
      });
      mutations.observe(root, { subtree: true, childList: true, characterData: true, attributes: true });

      const resized = new ResizeObserver(() => schedule());
      resized.observe(root);
      const shown = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible && stale) schedule(0);
      });
      shown.observe(root);
      const used = () => {
        lastUse = performance.now();
        if (timer) schedule();
      };
      window.addEventListener("wheel", used, { capture: true, passive: true });
      window.addEventListener("scroll", used, { capture: true, passive: true });

      return () => {
        clearTimeout(timer);
        mutations.disconnect();
        resized.disconnect();
        shown.disconnect();
        window.removeEventListener("wheel", used, { capture: true });
        window.removeEventListener("scroll", used, { capture: true });
      };
    },
  };
}
