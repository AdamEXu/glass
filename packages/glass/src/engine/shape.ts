/**
 * A continuous corner is UIKit's iOS 7 curve: from the edge tangent, 1.52866 r along the edge, two cubics and the first
 * half of a third (symmetric about the diagonal) reach the 45° diagonal; the other half mirrors it. As measured on iOS,
 * each half falls back to the circular arc as its edge runs out of room, so a capsule keeps circular tips but eases into
 * its long edges.
 */

export type EdgeShape = {
  halfWidth: number;
  halfHeight: number;
  /** Already clamped to half the smaller side. */
  radius: number;
  continuous: boolean;
};

export type EdgeDistance = {
  /** Negative inside. */
  distance: number;
  nx: number;
  ny: number;
};

const EXTENT = 1.52866483;
/** One half of a continuous corner in units of r: (in from the side edge, down from the top edge). UIKit's constants. */
const CUBICS: [number, number][][] = [
  [
    [1.52866471, 0],
    [1.08849323, 0],
    [0.86840689, 0],
    [0.66993427, 0.065496],
  ],
  [
    [0.66993427, 0.065496],
    [0.66993427, 0.065496],
    [0.63149399, 0.074911],
    [0.63149399, 0.074911],
  ],
  [
    [0.63149399, 0.074911],
    [0.37282392, 0.16905899],
    [0.16906013, 0.37282401],
    [0.07491176, 0.63149399],
  ],
];
const SAMPLES_PER_CUBIC = 12;

function cornerHalf(room: number): [number, number][] {
  const count = CUBICS.length * SAMPLES_PER_CUBIC;
  const points: [number, number][] = [];
  for (let i = 0; i <= count; i += 1) {
    const index = Math.min(Math.floor(i / SAMPLES_PER_CUBIC), CUBICS.length - 1);
    const end = index === CUBICS.length - 1 ? 0.5 : 1;
    const t = (i === count ? 1 : (i % SAMPLES_PER_CUBIC) / SAMPLES_PER_CUBIC) * end;
    const cubic = CUBICS[index];
    const [sx, sy] = bezier(cubic, t);
    const angle = (i / count) * (Math.PI / 4);
    const cx = 1 - Math.sin(angle);
    const cy = 1 - Math.cos(angle);
    points.push([cx + (sx - cx) * room, cy + (sy - cy) * room]);
  }
  return points;
}

function bezier([p0, p1, p2, p3]: [number, number][], t: number): [number, number] {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]];
}

export function edgeDistance(shape: EdgeShape): (x: number, y: number) => EdgeDistance {
  const { halfWidth, halfHeight, radius } = shape;
  if (!shape.continuous || radius <= 0) return (x, y) => circularDistance(halfWidth, halfHeight, radius, x, y);

  const room = (half: number) => Math.min(1, Math.max(0, (half / radius - 1) / (EXTENT - 1)));
  const top = cornerHalf(room(halfWidth));
  const side = cornerHalf(room(halfHeight));
  const outline: [number, number][] = [[0, halfHeight]];
  for (const [inX, downY] of top) outline.push([halfWidth - inX * radius, halfHeight - downY * radius]);
  for (const [inX, downY] of [...side].reverse()) outline.push([halfWidth - downY * radius, halfHeight - inX * radius]);
  outline.push([halfWidth, 0]);
  for (let i = outline.length - 1; i > 0; i -= 1) {
    if (Math.hypot(outline[i][0] - outline[i - 1][0], outline[i][1] - outline[i - 1][1]) < 1e-6) outline.splice(i, 1);
  }
  const cornerLeft = halfWidth - top[0][0] * radius - radius;
  const cornerBottom = halfHeight - side[0][0] * radius - radius;

  const count = outline.length - 1;
  const seg = new Float64Array(count * 9);
  for (let i = 0; i < count; i += 1) {
    const [ax, ay] = outline[i];
    const [bx, by] = outline[i + 1];
    const ex = bx - ax;
    const ey = by - ay;
    seg.set([ax, ay, ex, ey, ex * ex + ey * ey || 1, Math.min(ax, bx), Math.max(ax, bx), Math.min(ay, by), Math.max(ay, by)], i * 9);
  }

  return (x, y) => {
    const px = Math.abs(x);
    const py = Math.abs(y);
    let best = Infinity;
    let bestX = 0;
    let bestY = 0;
    let inside = false;
    const corner = px > cornerLeft && py > cornerBottom;
    for (let i = 0; i < count; i += corner || i === count - 1 ? 1 : Math.max(1, count - 1)) {
      const o = i * 9;
      const gx = Math.max(seg[o + 5] - px, 0, px - seg[o + 6]);
      const gy = Math.max(seg[o + 7] - py, 0, py - seg[o + 8]);
      if ((gx * gx + gy * gy) * (1 - 1e-9) >= best) continue;
      const ax = seg[o];
      const ay = seg[o + 1];
      const ex = seg[o + 2];
      const ey = seg[o + 3];
      const t = Math.min(1, Math.max(0, ((px - ax) * ex + (py - ay) * ey) / seg[o + 4]));
      const cx = ax + ex * t;
      const cy = ay + ey * t;
      const d = (px - cx) ** 2 + (py - cy) ** 2;
      if (d < best) {
        best = d;
        bestX = cx;
        bestY = cy;
        inside = ex * (py - ay) - ey * (px - ax) < 0;
      }
    }
    const length = Math.sqrt(best);
    let nx: number;
    let ny: number;
    if (length > 1e-6) {
      const sign = inside ? -1 : 1;
      nx = ((px - bestX) / length) * sign;
      ny = ((py - bestY) / length) * sign;
    } else {
      nx = 0;
      ny = 1;
    }
    return { distance: inside ? -length : length, nx: (Math.sign(x) || 1) * nx, ny: (Math.sign(y) || 1) * ny };
  };
}

