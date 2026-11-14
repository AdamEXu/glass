"use client";

import { type CSSProperties, useLayoutEffect, useRef, useState } from "react";
import { filterSpace, P3_TO_SRGB, SRGB_TO_P3, subscribeFilterSpace } from "../engine/colorSpace";
import { globalId } from "../internal/ids";
import { useFilterSpace } from "../internal/srgb";
import { VIBRANT, type Scheme } from "./metrics";

/**
 * The glass's vibrant inks. iOS draws them as color matrices of what's under them: the
 * button fill and the secondary text are the glass moved by an offset, a destructive label a tinted copy of it. So here: a
 * backdrop filter with that matrix, its opacity scaling the offset exactly. Text goes in the filter as an alpha image: what
 * isn't ready draws nothing, never the raw ink. Each costs about 3 render passes, the color fused into them.
 */
type Ink = keyof Omit<(typeof VIBRANT)["light"], "primary">;

const SVG = "http://www.w3.org/2000/svg";
const matrix = (values: string, input?: string, result?: string, linear = false) => {
  const el = document.createElementNS(SVG, "feColorMatrix");
  if (input) el.setAttribute("in", input);
  if (linear) el.setAttribute("color-interpolation-filters", "linearRGB");
  el.setAttribute("type", "matrix");
  el.setAttribute("values", values);
  if (result) el.setAttribute("result", result);
  return el;
};

/** The primitives of an ink, reading the backdrop in sRGB, on a P3 display converted there and back. */
function inkPrimitives(filter: SVGFilterElement, scheme: Scheme, ink: Ink) {
  const p3 = filterSpace() === "p3";
  if (p3) filter.appendChild(matrix(P3_TO_SRGB, "SourceGraphic", undefined, true));
  filter.appendChild(matrix(VIBRANT[scheme][ink].join(" "), p3 ? undefined : "SourceGraphic", "ink"));
}

let host: SVGSVGElement | null = null;

/** The fills' filter (one per scheme), made once. */
export function fillFilter(scheme: Scheme): string {
  if (!host) {
    host = document.createElementNS(SVG, "svg");
    host.setAttribute("aria-hidden", "true");
    host.setAttribute("width", "0");
    host.setAttribute("height", "0");
    host.style.position = "absolute";
    document.body.appendChild(host);
    subscribeFilterSpace(() => host?.replaceChildren());
  }
  const id = globalId(`glass-pres-fill-${scheme}-${filterSpace()}`);
  if (!host.querySelector(`#${id}`)) {
    const filter = document.createElementNS(SVG, "filter");
    filter.id = id;
    filter.setAttribute("x", "0");
    filter.setAttribute("y", "0");
    filter.setAttribute("width", "100%");
    filter.setAttribute("height", "100%");
    filter.setAttribute("color-interpolation-filters", "sRGB");
    inkPrimitives(filter, scheme, "fill");
    if (filterSpace() === "p3") filter.appendChild(matrix(SRGB_TO_P3, undefined, undefined, true));
    host.appendChild(filter);
  }
  return `url(#${id})`;
}

/**
 * The inks where backdrop filters can't run them: what each does over the glass's own tone, as plain colours (the offsets
 * taken at the panel's middle gray, the destructive matrix applied to it).
 */
export const PLAIN_INK: Record<Scheme, Record<Ink, string>> = {
  light: { fill: "rgba(0, 0, 0, 0.12)", secondary: "rgba(0, 0, 0, 0.42)", destructive: "rgb(250, 52, 56)" },
  dark: { fill: "rgba(255, 255, 255, 0.13)", secondary: "rgba(255, 255, 255, 0.35)", destructive: "rgb(255, 90, 93)" },
};

/** A button's fill: `opacity` is how much of its offset shows. */
export function VibrantFill({ scheme, vibrant, style, className }: { scheme: Scheme; vibrant: boolean; style?: CSSProperties; className?: string }) {
  const [filter, setFilter] = useState<string | undefined>();
  const space = useFilterSpace();
  useLayoutEffect(() => {
    if (vibrant) setFilter(fillFilter(scheme));
  }, [scheme, space, vibrant]);
  if (!vibrant) return <span aria-hidden="true" className={className} style={{ ...style, background: PLAIN_INK[scheme].fill }} />;
  return <span aria-hidden="true" className={className} style={{ ...style, backdropFilter: filter, WebkitBackdropFilter: filter }} />;
}

/** Inter's ascent, in em. */
const ASCENT = 0.96875;
let nextId = 1;

