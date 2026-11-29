import { isStockMaterial, type Material, type PanelLens, type SizeTables } from "../material";
import { clusters, type DistanceTable, distanceTable, type Scene, type SceneSample, type SceneShape, sceneField, sceneSize, tableSizeOf } from "./scene";
import { cornerExtent, edgeDistance, TAIL, TAIL_REACH, type Tail, tailedDistance } from "./shape";

export type ShapeGeometry = {
  /** Shape size in pt. */
  width: number;
  height: number;
  /** Corner radius in pt, already clamped to half the smaller side. */
  radius: number;
  /** SwiftUI `.continuous` corners rather than `.circular`. */
  continuous: boolean;
  /**
   * The size (smaller side, pt) whose measured tables draw it; default the shape's own. Pressed
   * `.interactive()` glass grows but keeps the lens and rim of its resting size, in pt.
   */
  tableSize?: number;
  /**
   * The size whose frost (blur, glow, chroma kernels) it takes, its lens and rim staying its own: the iPhone Duo's tab
   * strip is frosted as a long shape, not a 48 pt one, which has no frost at all.
   */
  frostSize?: number;
  /** A popover's tail: drawn as a patch over the shape's own cut maps (shape.ts tailedDistance). */
  tail?: Tail;
  /**
   * The lens's px per pt, if not LENS_RESOLUTION (fewer bytes per frame, for a large panel that moves).
   */
  lensGrid?: number;
};

export type Blurs = { std: number; weight: number }[];

/**
 * lensX, lensY: displacement (0.5 = none, ±scale/2 pt); cover: depth into the
 * shape as a coarse linear ramp (see COVER_REACH), which `coverMatrix` turns
 * into the pixel's coverage; gain, offset: tone per `coding`; curve: C / 255 +
 * ENCODED_ZERO.
 */
export const MAP_CHANNELS = ["lensX", "lensY", "cover", "gain", "offset", "curve"] as const;
export type MapChannel = (typeof MAP_CHANNELS)[number];

export type MaterialMaps<Image = string> = {
  /** Frost kernel for this size: Gaussian widths (pt) and weights. */
  blur: Blurs;
  /** Glow kernel for this size: Gaussian widths (pt) and weights. */
  glow: Blurs;
  /** A panel's lens (ui/material/panel.ts). */
  panel?: PanelLens;
  /** Chroma kernel for this size (std 0 = unblurred); the weights sum to the chroma gain. */
  chroma: Blurs;
  /** How chroma's gain falls with the backdrop's luma (SizeTables.chromaFall); 0: not at all. */
  chromaFall: number;
  /**
   * Each channel as gray images (URLs) over constants. Chrome color-manages
   * feImage inputs from sRGB into the display's space (Display P3 on Macs),
   * which would rewrite colored data; a gray stays exactly gray under sRGB ↔
   * P3 (same white point and transfer curve).
   */
  channels: Record<MapChannel, ChannelMap<Image>> & Record<string, ChannelMap<Image>>;
  /** Tint weight channels `tint0`.. (containers whose members' tints differ), else 0. */
  tints: number;
  /**
   * Tint as a filter layer of its own, for glass that redraws every frame: a lerp reads its input twice, and Chrome
   * evaluates what's under it twice, so inside the finish it costs a second finish (~40 render passes).
   */
  tintLayer?: boolean;
  /** feColorMatrix values from the cover ramp to coverage, antialiased over one filter pixel. */
  coverMatrix: string;
  /** The same coverage in alpha, with color 0. */
  coverAlphaMatrix: string;
  /** feDisplacementMap scale, in pt. */
  scale: number;
  coding: ToneEncoding;
};

/**
 * How a material's tone tables fit the 8-bit map: gain as A / gainRange (clear
 * glass's rim reaches 1.5), offset as B / (255 offsetRange) + toneOffset
 * (outlines go below 0; Tint Amount 100% reaches 219). Sized per material so
 * the common case keeps full 1/255 steps.
 */
export type ToneEncoding = { gainRange: number; offsetRange: number; toneOffset: number; curveRange?: number };

const toneEncodings = new WeakMap<Material, ToneEncoding>();

export function toneEncoding(material: Material): ToneEncoding {
  const stock = isStockMaterial(material);
  const known = stock ? toneEncodings.get(material) : undefined;
  if (known) return known;
  const tables = Object.values(material.sizes);
  const gains = tables.flatMap((t) => [...t.A0, ...t.A1]);
  const offsets = tables.flatMap((t) => [...t.B0, ...t.B1]);
  const low = Math.min(0, ...offsets);
  const offsetRange = Math.max(1, ((Math.max(...offsets) - low) / 255) * 1.02);
  // Rim gains a hair over 1 are fit noise that clamping at 1 renders better; widen only for real excess.
  const maxGain = Math.max(...gains);
  const gainRange = maxGain > 1.05 ? maxGain * 1.01 : 1;
  const encoding = { gainRange, offsetRange, toneOffset: -low / (255 * offsetRange) + 0.005, ...(material.curveRange ? { curveRange: material.curveRange } : null) };
  if (stock) toneEncodings.set(material, encoding);
  return encoding;
}
/**
 * Signed values (tone curve, chroma) are stored around 128/255, which is exact
 * in Chrome's 8-bit filter intermediates; 0.5 itself would round.
 */
export const ENCODED_ZERO = 128 / 255;

export type Box = { x: number; y: number; width: number; height: number };

/**
 * A map channel as Chrome gets it. Chrome re-sends every map pixel with each
 * compositor frame while anything on the page animates (renderer → GPU
 * process, once per use of the map in the filter graph), so a map is cut
 * where it stops changing: corners as images, straight edges as one row or
 * column of pixels repeated along the edge, the inside and outside as
 * constants. A large panel then costs about what a button does.
 */
export type ChannelMap<Image = string> = {
  /** 8-bit level outside every piece and the interior. */
  fill: number;
  /** Deep inside the shapes the channel is constant: these levels over their boxes (pieces draw over them). */
  interiors: { box: Box; level: number; owner?: number }[];
  pieces: MapPiece<Image>[];
};

/**
 * An image drawn into `box` (pt). With `tile`, `box` is one pixel row or
 * column that feTile repeats across `tile`, pixel for pixel; without, the
 * image is stretched over `box`.
 */
export type MapPiece<Image = string> = {
  image: Image;
  box: Box;
  tile?: Box;
  /** On a moving container's filter (engine/liveFilter.ts): the member it moves with, or the patch slot it is. */
  owner?: number;
  slot?: number;
};

export type GrayImage = { width: number; height: number; data: Uint8ClampedArray };

