/**
 * The shape of a glass container (SwiftUI `GlassEffectContainer`): its
 * members' shapes merged into one, as iOS does. Measured on
 * iOS 27.2 (tools/fit_smin.py, tools/container_model.py):
 *
 * - Members are folded in order with a quadratic smooth minimum of their
 *   signed distances. Its width is the container's `spacing` (the layer's
 *   `smoothness`) scaled by how opposed the two shapes' outward normals are,
 *   k (1 − nₐ·n_b) / 2: shapes facing each other across a gap bridge with the
 *   full width; where they overlap (normals alike) they barely blend, so
 *   overlapping glass does not swell. Two 60 pt circles part at a gap of
 *   about k / 2.
 * - Normals (and the lens's sampling direction, and each member's tint) are
 *   blended with the same weight as the distances.
 */
import { type EdgeDistance, edgeDistance } from "./shape";

export type SceneShape = {
  /** Top-left corner and size in pt, in the scene's coordinates. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Corner radius in pt, already clamped to half the smaller side. */
  radius: number;
  continuous: boolean;
  /** Index into the scene's tints, or -1 for none. */
  tint: number;
  /** The size whose tables draw it, default its own: pressed glass keeps its resting size's lens and rim, in pt. */
  tableSize?: number;
};

export type Scene = {
  shapes: SceneShape[];
  /** The container's spacing (pt): the smooth union's width. */
  smoothness: number;
};

/**
 * The merged field at a point: signed distance (pt), outward normal, the
 * field's gradient (g: its length, 1 off the bridges), lens sampling
 * direction, tint and member weights.
 */
export type SceneSample = EdgeDistance & { g: number; lx: number; ly: number; tints: number[]; members: number[] };

/**
 * The material's size for a container: iOS draws all its members with one
 * material, that of the member with the largest smaller side (a 44 pt circle
 * next to a 200 pt panel looks like the panel's glass).
 */
export const tableSizeOf = (s: { width: number; height: number; tableSize?: number }) => s.tableSize ?? Math.min(s.width, s.height);
export const sceneSize = (shapes: { width: number; height: number; tableSize?: number }[]) => Math.max(...shapes.map(tableSizeOf));

/**
 * The field of `shapes` (a cluster of a scene). `pulls` are the lens's pull
 * toward each member's center (material tables, by its size); `tintCount`
 * the number of scene tints. Samples carry each member's weight (`members`).
 */
