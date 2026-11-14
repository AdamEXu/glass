import type { Material } from "../material";
import type { Rgba } from "./color";
import { glassFilters } from "./filter";
import type { Box, ChannelMap, LiveScene, MaterialMaps } from "./maps";

/**
 * For a container whose members move every frame. Moving a member rewrites only its pieces' boxes, and the regions where
 * members merge are image slots whose contents change. Nothing is rebuilt per frame: a fresh filter (cloned DOM, every
 * map reloaded) is too slow in Chrome.
 */
export class LiveFilter {
  readonly svg: SVGSVGElement;
  private readonly owners: { element: Element; box: Box }[][] = [];
  private readonly placed: string[] = [];
  private readonly slots: Map<string, Element[]>[] = [];
  private readonly filled: { patch: MaterialMaps; x: number; y: number }[] = [];

  constructor(id: string, material: Material, maps: MaterialMaps, tint: Rgba | Rgba[] | null, width: number, height: number) {
    this.svg = glassFilters(id, material, maps, tint, width, height);
    for (const element of this.svg.querySelectorAll("[data-owner]")) {
      const owner = Number(element.getAttribute("data-owner"));
      const n = (name: string) => Number(element.getAttribute(name));
      (this.owners[owner] ??= []).push({ element, box: { x: n("x"), y: n("y"), width: n("width"), height: n("height") } });
    }
    for (const element of this.svg.querySelectorAll("[data-slot]")) {
      const slot = (this.slots[Number(element.getAttribute("data-slot"))] ??= new Map());
      const channel = element.getAttribute("data-channel")!;
      slot.set(channel, [...(slot.get(channel) ?? []), element]);
    }
  }

  place(owner: number, x: number, y: number, sx: number, sy: number) {
    const key = `${x},${y},${sx},${sy}`;
    if (this.placed[owner] === key) return;
    this.placed[owner] = key;
    // A box cut through a device pixel blends its edge row with what's under it, a seam in the map.
    const dpr = window.devicePixelRatio || 1;
    const snap = (v: number) => Math.round(v * dpr) / dpr;
    for (const { element, box } of this.owners[owner] ?? []) {
      const x0 = snap(x + box.x * sx);
      const y0 = snap(y + box.y * sy);
      element.setAttribute("x", String(x0));
      element.setAttribute("y", String(y0));
      element.setAttribute("width", String(snap(x + (box.x + box.width) * sx) - x0));
      element.setAttribute("height", String(snap(y + (box.y + box.height) * sy) - y0));
    }
  }

  resize(width: number, height: number) {
    for (const filter of this.svg.children) {
      filter.setAttribute("width", String(width));
      filter.setAttribute("height", String(height));
    }
  }

  /** `patch` is in pt from its region's origin, placed at (x, y) on the layer. */
  fill(slot: number, patch: MaterialMaps, x: number, y: number) {
    const channels = this.slots[slot];
    const shown = this.filled[slot];
    if (!channels || (shown && shown.patch === patch && shown.x === x && shown.y === y)) return;
    this.filled[slot] = { patch, x, y };
    for (const [channel, elements] of channels) {
      const piece = patch.channels[channel]?.pieces[0];
      if (!piece) continue;
      for (const element of elements) {
        if (shown?.patch !== patch) element.setAttribute("href", piece.image);
        element.setAttribute("x", String(piece.box.x + x));
        element.setAttribute("y", String(piece.box.y + y));
        element.setAttribute("width", String(piece.box.width));
        element.setAttribute("height", String(piece.box.height));
      }
    }
  }
}

export function composeMaps(scene: LiveScene, members: { maps: MaterialMaps; width: number; height: number; tint: number }[], patches: MaterialMaps[], tints: number, tinted: boolean): MaterialMaps {
  const channels: Record<string, ChannelMap> = {};
  for (const name of Object.keys(scene.base.channels)) {
    channels[name] = {
      fill: scene.base.channels[name].fill,
      interiors: members.flatMap((m, owner) => m.maps.channels[name].interiors.map((interior) => ({ ...interior, owner }))),
      pieces: [
        ...members.flatMap((m, owner) => m.maps.channels[name].pieces.map((piece) => ({ ...piece, owner }))),
        ...patches.flatMap((patch, slot) => patch.channels[name].pieces.map((piece) => ({ ...piece, slot }))),
      ],
    };
  }
  for (let i = 0; i < tints; i += 1) {
    const { reach } = scene;
    channels[`tint${i}`] = {
      fill: 0,
      interiors: members.flatMap((m, owner) => (m.tint === i ? [{ box: { x: -reach, y: -reach, width: m.width + 2 * reach, height: m.height + 2 * reach }, level: 255, owner }] : [])),
      pieces: patches.flatMap((patch, slot) => patch.channels[`tint${i}`].pieces.map((piece) => ({ ...piece, slot }))),
    };
  }
  return { ...scene.base, channels: channels as MaterialMaps["channels"], tints, tintLayer: tinted } as MaterialMaps;
}