const grayImage = (width: number, height: number): GrayImage => ({ width, height, data: new Uint8ClampedArray(width * height) });

/**
 * How far (pt) the filtered layer extends past the shape on each side.
 */
export type Margins = { top: number; right: number; bottom: number; left: number };

/**
 * The cover ramp spans depths ±COVER_REACH pt at COVER_RESOLUTION px per pt:
 * linear, so Chrome's (bicubic) upsampling of it is exact except within two
 * cells of where it clamps, far from the edge. 8-bit steps of 0.03 pt.
 */
const COVER_REACH = 4;
const COVER_RESOLUTION = 1;

/**
 * Lens maps are rasterized at most this many px per pt and upsampled by the
 * filter: they are used ~16 times a frame (Chrome evaluates the displaced
 * image once per use of everything downstream of it), so they were most of
 * what the renderer re-sends per frame. Against full-resolution maps: glass
 * MAE ≤ 0.45 at 2x and 3x, up to 1.1 for clear glass over thin black lines
 * (web/scripts/glass-static.mjs, tools/static_diff.py).
 */
const LENS_RESOLUTION = 1.5;

/**
 * Rasterize the lens and tone maps for a shape drawn `margin` pt inside a
 * layer, at `resolution` pixels per pt (the lens at up to LENS_RESOLUTION).
 */
export function rasterizeMaps(
  material: Material,
  shape: ShapeGeometry,
  margin: Margins,
  resolution: number,
  /** Cut the maps where they stop changing (glass drawn 1:1); else one image per map. */
  tiled = true,
): MaterialMaps<GrayImage> {
  const setup = materialSetup(material, shape.tableSize ?? Math.min(shape.width, shape.height), undefined, undefined, shape.frostSize);
  const maps = shapeMaps(setup, shape, margin, resolution, tiled);
  return assemble(setup, [maps], resolution, 0);
}

/**
 * The maps of a glass container (engine/scene.ts) on a layer `layer` pt in
 * size (the scene's coordinates are the layer's). Members far enough apart
 * not to blend are cut as single shapes are; each group that blends is drawn
 * as whole images of its merged field. With `tints` > 0, members' tints are
 * blended across the shape as weight maps `tint0`.., one per tint.
 */
export function rasterizeScene(
  material: Material,
  scene: Scene,
  layer: { width: number; height: number },
  resolution: number,
  tints = 0,
  /** Merged groups' tone maps at this many px per pt at most (frames of an animation: 1, which motion hides). */
  detail = resolution,
): MaterialMaps<GrayImage> {
  // One material for the container, sized by its largest member: its blurs and its tone (a dark 50 pt circle
  // next to a 120 pt panel takes the panel's darker curve, as iOS draws it: look-dark 4.28 -> 3.34 MAE, on dots
  // 3.00 -> 1.29). Each member keeps its own lens (a capsule next to a panel still refracts like a capsule), on a
  // displacement scale they share.
  const sized = (size: number, scale?: number) => materialSetup(material, size, scale);
  const own = scene.shapes.map((shape) => sized(tableSizeOf(shape)));
  const scale = Math.max(...own.map((s) => s.scale), sized(sceneSize(scene.shapes)).scale);
  const setup = sized(sceneSize(scene.shapes), scale);
  const members = scene.shapes.map((shape) => materialSetup(material, tableSizeOf(shape), scale, sceneSize(scene.shapes)));
  const reach = Math.max(setup.toneReach, ...members.map((m) => m.toneReach), COVER_REACH) + 1;
  const groups = clusters(scene.shapes, scene.smoothness, reach);
  const parts: TiledMaps[] = [];
  const tintMaps: TiledMap[] = [];
  for (const group of groups) {
    const shapes = group.map((i) => scene.shapes[i]);
    const bounds = boundsOf(shapes);
    const sameTint = shapes.every((shape) => shape.tint === shapes[0].tint);
    if (shapes.length === 1) {
      const shape = shapes[0];
      const margin = { left: shape.x, top: shape.y, right: layer.width - shape.x - shape.width, bottom: layer.height - shape.y - shape.height };
      parts.push(shapeMaps(members[group[0]], shape, margin, resolution, true));
    } else {
      const own = group.map((i) => members[i]);
      const field = sceneField(shapes, scene.smoothness, own.map((m) => m.tables.pull), 0);
      let tinted: ReturnType<typeof sceneField> | null = null;
      const image = (res: number, region: Box, count: number, outside: number, inside: number, value: (f: SceneSample, out: Float64Array) => void, sampled = field) =>
        fieldImage(sampled, layer, res, region, count, outside, inside, value);
      const lensResolution = Math.min(resolution, LENS_RESOLUTION);
      const toneReach = Math.max(...own.map((m) => m.toneReach));
      parts.push({
        lens: image(lensResolution, grow(bounds, 2 / lensResolution), 2, 0, Math.max(...own.map((m) => m.lensDepth)), (f, out) => {
          const depth = depthOf(f);
          for (let i = 0; i < f.members.length; i += 1) if (f.members[i] > 1e-4) own[i].lensAdd(depth, f.lx, f.ly, f.members[i], out);
        }),
        cover: image(COVER_RESOLUTION, grow(bounds, COVER_REACH + 2), 1, COVER_REACH, COVER_REACH, (f, out) => {
          out[0] = 0.5 - f.distance / (2 * COVER_REACH);
        }),
        tone: image(Math.min(resolution, detail), grow(bounds, toneReach + 3 / resolution), 3, toneReach, Math.max(...own.map((m) => m.toneDepth)), (f, out) => {
          const depth = depthOf(f);
          for (let i = 0; i < f.members.length; i += 1) if (f.members[i] > 1e-4) own[i].toneAdd(depth, f.ny, f.members[i], out);
        }),
      });
      if (tints && !sameTint) {
        tinted ??= sceneField(shapes, scene.smoothness, own.map((m) => m.tables.pull), tints);
        tintMaps.push(image(COVER_RESOLUTION, grow(bounds, COVER_REACH + 2), tints, Infinity, Infinity, (f, out) => out.set(f.tints), tinted));
        continue;
      }
    }
    // One tint (or none) over the whole group: a constant.
    if (tints && shapes[0].tint >= 0) {
      const levels = Array.from({ length: tints }, (_, i) => (i === shapes[0].tint ? 1 : 0));
      tintMaps.push({ interior: { box: grow(bounds, reach), levels }, pieces: [] });
    }
  }
  const maps = assemble(setup, parts, resolution, tints);
  for (let i = 0; i < tints; i += 1) {
    maps.channels[`tint${i}`] = {
      fill: 0,
      interiors: tintMaps.flatMap((m) => (m.interior && m.interior.levels[i] > 0 ? [{ box: m.interior.box, level: encode(m.interior.levels[i]) }] : [])),
      pieces: tintMaps.flatMap((m) => m.pieces.map(({ images, box }) => ({ image: images[i], box }))),
    };
  }
  return maps;
}