export function sceneField(shapes: SceneShape[], smoothness: number, pulls: number[], tintCount: number, table?: (shape: SceneShape) => DistanceTable): (x: number, y: number) => SceneSample {
  const members = shapes.map((shape, index) => {
    const halfWidth = shape.width / 2;
    const halfHeight = shape.height / 2;
    return {
      cx: shape.x + halfWidth,
      cy: shape.y + halfHeight,
      halfWidth,
      halfHeight,
      tint: shape.tint,
      pull: pulls[index],
      // Circular corners (circles, capsules drawn circular) inline below; continuous ones through shape.ts.
      circular: !shape.continuous || shape.radius <= 0,
      radius: shape.radius,
      distance: edgeDistance({ halfWidth, halfHeight, radius: shape.radius, continuous: shape.continuous }),
      table: !shape.continuous || shape.radius <= 0 ? undefined : table?.(shape),
    };
  });
  // Two samples, reused for every point: the union so far and the member being folded in (this runs per pixel).
  const blank = (): SceneSample => ({ distance: 0, nx: 0, ny: 0, g: 1, lx: 0, ly: 0, tints: new Array<number>(tintCount).fill(0), members: new Array<number>(members.length).fill(0) });
  const acc = blank();
  const next = blank();
  const one = (index: number, x: number, y: number, out: SceneSample) => {
    const m = members[index];
    const px = x - m.cx;
    const py = y - m.cy;
    let distance: number;
    let nx: number;
    let ny: number;
    if (m.circular) {
      // shape.ts's circularDistance, without Math.hypot (slow, and this runs per pixel per member).
      const qx = Math.abs(px) - (m.halfWidth - m.radius);
      const qy = Math.abs(py) - (m.halfHeight - m.radius);
      if (qx > 0 && qy > 0) {
        const length = Math.sqrt(qx * qx + qy * qy);
        distance = length - m.radius;
        nx = ((px < 0 ? -1 : 1) * qx) / length;
        ny = ((py < 0 ? -1 : 1) * qy) / length;
      } else if (qx > qy) {
        distance = qx - m.radius;
        nx = px < 0 ? -1 : 1;
        ny = 0;
      } else {
        distance = qy - m.radius;
        nx = 0;
        ny = py < 0 ? -1 : 1;
      }
    } else if (m.table && Math.abs(px) < m.table.halfWidth && Math.abs(py) < m.table.halfHeight) {
      // The distance's table (bilinear), per member: squircle corners are what made this slow.
      const t = m.table;
      const fx = px + t.halfWidth;
      const fy = py + t.halfHeight;
      const ix = fx | 0;
      const iy = fy | 0;
      const ax = fx - ix;
      const ay = fy - iy;
      const i00 = (iy * t.columns + ix) * 3;
      const i10 = i00 + 3;
      const i01 = i00 + t.columns * 3;
      const i11 = i01 + 3;
      const d = t.data;
      const lerp = (k: number) => (d[i00 + k] * (1 - ax) + d[i10 + k] * ax) * (1 - ay) + (d[i01 + k] * (1 - ax) + d[i11 + k] * ax) * ay;
      distance = lerp(0);
      const tx = lerp(1);
      const ty = lerp(2);
      const n = Math.sqrt(tx * tx + ty * ty) || 1;
      nx = tx / n;
      ny = ty / n;
    } else {
      const e = m.distance(px, py);
      distance = e.distance;
      nx = e.nx;
      ny = e.ny;
    }
    const dx = -nx - (m.pull * px) / m.halfWidth;
    const dy = -ny - (m.pull * py) / m.halfHeight;
    const length = Math.sqrt(dx * dx + dy * dy) || 1;
    out.distance = distance;
    out.nx = nx;
    out.ny = ny;
    out.g = 1;
    out.lx = dx / length;
    out.ly = dy / length;
    for (let i = 0; i < out.tints.length; i += 1) out.tints[i] = i === m.tint ? 1 : 0;
    for (let i = 0; i < out.members.length; i += 1) out.members[i] = i === index ? 1 : 0;
  };
  // A member whose box is at least `smoothness` farther than the union so far cannot change it (the smooth
  // minimum is the plain one past that): skipped. Box distance never exceeds the shape's.
  const boxDistance = (m: (typeof members)[number], x: number, y: number) => {
    const bx = Math.max(0, Math.abs(x - m.cx) - m.halfWidth);
    const by = Math.max(0, Math.abs(y - m.cy) - m.halfHeight);
    return Math.sqrt(bx * bx + by * by);
  };
  return (x, y) => {
    one(0, x, y, acc);
    for (let i = 1; i < members.length; i += 1) {
      if (boxDistance(members[i], x, y) >= acc.distance + smoothness) continue;
      one(i, x, y, next);
      smoothUnion(acc, next, smoothness, acc);
    }
    // Each member's tint stays on its own shape, its edge soft a little past the outline, whatever the bridge's width
    // (measured, tinted circle bridged to plain glass at spacing 40: all tint to 2 pt out, none from 8).
    if (tintCount) {
      acc.tints.fill(0);
      for (let i = 0; i < members.length; i += 1) {
        const tint = members[i].tint;
        if (tint < 0 || tint >= tintCount || boxDistance(members[i], x, y) >= TINT_EDGE[1]) continue;
        one(i, x, y, next);
        const u = Math.min(1, Math.max(0, (next.distance - TINT_EDGE[0]) / (TINT_EDGE[1] - TINT_EDGE[0])));
        acc.tints[tint] = Math.max(acc.tints[tint], 1 - u * u * (3 - 2 * u));
      }
    }
    return acc;
  };
}

/** A tint fades over these distances from its member's outline (pt). */
const TINT_EDGE = [2, 8];

/** A shape's distance and normal at 1 px per pt around it (`halfWidth` × `halfHeight` from its center), for a field evaluated many times. */
export type DistanceTable = { halfWidth: number; halfHeight: number; columns: number; data: Float32Array };

export function distanceTable(shape: SceneShape, pad: number): DistanceTable {
  const distance = edgeDistance({ halfWidth: shape.width / 2, halfHeight: shape.height / 2, radius: shape.radius, continuous: shape.continuous });
  const halfWidth = Math.ceil(shape.width / 2 + pad);
  const halfHeight = Math.ceil(shape.height / 2 + pad);
  const columns = 2 * halfWidth + 1;
  const rows = 2 * halfHeight + 1;
  const qColumns = halfWidth + 1;
  const qRows = halfHeight + 1;
  const quadrant = new Float32Array(qColumns * qRows * 3);
  for (let j = 0; j < qRows; j += 1) {
    for (let i = 0; i < qColumns; i += 1) {
      const e = distance(i, j);
      const at = (j * qColumns + i) * 3;
      quadrant[at] = e.distance;
      quadrant[at + 1] = e.nx;
      quadrant[at + 2] = e.ny;
    }
  }
  const data = new Float32Array(columns * rows * 3);
  for (let j = 0; j < rows; j += 1) {
    const y = j - halfHeight;
    const qy = Math.abs(y);
    const sy = Math.sign(y) || 1;
    for (let i = 0; i < columns; i += 1) {
      const x = i - halfWidth;
      const qx = Math.abs(x);
      const from = (qy * qColumns + qx) * 3;
      const at = (j * columns + i) * 3;
      data[at] = quadrant[from];
      data[at + 1] = (Math.sign(x) || 1) * quadrant[from + 1];
      data[at + 2] = sy * quadrant[from + 2];
    }
  }
  return { halfWidth, halfHeight, columns, data };
}

