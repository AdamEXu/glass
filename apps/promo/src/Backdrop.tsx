import { useMemo } from "react";

const W = 1920;
const H = 1080;

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PALETTE = ["#ff3b6b", "#ff8a00", "#ffd60a", "#30d158", "#00c7be", "#0a84ff", "#5e5ce6", "#bf5af2", "#ff375f"];

/** A dense, saturated backdrop for refraction to bend: soft color fields, stripes, rings, a dot lattice and fine lines. */
export function Backdrop({ seed = 7 }: { seed?: number }) {
  const shapes = useMemo(() => {
    const rand = mulberry32(seed);
    const pick = () => PALETTE[Math.floor(rand() * PALETTE.length)];
    const blobs = Array.from({ length: 7 }, (_, i) => ({ id: `blob${i}`, cx: rand() * W, cy: rand() * H, r: 260 + rand() * 420, color: pick() }));
    const discs = Array.from({ length: 26 }, () => ({ cx: rand() * W, cy: rand() * H, r: 14 + rand() * 70, color: pick(), ring: rand() < 0.4 }));
    const dots: { x: number; y: number; r: number; hue: number }[] = [];
    for (let y = 30; y < H; y += 36)
      for (let x = 30 + ((y / 36) % 2) * 18; x < W; x += 36) dots.push({ x, y, r: 2.2 + 2.2 * Math.sin(x * 0.011 + y * 0.017) ** 2, hue: (x * 0.12 + y * 0.2) % 360 });
    return { blobs, discs, dots };
  }, [seed]);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", willChange: "transform" }}
    >
      <defs>
        <linearGradient id="bd-base" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1b0b4f" />
          <stop offset="0.45" stopColor="#6a1b9a" />
          <stop offset="0.75" stopColor="#d81b60" />
          <stop offset="1" stopColor="#ff8f00" />
        </linearGradient>
        {shapes.blobs.map((b) => (
          <radialGradient key={b.id} id={b.id}>
            <stop offset="0" stopColor={b.color} stopOpacity="0.85" />
            <stop offset="1" stopColor={b.color} stopOpacity="0" />
          </radialGradient>
        ))}
        <pattern id="bd-stripes" width="44" height="44" patternUnits="userSpaceOnUse" patternTransform="rotate(-28)">
          <rect width="44" height="44" fill="#ffd60a" />
          <rect width="11" height="44" fill="#ff375f" />
          <rect x="11" width="11" height="44" fill="#0a84ff" />
          <rect x="22" width="11" height="44" fill="#30d158" />
        </pattern>
        <pattern id="bd-grid" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M24 0H0V24" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width={W} height={H} fill="url(#bd-base)" />
      {shapes.blobs.map((b) => (
        <circle key={b.id} cx={b.cx} cy={b.cy} r={b.r} fill={`url(#${b.id})`} />
      ))}
      <path d={`M-100 ${H * 0.62} L${W + 100} ${H * 0.3} L${W + 100} ${H * 0.44} L-100 ${H * 0.76} Z`} fill="url(#bd-stripes)" opacity="0.9" />
      <rect width={W} height={H} fill="url(#bd-grid)" />
      {shapes.dots.map((d, i) => (
        <circle key={i} cx={d.x} cy={d.y} r={d.r} fill={`hsl(${d.hue} 95% 70%)`} opacity="0.75" />
      ))}
      {shapes.discs.map((d, i) =>
        d.ring ? (
          <g key={i} fill="none" stroke={d.color} strokeWidth={d.r * 0.12}>
            <circle cx={d.cx} cy={d.cy} r={d.r} />
            <circle cx={d.cx} cy={d.cy} r={d.r * 0.62} />
            <circle cx={d.cx} cy={d.cy} r={d.r * 0.26} />
          </g>
        ) : (
          <circle key={i} cx={d.cx} cy={d.cy} r={d.r} fill={d.color} stroke="#fff" strokeOpacity="0.85" strokeWidth="3" />
        ),
      )}
      <text x={W / 2} y={H * 0.93} textAnchor="middle" fill="rgba(255,255,255,0.9)" style={{ font: "800 120px Inter, system-ui, sans-serif", letterSpacing: "-4px" }}>
        Liquid Glass for the web
      </text>
    </svg>
  );
}