/**
 * A whole image of a merged field over `region`, each map as far out as it reaches, written straight into the image
 * (this runs per pixel). Blocks of BLOCK px wholly past a map's reach outside, or past where it stops changing inside,
 * take the value at their center (the field changes at most FIELD_LIPSCHITZ pt per pt).
 */
function fieldImage(
  field: (x: number, y: number) => SceneSample,
  layer: { width: number; height: number },
  res: number,
  region: Box,
  count: number,
  outside: number,
  inside: number,
  value: (f: SceneSample, out: Float64Array) => void,
): TiledMap {
  const x0 = Math.max(0, Math.floor(region.x * res));
  const y0 = Math.max(0, Math.floor(region.y * res));
  const x1 = Math.min(Math.round(layer.width * res), Math.ceil((region.x + region.width) * res));
  const y1 = Math.min(Math.round(layer.height * res), Math.ceil((region.y + region.height) * res));
  const width = Math.max(1, x1 - x0);
  const height = Math.max(1, y1 - y0);
  const slack = (BLOCK / res) * Math.SQRT1_2 * FIELD_LIPSCHITZ;
  const images = Array.from({ length: count }, () => grayImage(width, height));
  const out = new Float64Array(count);
  const put = (index: number) => {
    for (let k = 0; k < count; k += 1) images[k].data[index] = Math.round(Math.min(1, Math.max(0, out[k])) * 255);
  };
  for (let by = 0; by < height; by += BLOCK) {
    for (let bx = 0; bx < width; bx += BLOCK) {
      const bw = Math.min(BLOCK, width - bx);
      const bh = Math.min(BLOCK, height - by);
      const center = field((x0 + bx + bw / 2) / res, (y0 + by + bh / 2) / res);
      const constant = center.distance - slack > outside || center.distance + slack < -inside;
      if (constant) {
        out.fill(0);
        value(center, out);
      }
      for (let j = by; j < by + bh; j += 1) {
        for (let i = bx; i < bx + bw; i += 1) {
          if (!constant) {
            out.fill(0);
            value(field((x0 + i + 0.5) / res, (y0 + j + 0.5) / res), out);
          }
          put(j * width + i);
        }
      }
    }
  }
  return { interior: null, pieces: [{ images, box: { x: x0 / res, y: y0 / res, width: width / res, height: height / res } }] };
}

const grow = (b: Box, by: number): Box => ({ x: b.x - by, y: b.y - by, width: b.width + 2 * by, height: b.height + 2 * by });

/**
 * What a moving container shares across frames. A member's maps don't depend on where it is, so they are built once
 * (`rasterizeMember`, boxes relative to its top-left) and only placed; two members interact only where boxes grown by
 * `patchReach` overlap, so only those regions need the merged field each frame (`rasterizePatch`).
 */
export type LiveScene = {
  scale: number;
  toneSize: number;
  /** How far past a shape its tone reaches (pt). */
  reach: number;
  /** Everything but the map pieces: kernels, coding, coverage matrices. */
  base: MaterialMaps<GrayImage>;
};

export function liveScene(material: Material, shapes: SceneShape[], resolution: number): LiveScene {
  const toneSize = sceneSize(shapes);
  const scale = Math.max(materialSetup(material, toneSize).scale, ...shapes.map((shape) => materialSetup(material, tableSizeOf(shape)).scale));
  const setup = materialSetup(material, toneSize, scale);
  const members = shapes.map((shape) => materialSetup(material, tableSizeOf(shape), scale, toneSize));
  return { scale, toneSize, reach: Math.max(setup.toneReach, ...members.map((m) => m.toneReach), COVER_REACH) + 1, base: assemble(setup, [], resolution, 0) };
}

export type MemberMapRequest = { width: number; height: number; radius: number; continuous: boolean; tableSize: number; toneSize: number; scale: number };

/** One member's maps: pieces and interiors in pt from its top-left corner. */
export function rasterizeMember(material: Material, member: MemberMapRequest, resolution: number): MaterialMaps<GrayImage> {
  const setup = materialSetup(material, member.tableSize, member.scale, member.toneSize);
  const pad = Math.ceil(Math.max(setup.toneReach, COVER_REACH)) + 4;
  const margin = { left: pad, top: pad, right: pad, bottom: pad };
  const maps = assemble(setup, [shapeMaps(setup, member, margin, resolution, true)], resolution, 0);
  for (const channel of Object.values(maps.channels)) {
    for (const interior of channel.interiors) interior.box = shifted(interior.box, -pad);
    for (const piece of channel.pieces) {
      piece.box = shifted(piece.box, -pad);
      if (piece.tile) piece.tile = shifted(piece.tile, -pad);
    }
  }
  // (Not coverage: at 1 px per pt it has few pixels to lose, and every piece is a primitive more.)
  for (const name of ["lensX", "lensY", "gain", "offset", "curve"] as const) cullConstants(maps.channels[name], member.width, member.height);
  return maps;
}

/** Culled images are cut into blocks of this many px. */
const CULL_BLOCK = 32;

/**
 * Chrome re-sends every map pixel of every filter on the page with each compositor frame (~2.5 ns per px, per use), and
 * that, not the GPU, kept a drag with other glass on screen from 120 Hz. Most of a corner image of round glass is a
 * constant: the outside's level or, deep inside, the shape's. So blocks at those levels go, leaving the rest as runs of
 * blocks, and the shape's level lies under them all as a constant. Exact: pixels only go where the same level shows through.
 */
