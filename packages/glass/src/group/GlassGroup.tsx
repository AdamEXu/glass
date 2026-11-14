"use client";

import { type CSSProperties, createContext, type ReactNode, useContext, useEffect, useMemo, useRef } from "react";
import type { Rgba } from "../engine/color";
import { batchMaps, batchPlacement, batchStacks, type BatchEntry, tintLayerMaps } from "../engine/batch";
import { glassFilters, stagesFor, tintStageFilter } from "../engine/filter";
import { acquireMaps } from "../engine/mapCache";
import type { Margins, MaterialMaps, ShapeGeometry } from "../engine/maps";
import { globalId } from "../internal/ids";
import type { Material } from "../material";

export type GroupMemberSpec = {
  element: HTMLElement;
  material: Material;
  shape: ShapeGeometry;
  tint: Rgba | null;
  ready: (ready: boolean) => void;
};

export type GroupApi = {
  register: (spec: GroupMemberSpec) => () => void;
  /** Members may have moved: re-measure on the next frame. */
  touch: () => void;
  /** A lifted member draws its own layers (pressed, springing back) and the group's leave a hole for it. */
  lift: (element: HTMLElement, lifted: boolean) => void;
};

const GroupContext = createContext<GroupApi | null>(null);
export const useGlassGroup = () => useContext(GroupContext);
/** A group's stacks lie behind its content, so glass under anything opaque there (a list's rows) must draw its own layers. */
export const OutOfGlassGroup = ({ children }: { children?: ReactNode }) => <GroupContext.Provider value={null}>{children}</GroupContext.Provider>;

type Member = GroupMemberSpec & {
  maps: MaterialMaps | null;
  key: string;
  release: () => void;
  lifted: boolean;
  x: number;
  y: number;
};

type Stack = { element: HTMLDivElement; layer: { x: number; y: number; width: number; height: number }; members: Member[]; spans: HTMLElement[]; signature: string };

let nextGroup = 1;

const SCROLL_IDLE = 400;

/**
 * Glass that shares filters while the page scrolls. Scrolling re-filters every glass every frame and Chrome pays per filter
 * (~65 render passes each, whatever the size; 120 Hz has room for about two), so glass with the same frost and glow kernels
 * is drawn by one stack of filter layers per band. At rest each glass goes back to its own filters, so a press only redraws
 * itself. Nothing merges, unlike GlassEffectContainer.
 *
 * The stacks sit at the back of the group: no opaque content between the group and its glass, and glass with its own
 * scroller or transform inside the group must be `standalone`.
 */