/** The quadratic smooth minimum of two samples, its width scaled by how opposed their normals are, into `out` (may be `a`). */
export function smoothUnion(a: SceneSample, b: SceneSample, smoothness: number, out: SceneSample): SceneSample {
  // With a's gradient as it is, not renormalized: at a bridge's saddle (three shapes meeting) its direction flips, which
  // would jump this width, and the outline with it (notches iOS doesn't have). One shape's has length 1.
  const k = (smoothness * (1 - a.g * b.g * (a.nx * b.nx + a.ny * b.ny))) / 2;
  if (k <= 1e-6 || Math.abs(a.distance - b.distance) >= k) {
    if (b.distance < a.distance) copySample(b, out);
    else if (out !== a) copySample(a, out);
    return out;
  }
  // h: a's share of the blend (1 where a is the nearer by k or more, 0.5 at a = b).
  const h = Math.min(1, Math.max(0, 0.5 + (0.5 * (b.distance - a.distance)) / k));
  const mix = (p: number, q: number) => q + (p - q) * h;
  // The gradient of the smooth minimum is h ∇a + (1 − h) ∇b exactly.
  const gx = mix(a.g * a.nx, b.g * b.nx);
  const gy = mix(a.g * a.ny, b.g * b.ny);
  const g = Math.sqrt(gx * gx + gy * gy);
  const n = g || 1;
  out.distance = mix(a.distance, b.distance) - k * h * (1 - h);
  out.nx = gx / n;
  out.ny = gy / n;
  out.g = g;
  // The lens follows the field's gradient, not renormalized: where the two shapes' gradients cancel (the
  // saddle in a bridge) the lens fades out instead of flipping across it.
  out.lx = mix(a.lx, b.lx);
  out.ly = mix(a.ly, b.ly);
  for (let i = 0; i < out.tints.length; i += 1) out.tints[i] = mix(a.tints[i], b.tints[i]);
  for (let i = 0; i < out.members.length; i += 1) out.members[i] = mix(a.members[i], b.members[i]);
  return out;
}

function copySample(from: SceneSample, to: SceneSample) {
  to.distance = from.distance;
  to.nx = from.nx;
  to.ny = from.ny;
  to.g = from.g;
  to.lx = from.lx;
  to.ly = from.ly;
  for (let i = 0; i < to.tints.length; i += 1) to.tints[i] = from.tints[i];
  for (let i = 0; i < to.members.length; i += 1) to.members[i] = from.members[i];
}

/**
 * Members whose fields meet within `reach` pt of their outlines, as groups
 * (indices): the union blends two shapes only where both distances are
 * within the smoothness of each other, so shapes further apart than
 * smoothness + 2 reach are drawn as they are.
 */
export function clusters(shapes: SceneShape[], smoothness: number, reach: number): number[][] {
  const parent = shapes.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const limit = smoothness + 2 * reach;
  for (let i = 0; i < shapes.length; i += 1) {
    for (let j = i + 1; j < shapes.length; j += 1) {
      const a = shapes[i];
      const b = shapes[j];
      const gx = Math.max(0, a.x - (b.x + b.width), b.x - (a.x + a.width));
      const gy = Math.max(0, a.y - (b.y + b.height), b.y - (a.y + a.height));
      if (Math.hypot(gx, gy) < limit) parent[find(i)] = find(j);
    }
  }
  // A group is drawn as whole images over its bounds: two whose bounds overlap would paint over each other's glass.
  for (let merged = true; merged; ) {
    merged = false;
    const bounds = new Map<number, { x0: number; y0: number; x1: number; y1: number }>();
    shapes.forEach((s, i) => {
      const root = find(i);
      const b = bounds.get(root);
      bounds.set(root, b ? { x0: Math.min(b.x0, s.x - reach), y0: Math.min(b.y0, s.y - reach), x1: Math.max(b.x1, s.x + s.width + reach), y1: Math.max(b.y1, s.y + s.height + reach) } : { x0: s.x - reach, y0: s.y - reach, x1: s.x + s.width + reach, y1: s.y + s.height + reach });
    });
    const roots = [...bounds.keys()];
    for (let i = 0; i < roots.length && !merged; i += 1) {
      for (let j = i + 1; j < roots.length && !merged; j += 1) {
        const a = bounds.get(roots[i])!;
        const b = bounds.get(roots[j])!;
        if (a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1 && shapes.length > 2) {
          parent[find(roots[i])] = find(roots[j]);
          merged = true;
        }
      }
    }
  }
  const groups = new Map<number, number[]>();
  shapes.forEach((_, i) => {
    const root = find(i);
    groups.set(root, [...(groups.get(root) ?? []), i]);
  });
  return [...groups.values()];
}