function cullConstants(channel: ChannelMap<GrayImage>, width: number, height: number) {
  const whole = channel.pieces.filter((piece) => !piece.tile);
  if (!whole.length) return;
  const levelAt = (piece: MapPiece<GrayImage>, x: number, y: number) => {
    const { box, image } = piece;
    const px = Math.floor(((x - box.x) / box.width) * image.width);
    const py = Math.floor(((y - box.y) / box.height) * image.height);
    return px >= 0 && py >= 0 && px < image.width && py < image.height ? image.data[py * image.width + px] : null;
  };
  let found: number | null = channel.interiors[0]?.level ?? null;
  if (found === null) for (const piece of whole) found ??= levelAt(piece, width / 2 - 0.01, height / 2 - 0.01);
  if (found === null) return;
  const inner = found;
  channel.interiors.push({ box: { x: 0, y: 0, width, height }, level: inner });
  const kept: MapPiece<GrayImage>[] = channel.pieces.filter((piece) => piece.tile);
  for (const piece of whole) {
    const { image, box } = piece;
    const sx = box.width / image.width;
    const sy = box.height / image.height;
    const droppable = (bx: number, by: number, bw: number, bh: number) => {
      const first = image.data[by * image.width + bx];
      for (let j = by; j < by + bh; j += 1) for (let i = bx; i < bx + bw; i += 1) if (image.data[j * image.width + i] !== first) return false;
      const x0 = box.x + bx * sx;
      const y0 = box.y + by * sy;
      const x1 = x0 + bw * sx;
      const y1 = y0 + bh * sy;
      const inside = x0 >= 0 && y0 >= 0 && x1 <= width && y1 <= height;
      const outside = x1 <= 0 || y1 <= 0 || x0 >= width || y0 >= height;
      return (inside && first === inner) || (outside && first === channel.fill);
    };
    if (image.width <= CULL_BLOCK && image.height <= CULL_BLOCK) {
      kept.push(piece);
      continue;
    }
    for (let by = 0; by < image.height; by += CULL_BLOCK) {
      const bh = Math.min(CULL_BLOCK, image.height - by);
      let run = -1;
      const flush = (end: number) => {
        if (run < 0) return;
        const cut = grayImage(end - run, bh);
        for (let j = 0; j < bh; j += 1) cut.data.set(image.data.subarray((by + j) * image.width + run, (by + j) * image.width + end), j * (end - run));
        kept.push({ ...piece, image: cut, box: { x: box.x + run * sx, y: box.y + by * sy, width: (end - run) * sx, height: bh * sy } });
        run = -1;
      };
      for (let bx = 0; bx < image.width; bx += CULL_BLOCK) {
        const bw = Math.min(CULL_BLOCK, image.width - bx);
        if (droppable(bx, by, bw, bh)) flush(bx);
        else if (run < 0) run = bx;
      }
      flush(image.width);
    }
  }
  channel.pieces = kept;
}

const shifted = (box: Box, by: number): Box => ({ ...box, x: box.x + by, y: box.y + by });

/** In a worker: members' distance tables, for the frames of a drag (a member's own doesn't change as it moves). */
const distanceTables = new Map<string, DistanceTable>();

export type PatchRequest = {
  /** The members that reach `region`, in the container's order, on the layer's coordinates. */
  shapes: SceneShape[];
  smoothness: number;
  region: Box;
  layer: { width: number; height: number };
  toneSize: number;
  scale: number;
  tints: number;
  detail: number;
};

/** The merged field over `region`, as map pieces in layer pt. */
export function rasterizePatch(material: Material, patch: PatchRequest, resolution: number): MaterialMaps<GrayImage> {
  const own = patch.shapes.map((shape) => materialSetup(material, tableSizeOf(shape), patch.scale, patch.toneSize));
  const tableFor = (shape: SceneShape) => {
    const key = `${shape.width}x${shape.height}x${shape.radius}x${patch.smoothness}`;
    let table = distanceTables.get(key);
    if (table) {
      distanceTables.delete(key);
      distanceTables.set(key, table);
      return table;
    }
    if (distanceTables.size >= 16) distanceTables.delete(distanceTables.keys().next().value!);
    distanceTables.set(key, (table = distanceTable(shape, patch.smoothness + 48)));
    return table;
  };
  const field = sceneField(patch.shapes, patch.smoothness, own.map((m) => m.tables.pull), 0, tableFor);
  const image = (res: number, count: number, outside: number, inside: number, value: (f: SceneSample, out: Float64Array) => void, sampled = field) =>
    fieldImage(sampled, patch.layer, res, patch.region, count, outside, inside, value);
  const toneReach = Math.max(...own.map((m) => m.toneReach));
  const part: TiledMaps = {
    // A moving merge: the lens at 1 px per pt, tone at `detail` (it shows at full detail once at rest).
    lens: image(Math.min(resolution, LENS_RESOLUTION, patch.detail), 2, 0, Math.max(...own.map((m) => m.lensDepth)), (f, out) => {
      const depth = depthOf(f);
      for (let i = 0; i < f.members.length; i += 1) if (f.members[i] > 1e-4) own[i].lensAdd(depth, f.lx, f.ly, f.members[i], out);
    }),
    cover: image(COVER_RESOLUTION, 1, COVER_REACH, COVER_REACH, (f, out) => {
      out[0] = 0.5 - f.distance / (2 * COVER_REACH);
    }),
    tone: image(Math.min(resolution, patch.detail), 3, toneReach, Math.max(...own.map((m) => m.toneDepth)), (f, out) => {
      const depth = depthOf(f);
      for (let i = 0; i < f.members.length; i += 1) if (f.members[i] > 1e-4) own[i].toneAdd(depth, f.ny, f.members[i], out);
    }),
  };
  const maps = assemble(materialSetup(material, patch.toneSize, patch.scale), [part], resolution, patch.tints);
  if (patch.tints) {
    const tinted = sceneField(patch.shapes, patch.smoothness, own.map((m) => m.tables.pull), patch.tints, tableFor);
    const weights = image(COVER_RESOLUTION, patch.tints, Infinity, Infinity, (f, out) => out.set(f.tints), tinted);
    for (let i = 0; i < patch.tints; i += 1) maps.channels[`tint${i}`] = { fill: 0, interiors: [], pieces: weights.pieces.map(({ images, box }) => ({ image: images[i], box })) };
  }
  return maps;
}

/** Merged images are filled in blocks of this many px where a map is constant over them. */
const BLOCK = 8;
/**
 * How fast (pt per pt) a merged field can change: a smooth minimum of
 * distances moves no faster than they do, but its width varies with the
 * normals' angle; with room for that.
 */
const FIELD_LIPSCHITZ = 1.5;

/**
 * Distance for the lens and tone in a merged group: the field over its
 * gradient's length, the first-order distance to the outline. Where two
 * shapes' gradients cancel (the middle of a bridge) the field itself is only
 * a little below 0, which would put rim light all through the neck.
 */
const depthOf = (f: SceneSample) => (f.distance < 0 ? f.distance / Math.max(f.g, 0.05) : f.distance);

const boundsOf = (shapes: { x: number; y: number; width: number; height: number }[]): Box => {
  const x = Math.min(...shapes.map((s) => s.x));
  const y = Math.min(...shapes.map((s) => s.y));
  return { x, y, width: Math.max(...shapes.map((s) => s.x + s.width)) - x, height: Math.max(...shapes.map((s) => s.y + s.height)) - y };
};

type MaterialSetup = ReturnType<typeof materialSetup>;