/** Text's lines as the browser laid them out, from `el`'s text node: each line's string and where it starts. */
function linesOf(el: HTMLElement, k: number): { text: string; x: number; y: number }[] {
  const node = el.firstChild;
  if (!node || node.nodeType !== Node.TEXT_NODE) return [];
  const full = node.textContent ?? "";
  const box = el.getBoundingClientRect();
  const range = document.createRange();
  const lines: { text: string; x: number; y: number }[] = [];
  let start = 0;
  let top = NaN;
  let x = 0;
  for (let i = 0; i < full.length; i += 1) {
    range.setStart(node, i);
    range.setEnd(node, i + 1);
    const rect = range.getClientRects()[0];
    if (!rect || (rect.width === 0 && full[i] === " ")) continue;
    if (Number.isNaN(top) || Math.abs(rect.top - top) * k > 2) {
      if (!Number.isNaN(top)) lines.push({ text: full.slice(start, i).trimEnd(), x, y: top - box.top });
      start = i;
      top = rect.top;
      x = rect.left - box.left;
    }
  }
  if (!Number.isNaN(top)) lines.push({ text: full.slice(start).trimEnd(), x, y: top - box.top });
  return lines;
}

/**
 * Vibrant text: laid out as real text, invisible, and drawn by a backdrop filter through an alpha image of its lines. The
 * layout box is in CSS px at scale 1 (the panel's scale doesn't change it); `size`, `weight` as the text's.
 */
function VibrantText({ id: elementId, scheme, ink, size, weight, lineHeight, children, style, className }: InkProps) {
  const text = useRef<HTMLSpanElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [id] = useState(() => globalId(`glass-pres-ink-${nextId++}`));
  const [ready, setReady] = useState<string | null>(null);
  const space = useFilterSpace();
  useLayoutEffect(() => {
    const el = text.current;
    const host = svg.current;
    if (!el || !host) return;
    let cancelled = false;
    const draw = () => {
      if (cancelled) return;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (!w || !h) return;
      // In its own layout's px: a transform on the way up doesn't change them.
      const scale = window.devicePixelRatio || 1;
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(w * scale);
      canvas.height = Math.ceil(h * scale);
      const ctx = canvas.getContext("2d")!;
      ctx.scale(scale, scale);
      ctx.font = `${weight} ${size}px ${getComputedStyle(el).fontFamily}`;
      ctx.fontKerning = "normal";
      ctx.fillStyle = "#000";
      ctx.textBaseline = "alphabetic";
      const halfLeading = (lineHeight - size * 1.2109375) / 2;
      // Offsets through any transform: scale them back by this box's own.
      const box = el.getBoundingClientRect();
      const factor = w / (box.width || w);
      for (const line of linesOf(el, factor)) ctx.fillText(line.text, line.x * factor, line.y * factor + halfLeading + size * ASCENT);
      const filter = document.createElementNS(SVG, "filter");
      filter.id = `${id}-${space}`;
      for (const [k, v] of Object.entries({ x: "0", y: "0", width: w, height: h, filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" })) filter.setAttribute(k, String(v));
      inkPrimitives(filter, scheme, ink);
      const image = document.createElementNS(SVG, "feImage");
      for (const [k, v] of Object.entries({ href: canvas.toDataURL("image/png"), x: "0", y: "0", width: canvas.width / scale, height: canvas.height / scale, preserveAspectRatio: "none", result: "text" })) image.setAttribute(k, String(v));
      filter.appendChild(image);
      const composite = document.createElementNS(SVG, "feComposite");
      composite.setAttribute("in", "ink");
      composite.setAttribute("in2", "text");
      composite.setAttribute("operator", "in");
      filter.appendChild(composite);
      if (space === "p3") filter.appendChild(matrix(SRGB_TO_P3, undefined, undefined, true));
      host.replaceChildren(filter);
      setReady(`url(#${filter.id})`);
    };
    draw();
    // The layout's real width once the font is in.
    document.fonts?.ready.then(draw);
    return () => {
      cancelled = true;
    };
  }, [children, scheme, ink, size, weight, lineHeight, id, space]);
  return (
    <span id={elementId} className={className} style={style}>
      <svg ref={svg} aria-hidden="true" width="0" height="0" style={{ position: "absolute" }} />
      {ready ? <span aria-hidden="true" className="glass-pres-ink-layer" style={{ backdropFilter: ready, WebkitBackdropFilter: ready }} /> : null}
      <span ref={text} className="glass-pres-ink-text">
        {children}
      </span>
    </span>
  );
}

type InkProps = { id?: string; scheme: Scheme; ink: Ink; size: number; weight: number; lineHeight: number; children: string; style?: CSSProperties; className?: string };

/** Text in a vibrant ink; `vibrant` false: in its plain colour, for where backdrop filters can't run it. */
export function InkText({ vibrant, ...props }: InkProps & { vibrant: boolean }) {
  if (vibrant) return <VibrantText {...props} />;
  return (
    <span id={props.id} className={props.className} style={props.style}>
      <span className="glass-pres-ink-text" data-plain="" style={{ color: PLAIN_INK[props.scheme][props.ink] }}>
        {props.children}
      </span>
    </span>
  );
}