type Box = { x: number; y: number; width: number; height: number };

/**
 * Where a scene's merged field differs from its members drawn apart: the overlaps of pairs of boxes grown by
 * `reach` + smoothness (the blend needs both distances within the smoothness of each other, and only shows within
 * `reach` of the outline), joined until no two touch. `shapes`: the members reaching each region.
 */
export function scenePatches(shapes: SceneShape[], smoothness: number, reach: number): { region: Box; shapes: number[] }[] {
  // The blend needs |a - b| < k and shows at (a + b) / 2 - k / 4 < reach: neither distance past reach + 3 k / 4.
  const by = reach + (3 * smoothness) / 4 + 1;
  const limit = blendLimit(smoothness, reach);
  const grown = shapes.map((s) => ({ x0: s.x - by, y0: s.y - by, x1: s.x + s.width + by, y1: s.y + s.height + by }));
  let regions: { x0: number; y0: number; x1: number; y1: number }[] = [];
  for (let i = 0; i < shapes.length; i += 1) {
    for (let j = i + 1; j < shapes.length; j += 1) {
      const a = shapes[i];
      const b = shapes[j];
      const gx = Math.max(0, a.x - (b.x + b.width), b.x - (a.x + a.width));
      const gy = Math.max(0, a.y - (b.y + b.height), b.y - (a.y + a.height));
      if (gx * gx + gy * gy >= limit * limit) continue;
      regions.push({ x0: Math.max(grown[i].x0, grown[j].x0), y0: Math.max(grown[i].y0, grown[j].y0), x1: Math.min(grown[i].x1, grown[j].x1), y1: Math.min(grown[i].y1, grown[j].y1) });
    }
  }
  for (let merged = true; merged; ) {
    merged = false;
    const next: typeof regions = [];
    for (const r of regions) {
      const hit = next.find((n) => r.x0 < n.x1 && n.x0 < r.x1 && r.y0 < n.y1 && n.y0 < r.y1);
      if (hit) {
        hit.x0 = Math.min(hit.x0, r.x0);
        hit.y0 = Math.min(hit.y0, r.y0);
        hit.x1 = Math.max(hit.x1, r.x1);
        hit.y1 = Math.max(hit.y1, r.y1);
        merged = true;
      } else next.push({ ...r });
    }
    regions = next;
  }
  return regions.map((r) => {
    const x0 = Math.floor(r.x0);
    const y0 = Math.floor(r.y0);
    const region = { x: x0, y: y0, width: Math.ceil(r.x1) - x0, height: Math.ceil(r.y1) - y0 };
    const near = shapes.flatMap((_, i) => (grown[i].x0 < r.x1 && r.x0 < grown[i].x1 && grown[i].y0 < r.y1 && r.y0 < grown[i].y1 ? [i] : []));
    return { region, shapes: near };
  });
}

/**
 * The gap past which two shapes can't change each other's drawing: the union is at least min(a, b) less k h (1 - h), so
 * it can reach within `reach` of the outline between them only if gap / 2 - k / 4 < reach (the widest k is the smoothness).
 */
const blendLimit = (smoothness: number, reach: number) => 2 * reach + smoothness / 2 + 1;

/** Members that can change each other's drawing, as groups (indices), each drawn with its own filter while moving. */
export function liveClusters(shapes: SceneShape[], smoothness: number, reach: number): number[][] {
  const parent = shapes.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const limit = blendLimit(smoothness, reach);
  for (let i = 0; i < shapes.length; i += 1) {
    for (let j = i + 1; j < shapes.length; j += 1) {
      const a = shapes[i];
      const b = shapes[j];
      const gx = Math.max(0, a.x - (b.x + b.width), b.x - (a.x + a.width));
      const gy = Math.max(0, a.y - (b.y + b.height), b.y - (a.y + a.height));
      if (gx * gx + gy * gy < limit * limit) parent[find(i)] = find(j);
    }
  }
  const groups = new Map<number, number[]>();
  shapes.forEach((_, i) => {
    const root = find(i);
    groups.set(root, [...(groups.get(root) ?? []), i]);
  });
  return [...groups.values()];
}