type PreparedMaterial = {
  tables: SizeTables;
  scale: number;
  coding: ToneEncoding;
  neutral: number[];
  toneReach: number;
  lensDepth: number;
  toneDepth: number;
};

const preparedMaterials = new WeakMap<Material, Map<string, PreparedMaterial>>();
const PREPARED_MATERIAL_LIMIT = 64;

function prepareMaterial(material: Material, size: number, toneSize: number, frostSize?: number): PreparedMaterial {
  const stock = isStockMaterial(material);
  let cache: Map<string, PreparedMaterial> | undefined;
  const key = JSON.stringify([size, toneSize, frostSize ?? null]);
  if (stock) {
    cache = preparedMaterials.get(material);
    if (!cache) preparedMaterials.set(material, (cache = new Map()));
    const known = cache.get(key);
    if (known) {
      cache.delete(key);
      cache.set(key, known);
      return known;
    }
  }
  const frost = frostSize === undefined ? null : tablesForSize(material, frostSize);
  const lensTables = tablesForSize(material, size);
  const toned = toneSize === size ? lensTables : { ...tablesForSize(material, toneSize), displacement: lensTables.displacement, pull: lensTables.pull };
  const tables = frost ? { ...toned, blur: frost.blur, glow: frost.glow, chroma: frost.chroma, chromaFall: frost.chromaFall } : toned;
  const scale = tables.panel?.scale ?? Math.ceil(Math.max(...tables.displacement.map(Math.abs), 1) * 2 + 2);
  const coding = toneEncoding(material);
  const curveRange = coding.curveRange ?? 1;
  const neutral = [1 / coding.gainRange, coding.toneOffset, ENCODED_ZERO].map(encode);
  const toneTables = [tables.A0, tables.A1, tables.B0, tables.B1, tables.C0, tables.C1];
  const firstChange = Math.min(...toneTables.map((table) => table.findIndex((value) => value !== table[0])).filter((i) => i >= 0));
  const firstValues = [tables.A0[0] / coding.gainRange, tables.B0[0] / (255 * coding.offsetRange) + coding.toneOffset, tables.C0[0] / (255 * curveRange) + ENCODED_ZERO];
  const startsNeutral =
    tables.A0[0] === tables.A1[0] && tables.B0[0] === tables.B1[0] && tables.C0[0] === tables.C1[0] && firstValues.every((v, i) => encode(v) === neutral[i]);
  const toneReach = startsNeutral && Number.isFinite(firstChange) ? material.outside - (firstChange - 0.5) * material.depthStep : material.outside;
  const lensDepth = tables.displacement.length * material.depthStep + 1;
  const tails = toneTables.map((table) => table[table.length - 1]);
  const toneSettles = tails[0] === tails[1] && tails[2] === tails[3] && tails[4] === tails[5];
  const lastChange = Math.max(...toneTables.map((table) => table.findLastIndex((value, i) => i > 0 && value !== table[i - 1])));
  const toneDepth = toneSettles ? (lastChange + 1) * material.depthStep - material.outside + 1 : Infinity;
  const prepared = { tables, scale, coding, neutral, toneReach, lensDepth, toneDepth };
  if (cache) {
    cache.set(key, prepared);
    if (cache.size > PREPARED_MATERIAL_LIMIT) cache.delete(cache.keys().next().value!);
  }
  return prepared;
}

/** A material's tables for a size, and the lens and tone maps as functions of depth and direction. */
/** `toneSize`: take the tone tables of another size (a container member: the container's), the lens keeps `size`. */
function materialSetup(material: Material, size: number, sharedScale?: number, toneSize = size, frostSize?: number) {
  const prepared = prepareMaterial(material, size, toneSize, frostSize);
  const { tables, coding, neutral, toneReach, lensDepth, toneDepth } = prepared;
  const scale = sharedScale ?? prepared.scale;
  const curveRange = coding.curveRange ?? 1;
  const { depthStep, outside, anglePower } = material;

  // Lens: displacement along the sampling direction (none outside the shape).
  const lensAt = (distance: number, dx: number, dy: number): number[] => {
    const depth = -distance;
    const magnitude = depth > -(tables.panel?.bleed ?? 0) ? sample(tables.displacement, depth / depthStep - 0.5) : 0;
    return [0.5 + dx * (magnitude / scale), 0.5 + dy * (magnitude / scale)];
  };
  // Tone, neutral `outside` pt out (and as far in as the tables stay at their first value).
  const toneAt = (distance: number, ny: number): number[] => {
    const depth = -distance;
    let gain = 1;
    let offset = 0;
    let curve = 0;
    if (depth > -outside) {
      const at = (depth + outside) / depthStep - 0.5;
      const weight = Math.abs(ny) ** anglePower;
      gain = mix(sample(tables.A0, at), sample(tables.A1, at), weight);
      offset = mix(sample(tables.B0, at), sample(tables.B1, at), weight);
      curve = mix(sample(tables.C0, at), sample(tables.C1, at), weight);
    }
    return [gain / coding.gainRange, offset / (255 * coding.offsetRange) + coding.toneOffset, curve / (255 * curveRange) + ENCODED_ZERO];
  };
  // The same, `weight` of it added into `out` (merged groups, per pixel: no arrays made).
  const lensAdd = (distance: number, dx: number, dy: number, weight: number, out: Float64Array) => {
    const depth = -distance;
    const magnitude = depth > 0 ? sample(tables.displacement, depth / depthStep - 0.5) / scale : 0;
    out[0] += weight * (0.5 + dx * magnitude);
    out[1] += weight * (0.5 + dy * magnitude);
  };
  const toneAdd = (distance: number, ny: number, weight: number, out: Float64Array) => {
    const depth = -distance;
    let gain = 1;
    let offset = 0;
    let curve = 0;
    if (depth > -outside) {
      const at = (depth + outside) / depthStep - 0.5;
      const a = Math.abs(ny);
      const w = anglePower === 3 ? a * a * a : a ** anglePower;
      gain = mix(sample(tables.A0, at), sample(tables.A1, at), w);
      offset = mix(sample(tables.B0, at), sample(tables.B1, at), w);
      curve = mix(sample(tables.C0, at), sample(tables.C1, at), w);
    }
    out[0] += weight * (gain / coding.gainRange);
    out[1] += weight * (offset / (255 * coding.offsetRange) + coding.toneOffset);
    out[2] += weight * (curve / (255 * curveRange) + ENCODED_ZERO);
  };
  return { material, tables, scale, coding, neutral, lensAt, toneAt, lensAdd, toneAdd, toneReach, lensDepth, toneDepth };
}