export function GlassGroup({ children, className, style }: { children?: ReactNode; className?: string; style?: CSSProperties }) {
  const root = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const members = useRef(new Map<HTMLElement, Member>());
  const stacks = useRef<Stack[]>([]);
  const frame = useRef(0);
  const groupId = useRef(0);

  const api = useMemo<GroupApi>(() => {
    const draw = () => {
      frame.current = 0;
      const container = root.current;
      const parent = host.current;
      if (!container || !parent) return;
      if (!groupId.current) groupId.current = nextGroup++;
      const origin = container.getBoundingClientRect();
      const placed: BatchEntry<Member>[] = [];
      let waiting = false;
      for (const m of members.current.values()) {
        if (!m.element.isConnected) continue;
        if (!m.maps) {
          waiting = true;
          continue;
        }
        // A lifted member's box may be scaled: it keeps the place it had.
        if (!m.element.style.transform) {
          const r = m.element.getBoundingClientRect();
          if (!r.width && !r.height) continue;
          m.x = r.left - origin.left;
          m.y = r.top - origin.top;
        }
        placed.push({ item: m, x: m.x, y: m.y, width: m.shape.width, height: m.shape.height, key: m.key });
      }
      const next = batchStacks(placed);
      const dpr = window.devicePixelRatio || 1;
      const reused = new Set<Stack>();
      const built: Stack[] = [];
      next.forEach((group) => {
        const layer = group.layer;
        const signature = JSON.stringify([layer, group.entries.map((e) => [e.item.key, e.item.tint, e.x, e.y, e.width, e.height, e.item.shape.radius, e.item.shape.continuous])]);
        const old = stacks.current.find((s) => s.signature === signature && !reused.has(s));
        if (old) {
          reused.add(old);
          old.members = group.entries.map((e) => e.item);
          built.push(old);
          return;
        }
        const first = group.entries[0].item;
        const entries = group.entries.map((e) => ({ maps: e.item.maps!, ...batchPlacement(e, layer, first.material, dpr), tint: e.item.tint }));
        const base = batchMaps(entries);
        const id = globalId(`glass-group-${groupId.current}-${nextStack++}`);
        const element = document.createElement("div");
        element.className = "glass-container__glass";
        element.setAttribute("aria-hidden", "true");
        Object.assign(element.style, { position: "absolute", left: `${layer.x}px`, top: `${layer.y}px`, width: `${layer.width}px`, height: `${layer.height}px`, zIndex: "-1", pointerEvents: "none" });
        const defs = document.createElement("div");
        defs.className = "glass-effect__defs";
        defs.appendChild(glassFilters(id, first.material, base, null, layer.width, layer.height));
        const spans: HTMLElement[] = [];
        const addSpan = (filter: string) => {
          const span = document.createElement("span");
          span.className = "glass-effect__layer";
          Object.assign(span.style, { inset: "0", backdropFilter: `url(#${filter})` });
          span.style.setProperty("-webkit-backdrop-filter", `url(#${filter})`);
          spans.push(span);
        };
        for (const stage of stagesFor(base)) addSpan(`${id}-${stage}`);
        // Each tint gets its own layer: lerped in a chain, each would evaluate all of the last twice.
        const tints = new Map<string, Rgba>();
        for (const e of group.entries) if (e.item.tint) tints.set(JSON.stringify(e.item.tint), e.item.tint);
        [...tints.values()].forEach((tint, i) => {
          const filterId = `${id}-tint-${i}`;
          defs.appendChild(tintStageFilter(filterId, first.material, tintLayerMaps(base, entries, tint), tint, layer.width, layer.height));
          addSpan(filterId);
        });
        element.appendChild(defs);
        for (const span of spans) element.appendChild(span);
        built.push({ element, layer, members: group.entries.map((e) => e.item), spans, signature });
      });
      for (const s of stacks.current) if (!reused.has(s)) s.element.remove();
      for (const s of built) if (!s.element.isConnected) parent.appendChild(s.element);
      stacks.current = built;
      for (const s of built) holes(s);
      for (const m of members.current.values()) m.ready(!waiting && !!m.maps);
      container.dataset.ready = waiting ? "false" : "true";
    };
    const schedule = () => {
      if (!frame.current) frame.current = requestAnimationFrame(draw);
    };
    return {
      register(spec) {
        const m: Member = { ...spec, maps: null, key: "", release: () => {}, lifted: false, x: 0, y: 0 };
        members.current.set(spec.element, m);
        const resolution = Math.max(1, Math.round(window.devicePixelRatio || 1));
        const reach = Math.ceil(spec.material.outside) + 2;
        const margins: Margins = { top: reach, right: reach, bottom: reach, left: reach };
        m.release = acquireMaps(spec.material, { shape: spec.shape, margins, resolution, tiled: false }, (maps) => {
          m.maps = maps;
          m.key = JSON.stringify([spec.material.config, maps.blur, maps.glow, maps.chroma, maps.scale]);
          schedule();
        });
        schedule();
        return () => {
          m.release();
          if (members.current.get(spec.element) === m) members.current.delete(spec.element);
          schedule();
        };
      },
      touch: schedule,
      lift(element, lifted) {
        const m = members.current.get(element);
        if (!m || m.lifted === lifted) return;
        m.lifted = lifted;
        for (const s of stacks.current) if (s.members.includes(m)) holes(s);
      },
    };
  }, []);

  useEffect(() => {
    const observer = new ResizeObserver(api.touch);
    if (root.current) observer.observe(root.current);
    // Wheel too: a scroll event arrives a frame late.
    let idle = 0;
    const scrolling = () => {
      clearTimeout(idle);
      if (root.current && !root.current.hasAttribute("data-scrolling") && stacks.current.length) root.current.setAttribute("data-scrolling", "");
      idle = window.setTimeout(() => root.current?.removeAttribute("data-scrolling"), SCROLL_IDLE);
    };
    const options = { capture: true, passive: true };
    window.addEventListener("wheel", scrolling, options);
    window.addEventListener("scroll", scrolling, options);
    return () => {
      observer.disconnect();
      clearTimeout(idle);
      window.removeEventListener("wheel", scrolling, options);
      window.removeEventListener("scroll", scrolling, options);
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, [api]);

  return (
    <GroupContext.Provider value={api}>
      <div ref={root} className={`glass-group${className ? ` ${className}` : ""}`} style={{ position: "relative", isolation: "isolate", ...style }}>
        <div ref={host} className="glass-group__stacks" style={{ display: "contents" }} />
        {children}
      </div>
    </GroupContext.Provider>
  );
}

let nextStack = 1;

/** A clip, so the stack's filters aren't touched. */
function holes(stack: Stack) {
  const lifted = stack.members.filter((m) => m.lifted);
  const reach = (m: Member) => Math.ceil(m.material.outside) + 2;
  const path = lifted.length
    ? `path(evenodd, "M0 0H${stack.layer.width}V${stack.layer.height}H0Z${lifted
        .map((m) => {
          const r = reach(m);
          const x = m.x - stack.layer.x - r;
          const y = m.y - stack.layer.y - r;
          return `M${x} ${y}h${m.shape.width + 2 * r}v${m.shape.height + 2 * r}h${-(m.shape.width + 2 * r)}z`;
        })
        .join("")}")`
    : "";
  for (const span of stack.spans) span.style.clipPath = path;
}
