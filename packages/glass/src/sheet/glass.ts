import { acquireMaps } from "../engine/mapCache";
import { glassFilters, stagesFor } from "../engine/filter";
import type { ChannelMap, MaterialMaps } from "../engine/maps";
import type { Material } from "../material";

const MARGIN = 16;

export type SheetGlassOptions = { material: Material; width: number; tall: number; radius: number; bottomRadius: number; tableSize?: number; frostSize?: number };

export function sheetGlassRequests({ width, tall, radius, bottomRadius, tableSize, frostSize }: Omit<SheetGlassOptions, "material">) {
  const resolution = Math.max(1, Math.round(window.devicePixelRatio || 1));
  const margins = { top: MARGIN, right: MARGIN, bottom: MARGIN, left: MARGIN };
  const shape = (r: number) => ({ width, height: tall, radius: r, continuous: true, lensGrid: 1, ...(tableSize ? { tableSize } : null), ...(frostSize ? { frostSize } : null) });
  const request = (r: number) => ({ shape: shape(r), margins, resolution, tiled: true });
  return [request(radius), request(bottomRadius)] as const;
}

/** The top's pieces from one shape's maps, the bottom's from the other's (its corners, of another radius, drawn last). */
function joined(top: MaterialMaps, bottom: MaterialMaps, middle: number): MaterialMaps {
  const channels: Record<string, ChannelMap> = {};
  for (const [name, map] of Object.entries(top.channels)) {
    const other = bottom.channels[name as keyof MaterialMaps["channels"]];
    const below = other.pieces.filter((p) => p.box.y > middle);
    channels[name] = { ...map, pieces: [...map.pieces.filter((p) => p.box.y <= middle), ...below] };
  }
  return { ...top, channels: channels as MaterialMaps["channels"] };
}

/**
 * A sheet's glass, one stack of filters whose size changes every frame of a drag, as iOS's SDF does, without rebuilding anything: tiled maps (a whole map of this size
 * stalls the compositor, its bytes sent every frame), laid out at the largest size it's glass at. For a smaller one the map pieces of the far edges are placed
 * nearer and the ones between them cut shorter, by their boxes in the filter. Never under a scale: tiles show their seams through one, and a layer off the pixel grid
 * does the same, so the stack only moves by whole device pixels.
 */
export function createSheetGlass(host: HTMLElement, { material, width, tall, radius, bottomRadius, tableSize, frostSize }: SheetGlassOptions, ready: () => void) {
  const [topRequest, bottomRequest] = sheetGlassRequests({ width, tall, radius, bottomRadius, tableSize, frostSize });
  const id = `sheet-glass-${Math.random().toString(36).slice(2)}`;
  const moved: { el: Element; y: number }[] = [];
  const stretched: { el: Element; height: number }[] = [];
  const movedX: { el: Element; x: number }[] = [];
  const stretchedX: { el: Element; width: number }[] = [];
  let spans: HTMLElement[] = [];
  let placedH = NaN;
  let placedW = NaN;
  let placedAt = "";
  let topMaps: MaterialMaps | null = null;
  let bottomMaps: MaterialMaps | null = null;
  const build = () => {
    if (!topMaps || !bottomMaps) return;
    const full = tall + 2 * MARGIN;
    const middle = full / 2;
    const center = width / 2 + MARGIN;
    const maps = joined(topMaps, bottomMaps, middle);
    const defs = document.createElement("div");
    defs.className = "glass-effect__defs";
    defs.setAttribute("aria-hidden", "true");
    const svg = glassFilters(id, material, maps, null, width + 2 * MARGIN, full, { once: true });
    defs.append(svg);
    for (const el of svg.querySelectorAll("feImage, feTile, feFlood[x]")) {
      const y = Number(el.getAttribute("y"));
      const height = Number(el.getAttribute("height"));
      if (y > middle) moved.push({ el, y });
      // (Past their ends a little: the bottom's own pieces, drawn after, cover it, and its corners may be smaller than the top's.)
      else if (y + height > middle) stretched.push({ el, height: height + Math.max(0, radius - bottomRadius) * 1.6 });
      const x = Number(el.getAttribute("x"));
      const w = Number(el.getAttribute("width"));
      if (x > center) movedX.push({ el, x });
      else if (x + w > center) stretchedX.push({ el, width: w });
    }
    spans = stagesFor(maps).map((stage) => {
      const span = document.createElement("span");
      span.className = "glass-effect__layer";
      span.dataset.stage = stage;
      span.setAttribute("aria-hidden", "true");
      const filter = `url(#${id}-${stage})`;
      span.style.cssText = `left:${-MARGIN}px;top:${-MARGIN}px;width:${width + 2 * MARGIN}px;height:${full}px;backdrop-filter:${filter};-webkit-backdrop-filter:${filter}`;
      return span;
    });
    host.replaceChildren(defs, ...spans);
    ready();
  };
  const releaseTop = acquireMaps(material, topRequest, (maps) => {
    topMaps = maps;
    build();
  });
  const releaseBottom = acquireMaps(material, bottomRequest, (maps) => {
    bottomMaps = maps;
    build();
  });
  return {
    /** The glass's frame on screen now, in pt: it lands on whole device pixels. */
    place(x: number, y: number, w: number, h: number) {
      const dpr = window.devicePixelRatio || 1;
      const snap = (v: number) => Math.round(v * dpr) / dpr;
      const left = snap(x);
      const top = snap(y);
      const dw = snap(x + w) - left - width;
      const dh = snap(y + h) - top - tall;
      const at = `translate3d(${left}px, ${top}px, 0)`;
      if (at !== placedAt) {
        placedAt = at;
        host.style.transform = at;
      }
      if (dh !== placedH) {
        placedH = dh;
        for (const { el, y: y0 } of moved) el.setAttribute("y", String(y0 + dh));
        for (const { el, height } of stretched) el.setAttribute("height", String(height + dh));
      }
      if (dw !== placedW) {
        placedW = dw;
        for (const { el, x: x0 } of movedX) el.setAttribute("x", String(x0 + dw));
        for (const { el, width: w0 } of stretchedX) el.setAttribute("width", String(w0 + dw));
      }
    },
    dispose() {
      releaseTop();
      releaseBottom();
      host.replaceChildren();
    },
  };
}