type TiledMaps = { lens: TiledMap; cover: TiledMap; tone: TiledMap };

/** The lens, cover, and tone maps of one shape drawn `margin` pt inside a layer. */
function shapeMaps(setup: MaterialSetup, shape: ShapeGeometry, margin: Margins, resolution: number, tiled: boolean): TiledMaps {
  const { tables, lensAt, toneAt, toneReach, lensDepth, toneDepth } = setup;
  const halfWidth = shape.width / 2;
  const halfHeight = shape.height / 2;
  const outline = { halfWidth, halfHeight, radius: shape.radius, continuous: shape.continuous };
  const distanceTo = edgeDistance(outline);
  const lensOf = (field: typeof distanceTo) => (x: number, y: number): number[] => {
    const { distance, nx, ny } = field(x, y);
    // Sampling direction: the inward normal, pulled toward the center in the shape's own unit square.
    const dx = -nx - (tables.pull * x) / halfWidth;
    const dy = -ny - (tables.pull * y) / halfHeight;
    const length = Math.hypot(dx, dy) || 1;
    return lensAt(distance, dx / length, dy / length);
  };
  const toneOf = (field: typeof distanceTo) => (x: number, y: number): number[] => {
    const { distance, ny } = field(x, y);
    return toneAt(distance, ny);
  };
  const coverOf = (field: typeof distanceTo) => (x: number, y: number) => [0.5 - field(x, y).distance / (2 * COVER_REACH)];
  const lens = lensOf(distanceTo);
  const tone = toneOf(distanceTo);
  const lensResolution = Math.min(resolution, shape.lensGrid ?? LENS_RESOLUTION);
  // With a pull toward the center, the lens turns along each edge: sample it every LENS_ALONG pt there.
  // Deep inside, the lens leaves a remainder of a few hundredths of a pt (an 8-bit step or so): taken as
  // none. Drawing a coarse image of it over the inside cost more GPU time than all the rest of the lens.
  const maps = {
    lens: rasterizeTiled(shape, margin, lensResolution, 0, tiled ? lensDepth : Infinity, lens, {
      along: tables.pull > 0 ? LENS_ALONG : Infinity,
      interior: [0.5, 0.5],
    }),
    cover: rasterizeTiled(shape, margin, COVER_RESOLUTION, COVER_REACH, tiled ? COVER_REACH : Infinity, coverOf(distanceTo), {
      along: Infinity,
    }),
    tone: rasterizeTiled(shape, margin, resolution, toneReach + 1 / resolution, tiled ? toneDepth : Infinity, tone, { along: Infinity, tile: true }),
  };
  if (shape.tail) {
    // The cut maps are the shape's alone (a straight edge is sampled at its middle: where a tail would be); the tail's its own
    // patch over them, as far in as each map stops changing, as far out as it reaches.
    const tailed = tailedDistance(outline, shape.tail);
    maps.lens.pieces.push(tailPatch(shape, margin, lensResolution, 0, Math.min(lensDepth, TAIL_REACH, shape.width, shape.height), lensOf(tailed)));
    maps.cover.pieces.push(tailPatch(shape, margin, COVER_RESOLUTION, COVER_REACH + 2, COVER_REACH + 2, coverOf(tailed)));
    maps.tone.pieces.push(tailPatch(shape, margin, resolution, toneReach + 1 / resolution, Math.min(toneDepth, TAIL_REACH, shape.width, shape.height), toneOf(tailed)));
  }
  return maps;
}

/** A whole image of `map` around the tail, on the layer's pixel grid. */
function tailPatch(shape: ShapeGeometry, margin: Margins, resolution: number, reach: number, depth: number, map: (x: number, y: number) => number[]): TiledMap["pieces"][number] {
  const { side, at } = shape.tail!;
  const across = TAIL.halfBase + TAIL.fillet + reach + 2;
  const out = TAIL.length + reach + 2;
  const hw = shape.width / 2;
  const hh = shape.height / 2;
  const horizontal = side === "left" || side === "right";
  const [x0, x1] = horizontal ? (side === "right" ? [hw - depth, hw + out] : [-hw - out, -hw + depth]) : [at - across, at + across];
  const [y0, y1] = horizontal ? [at - across, at + across] : side === "bottom" ? [hh - depth, hh + out] : [-hh - out, -hh + depth];
  const toLayerX = (x: number) => (x + hw + margin.left) * resolution;
  const toLayerY = (y: number) => (y + hh + margin.top) * resolution;
  const left = Math.max(0, Math.floor(toLayerX(x0)));
  const top = Math.max(0, Math.floor(toLayerY(y0)));
  const right = Math.min(Math.round((shape.width + margin.left + margin.right) * resolution), Math.ceil(toLayerX(x1)));
  const bottom = Math.min(Math.round((shape.height + margin.top + margin.bottom) * resolution), Math.ceil(toLayerY(y1)));
  const images = drawImages(right - left, bottom - top, (i, j) => map((left + i + 0.5) / resolution - margin.left - hw, (top + j + 0.5) / resolution - margin.top - hh));
  return { images, box: { x: left / resolution, y: top / resolution, width: (right - left) / resolution, height: (bottom - top) / resolution } };
}

/** Maps from the pieces of one or more shapes (or merged groups) on the same layer. */
function assemble(setup: MaterialSetup, parts: TiledMaps[], resolution: number, tints: number): MaterialMaps<GrayImage> {
  const { material, tables, scale, coding, neutral } = setup;
  const kernel = (sigmas: number[], weights: number[]) =>
    sigmas.map((std, i) => ({ std, weight: weights[i] })).filter((blur) => blur.weight > 1e-3);
  const channel = (maps: TiledMap[], index: number, fill: number): ChannelMap<GrayImage> => ({
    fill,
    interiors: maps.flatMap((map) => (map.interior ? [{ box: map.interior.box, level: map.interior.levels[index] }] : [])),
    pieces: maps.flatMap((map) => map.pieces.map(({ images, box, tile }) => ({ image: images[index], box, tile }))),
  });
  const lens = parts.map((p) => p.lens);
  const cover = parts.map((p) => p.cover);
  const tone = parts.map((p) => p.tone);

  return {
    channels: {
      lensX: channel(lens, 0, encode(0.5)),
      lensY: channel(lens, 1, encode(0.5)),
      cover: channel(cover, 0, 0),
      gain: channel(tone, 0, neutral[0]),
      offset: channel(tone, 1, neutral[1]),
      curve: channel(tone, 2, neutral[2]),
    },
    tints,
    // coverage = depth × resolution + 1/2, with depth = (ramp − 1/2) × 2 COVER_REACH.
    coverMatrix: (() => {
      const row = `${2 * COVER_REACH * resolution} 0 0 0 ${0.5 - COVER_REACH * resolution}`;
      return `${row}  ${row}  ${row}  0 0 0 0 1`;
    })(),
    coverAlphaMatrix: `0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${2 * COVER_REACH * resolution} 0 0 0 ${0.5 - COVER_REACH * resolution}`,
    scale,
    coding,
    blur: kernel(material.blurSigmas, tables.blur),
    glow: kernel(material.glowSigmas, tables.glow),
    ...(tables.panel ? { panel: tables.panel } : null),
    chroma: kernel([0, ...material.chromaSigmas], tables.chroma),
    chromaFall: tables.chromaFall ?? 0,
  };
}