function circularDistance(halfWidth: number, halfHeight: number, radius: number, x: number, y: number): EdgeDistance {
  const qx = Math.abs(x) - (halfWidth - radius);
  const qy = Math.abs(y) - (halfHeight - radius);
  if (qx > 0 && qy > 0) {
    const length = Math.hypot(qx, qy);
    return { distance: length - radius, nx: (Math.sign(x) * qx) / length, ny: (Math.sign(y) * qy) / length };
  }
  if (qx > qy) return { distance: qx - radius, nx: Math.sign(x) || 1, ny: 0 };
  return { distance: qy - radius, nx: 0, ny: Math.sign(y) || 1 };
}

/** `x` along the top and bottom edges, `y` along the sides; past it the outline is straight. */
export function cornerExtent(shape: EdgeShape): { x: number; y: number } {
  const { halfWidth, halfHeight, radius } = shape;
  if (!shape.continuous || radius <= 0) return { x: radius, y: radius };
  const room = (half: number) => Math.min(1, Math.max(0, (half / radius - 1) / (EXTENT - 1)));
  return { x: radius * (1 + (EXTENT - 1) * room(halfWidth)), y: radius * (1 + (EXTENT - 1) * room(halfHeight)) };
}

/** `at`: the tail's center along its side, from the shape's center. */
export type Tail = { side: "top" | "bottom" | "left" | "right"; at: number };

/**
 * Measured on iOS: sides at `slope` half-width per pt, the tip rounded with `tipRadius`, meeting the shape in a
 * quadratic smooth minimum of width `fillet`.
 */
export const TAIL = { length: 13, slope: 0.944, tipRadius: 2.6, fillet: 3, halfBase: 14 };

const TAIL_CUT = 20;
export const TAIL_REACH = TAIL_CUT + 4;

export function tailedDistance(shape: EdgeShape, tail: Tail): (x: number, y: number) => EdgeDistance {
  const body = edgeDistance(shape);
  const { slope, tipRadius, fillet, length } = TAIL;
  // Wedge in its own frame: u across, v out of the shape, apex (sharp) at v = apexV, pointing out.
  const norm = Math.hypot(1, slope);
  const sideNx = 1 / norm;
  const sideNv = slope / norm;
  const sinHalf = slope / norm;
  const apexV = length + tipRadius * (1 / sinHalf - 1);
  const horizontal = tail.side === "left" || tail.side === "right";
  const flip = tail.side === "top" || tail.side === "left" ? -1 : 1;
  const edge = horizontal ? shape.halfWidth : shape.halfHeight;
  return (x, y) => {
    const a = body(x, y);
    const u = (horizontal ? y : x) - tail.at;
    const v = (horizontal ? x : y) * flip - edge;
    const au = Math.abs(u);
    const av = v - (apexV - tipRadius / sinHalf);
    const along = au * sideNv + av * -sideNx;
    let d: number;
    let nu: number;
    let nv: number;
    if (av > 0 && along < 0) {
      const len = Math.hypot(au, av) || 1;
      d = Math.hypot(au, av) - tipRadius;
      nu = au / len;
      nv = av / len;
    } else {
      d = au * sideNx + av * sideNv - tipRadius;
      nu = sideNx;
      nv = sideNv;
    }
    if (-v - TAIL_CUT > d) {
      d = -v - TAIL_CUT;
      nu = 0;
      nv = -1;
    }
    nu *= Math.sign(u) || 1;
    const nx = horizontal ? nv * flip : nu;
    const ny = horizontal ? nu : nv * flip;
    const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (d - a.distance)) / fillet));
    const distance = d + (a.distance - d) * h - fillet * h * (1 - h);
    const bx = a.nx * h + nx * (1 - h);
    const by = a.ny * h + ny * (1 - h);
    const blen = Math.hypot(bx, by) || 1;
    return { distance, nx: bx / blen, ny: by / blen };
  };
}