/** Lens maps sample a straight edge every this many pt along it (where the lens turns along it). */
const LENS_ALONG = 4;

/** Pixels in a tiled strip's source run. */
const TILE_RUN = 16;

type TiledMap = {
  interior: { box: Box; levels: number[] } | null;
  pieces: { images: GrayImage[]; box: Box; tile?: Box }[];
};

/** A span of layer pixels: at a shape's edge (`middle` false), or between its corners (`middle` true). */
type Span = { start: number; end: number; middle: boolean };

/**
 * Cut one axis of the layer (`size` px) around the shape's extent [lo, hi]
 * (px): `reach` pt out, and `inset` pt in from each side to where the map
 * stops changing along this axis. No middle span if the two meet.
 */
function spans(lo: number, hi: number, size: number, reach: number, inset: number, resolution: number): Span[] {
  const start = Math.max(0, Math.floor(lo - reach * resolution) - 2);
  const end = Math.min(size, Math.ceil(hi + reach * resolution) + 2);
  const a = Math.ceil(lo + inset * resolution) + 1;
  const b = Math.floor(hi - inset * resolution) - 1;
  if (!Number.isFinite(inset) || b - a < 4 || a <= start || b >= end) return [{ start, end, middle: false }];
  return [
    { start, end: a, middle: false },
    { start: a, end: b, middle: true },
    { start: b, end, middle: false },
  ];
}

/**
 * Gray images of `map` (values per pixel center, shape-centered pt) on the
 * layer's pixel grid at `resolution`, `reach` pt past the shape plus a 2 px
 * apron of the constant value outside it. The map must not change deeper
 * than `depth` pt inside the shape (or is taken as `interior` there), nor
 * along a straight edge (except every `along` pt, when finite): there it is
 * cut into constants and strips.
 */
function rasterizeTiled(
  shape: ShapeGeometry,
  margin: Margins,
  resolution: number,
  reach: number,
  depth: number,
  map: (x: number, y: number) => number[],
  options: { along: number; tile?: boolean; interior?: number[] },
): TiledMap {
  const pixelWidth = Math.round((shape.width + margin.left + margin.right) * resolution);
  const pixelHeight = Math.round((shape.height + margin.top + margin.bottom) * resolution);
  const extent = cornerExtent({ halfWidth: shape.width / 2, halfHeight: shape.height / 2, radius: shape.radius, continuous: shape.continuous });
  const columns = spans(margin.left * resolution, (margin.left + shape.width) * resolution, pixelWidth, reach, Math.max(extent.x, depth), resolution);
  const rows = spans(margin.top * resolution, (margin.top + shape.height) * resolution, pixelHeight, reach, Math.max(extent.y, depth), resolution);
  // Value at a point of the layer in px.
  const at = (px: number, py: number) => map(px / resolution - margin.left - shape.width / 2, py / resolution - margin.top - shape.height / 2);
  const box = (x0: number, y0: number, x1: number, y1: number): Box => ({
    x: x0 / resolution,
    y: y0 / resolution,
    width: (x1 - x0) / resolution,
    height: (y1 - y0) / resolution,
  });
  const draw = drawImages;

  const result: TiledMap = { interior: null, pieces: [] };
  for (const column of columns) {
    for (const row of rows) {
      const full = box(column.start, row.start, column.end, row.end);
      const width = column.end - column.start;
      const height = row.end - row.start;
      if (column.middle && row.middle) {
        const levels = (options.interior ?? at((column.start + column.end) / 2, (row.start + row.end) / 2)).map(encode);
        result.interior = { box: full, levels };
      } else if (column.middle || row.middle) {
        // A straight edge: the map varies across it only (or slowly along it, every `along` pt).
        const length = column.middle ? width : height;
        const samples = Number.isFinite(options.along) ? Math.max(1, Math.ceil(length / resolution / options.along)) : 1;
        const along = (k: number) => (column.middle ? column.start : row.start) + ((k + 0.5) * length) / samples;
        if (options.tile && samples === 1) {
          // A few identical pixel columns (rows), repeated by feTile: exact, where stretching would resample
          // them. Not a single one: under a scale transform Chrome rounds a one-pixel tile away.
          const run = Math.min(length, TILE_RUN);
          const images = column.middle
            ? drawStrip(run, height, true, (_, j) => at(along(0), row.start + j + 0.5))
            : drawStrip(width, run, false, (i) => at(column.start + i + 0.5, along(0)));
          const source = column.middle ? box(column.start, row.start, column.start + run, row.end) : box(column.start, row.start, column.end, row.start + run);
          result.pieces.push({ images, box: source, tile: full });
        } else {
          const images = column.middle
            ? draw(samples, height, (i, j) => at(along(i), row.start + j + 0.5))
            : draw(width, samples, (i, j) => at(column.start + i + 0.5, along(j)));
          result.pieces.push({ images, box: full });
        }
      } else {
        result.pieces.push({ images: draw(width, height, (i, j) => at(column.start + i + 0.5, row.start + j + 0.5)), box: full });
      }
    }
  }
  return result;
}

/** Gray images of `width` × `height` px, one per value `value(i, j)` returns. */
function drawImages(width: number, height: number, value: (i: number, j: number) => number[]): GrayImage[] {
  const images: GrayImage[] = [];
  for (let j = 0; j < height; j += 1) {
    for (let i = 0; i < width; i += 1) {
      const index = j * width + i;
      value(i, j).forEach((v, k) => {
        images[k] ??= grayImage(width, height);
        images[k].data[index] = encode(v);
      });
    }
  }
  return images;
}

function drawStrip(width: number, height: number, repeatX: boolean, value: (i: number, j: number) => number[]): GrayImage[] {
  const images: GrayImage[] = [];
  const make = (count: number) => {
    while (images.length < count) images.push(grayImage(width, height));
  };
  if (repeatX) {
    for (let j = 0; j < height; j += 1) {
      const values = value(0, j);
      make(values.length);
      values.forEach((v, k) => images[k].data.fill(encode(v), j * width, (j + 1) * width));
    }
    return images;
  }
  for (let i = 0; i < width; i += 1) {
    const values = value(i, 0);
    make(values.length);
    values.forEach((v, k) => {
      images[k].data[i] = encode(v);
    });
  }
  for (const image of images) for (let j = 1; j < height; j += 1) image.data.copyWithin(j * width, 0, width);
  return images;
}

type SizeCache = { sizes?: number[]; tables: Map<string, SizeTables> };
const sizeCaches = new WeakMap<Material, SizeCache>();
const SIZE_CACHE_LIMIT = 64;

function sizeCacheFor(material: Material): SizeCache | null {
  if (!isStockMaterial(material)) return null;
  let cache = sizeCaches.get(material);
  if (!cache) sizeCaches.set(material, (cache = { tables: new Map() }));
  return cache;
}

function cachedSizeTable(cache: SizeCache, key: string): SizeTables | undefined {
  const table = cache.tables.get(key);
  if (!table) return undefined;
  cache.tables.delete(key);
  cache.tables.set(key, table);
  return table;
}

function rememberSizeTable(cache: SizeCache, key: string, table: SizeTables) {
  cache.tables.set(key, table);
  if (cache.tables.size > SIZE_CACHE_LIMIT) cache.tables.delete(cache.tables.keys().next().value!);
}

/** Interpolate the measured tables between the two nearest sizes. */
function tablesForSize(material: Material, size: number): SizeTables {
  const cache = sizeCacheFor(material);
  const key = String(size);
  const known = cache ? cachedSizeTable(cache, key) : undefined;
  if (known) return known;
  const sizes = cache?.sizes ?? Object.keys(material.sizes)
    .map(Number)
    .sort((a, b) => a - b);
  if (cache && !cache.sizes) cache.sizes = sizes;
  const upper = sizes.find((s) => s >= size) ?? sizes[sizes.length - 1];
  const lower = [...sizes].reverse().find((s) => s <= size) ?? sizes[0];
  const a = material.sizes[String(lower)];
  const b = material.sizes[String(upper)];
  if (lower === upper) {
    const tables = foldResidue(material, size, nearEdgeTone(material, a));
    if (cache) rememberSizeTable(cache, key, tables);
    return tables;
  }
  const t = (size - lower) / (upper - lower);
  const blend = (x: number[], y: number[]) =>
    Array.from({ length: Math.max(x.length, y.length) }, (_, i) => mix(sample(x, i), sample(y, i), t));
  const tables = foldResidue(material, size, nearEdgeTone(material, {
    pull: mix(a.pull, b.pull, t),
    blur: a.blur.map((weight, i) => mix(weight, b.blur[i], t)),
    glow: a.glow.map((weight, i) => mix(weight, b.glow[i], t)),
    ...(b.panel && a.panel ? { panel: b.panel } : null),
    chroma: a.chroma.map((weight, i) => mix(weight, b.chroma[i], t)),
    ...(a.chromaFall || b.chromaFall ? { chromaFall: mix(a.chromaFall ?? 0, b.chromaFall ?? 0, t) } : null),
    displacement: blend(a.displacement, b.displacement),
    A0: blend(a.A0, b.A0),
    A1: blend(a.A1, b.A1),
    B0: blend(a.B0, b.B0),
    B1: blend(a.B1, b.B1),
    C0: blend(a.C0, b.C0),
    C1: blend(a.C1, b.C1),
  }));
  if (cache) rememberSizeTable(cache, key, tables);
  return tables;
}

/**
 * Frost and chroma rows between the measured 52 and 100 pt are straight lines between them, which turns on every
 * sigma either row holds, each a blur of its own: weights under RESIDUE move to the nearest kept sigma, the total kept.
 */
function foldResidue(material: Material, size: number, tables: SizeTables): SizeTables {
  if (!(size > 52 && size < 100)) return tables;
  return { ...tables, blur: foldWeights(material.blurSigmas, tables.blur), chroma: foldWeights([0, ...material.chromaSigmas], tables.chroma) };
}

const RESIDUE = 0.03;

function foldWeights(sigmas: number[], weights: number[]): number[] {
  const kept = weights.map((weight) => weight >= RESIDUE);
  if (!kept.includes(true) || !kept.includes(false)) return weights;
  const distance = (a: number, b: number) => (a === b ? 0 : a === 0 || b === 0 ? Infinity : Math.abs(Math.log(a / b)));
  const out = weights.map((weight, i) => (kept[i] ? weight : 0));
  weights.forEach((weight, i) => {
    if (kept[i] || !(weight > 0)) return;
    let nearest = kept.indexOf(true);
    kept.forEach((k, j) => {
      if (k && distance(sigmas[j], sigmas[i]) < distance(sigmas[nearest], sigmas[i])) nearest = j;
    });
    out[nearest] += weight;
  });
  return out;
}

/**
 * Tables past this far outside (pt) go neutral (fading in to `FAR_TONE[1]`), leaving the outline: the fit's window
 * stopped 8 pt out in the middle of the glass's shadow, a hard-edged band around large glass. The shadow is its own
 * layer (container/motion.ts glassShadow), soft to ~40 pt as on iOS, and less tone to draw makes every map smaller.
 */
const FAR_TONE = [1.25, 0.25];

function nearEdgeTone(material: Material, tables: SizeTables): SizeTables {
  let bySize = nearEdgeCache.get(material);
  if (!bySize) nearEdgeCache.set(material, (bySize = new WeakMap()));
  const known = bySize.get(tables);
  if (known) return known;
  const fade = (table: number[], neutral: number) =>
    table.map((value, i) => {
      const out = material.outside - (i + 0.5) * material.depthStep;
      return mix(value, neutral, clamp((out - FAR_TONE[1]) / (FAR_TONE[0] - FAR_TONE[1])));
    });
  const near = { ...tables, A0: fade(tables.A0, 1), A1: fade(tables.A1, 1), B0: fade(tables.B0, 0), B1: fade(tables.B1, 0), C0: fade(tables.C0, 0), C1: fade(tables.C1, 0) };
  bySize.set(tables, near);
  return near;
}

const nearEdgeCache = new WeakMap<Material, WeakMap<SizeTables, SizeTables>>();

/** Linear sample at fractional index, clamped to the table's ends. */
function sample(table: number[], index: number): number {
  if (index <= 0) return table[0];
  if (index >= table.length - 1) return table[table.length - 1];
  const i = Math.floor(index);
  return mix(table[i], table[i + 1], index - i);
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value));
}

function encode(value: number): number {
  return Math.round(clamp(value) * 255);
}
