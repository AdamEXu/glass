import type { CSSProperties } from "react";

/** Backdrops the demos draw glass over: CSS gradients, big type, and the fixtures' PNGs (public/backdrops), tiled 1:1. */
export const BACKDROPS = [
  { id: "mosaic", label: "Mosaic" },
  { id: "aurora", label: "Aurora" },
  { id: "sunset", label: "Sunset" },
  { id: "type", label: "Type" },
  { id: "stripes", label: "Stripes" },
  { id: "bars", label: "Bars" },
  { id: "dots", label: "Dots" },
] as const;

export type BackdropId = (typeof BACKDROPS)[number]["id"];

const WORDS = ["Liquid", "Glass", "refracts", "light", "bends", "colour", "lenses", "edges", "merges", "morphs", "glows", "presses", "springs", "shapes"];
const WORD_COLORS = ["#ff375f", "#ff9f0a", "#30d158", "#0a84ff", "#bf5af2", "#64d2ff", "#ffd60a"];

/**
 * Hard-edged color at every scale: where glass bends and frosts what's behind it, you see it. (On a smooth gradient, all
 * glass can show is a tone.) A fixed pattern of quarter circles, bars and dots, tiled.
 */
function mosaicTile(dark: boolean): string {
  const size = 96;
  const colors = ["#ff375f", "#ff9f0a", "#ffd60a", "#30d158", "#0a84ff", "#5e5ce6", "#bf5af2", "#64d2ff"];
  const ground = dark ? ["#10101c", "#1c1c2e"] : ["#fbf7ef", "#ece6da"];
  const cells: string[] = [];
  // A fixed sequence, not random: server and client draw the same tile.
  let seed = 7;
  const next = (n: number) => (seed = (seed * 75 + 74) % 65537) % n;
  for (let row = 0; row < 8; row += 1) {
    for (let column = 0; column < 8; column += 1) {
      const x = column * size;
      const y = row * size;
      const a = colors[next(colors.length)];
      const b = colors[next(colors.length)];
      const flat = ground[(row + column) % 2];
      const r = next(4) * 90;
      const shapes = [
        `<path d="M0 0H96A96 96 0 0 1 0 96Z" fill="${a}"/>`,
        `<circle cx="48" cy="48" r="34" fill="${a}"/><circle cx="48" cy="48" r="14" fill="${flat}"/>`,
        `<rect width="96" height="32" fill="${a}"/><rect y="64" width="96" height="32" fill="${b}"/>`,
        `<path d="M0 0H96V96Z" fill="${a}"/>`,
        `<path d="M0 96A96 96 0 0 1 96 0V96Z" fill="${a}"/><path d="M48 96A48 48 0 0 1 96 48V96Z" fill="${b}"/>`,
        `<rect x="10" y="10" width="76" height="76" rx="16" fill="${a}"/>`,
        "",
      ];
      cells.push(`<g transform="translate(${x} ${y}) rotate(${r} 48 48)"><rect width="96" height="96" fill="${flat}"/>${shapes[next(shapes.length)]}</g>`);
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${8 * size}" height="${8 * size}">${cells.join("")}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

function backdropStyle(id: BackdropId, scheme: "light" | "dark"): CSSProperties {
  const dark = scheme === "dark";
  switch (id) {
    case "mosaic":
      return { backgroundColor: dark ? "#10101c" : "#fbf7ef", backgroundImage: mosaicTile(dark), backgroundRepeat: "repeat" };
    case "aurora":
      return {
        backgroundColor: dark ? "#0b0b1a" : "#f4f1ff",
        backgroundImage: [
          "radial-gradient(40vmax 40vmax at 12% 18%, #ff375f, transparent 70%)",
          "radial-gradient(38vmax 38vmax at 85% 12%, #0a84ff, transparent 70%)",
          "radial-gradient(42vmax 42vmax at 70% 70%, #30d158, transparent 70%)",
          "radial-gradient(36vmax 36vmax at 18% 82%, #ff9f0a, transparent 70%)",
          "radial-gradient(30vmax 30vmax at 48% 45%, #bf5af2, transparent 70%)",
        ].join(","),
        backgroundSize: "100% 100vh",
        backgroundRepeat: "repeat-y",
      };
    case "sunset":
      return {
        backgroundImage: [
          `repeating-linear-gradient(135deg, ${dark ? "rgba(0,0,0,0.55)" : "rgba(255,255,255,0.7)"} 0 18px, transparent 18px 46px)`,
          "linear-gradient(180deg, #ff375f 0%, #ff9f0a 30%, #ffd60a 50%, #64d2ff 75%, #5e5ce6 100%)",
        ].join(","),
        backgroundSize: "auto, 100% 100vh",
        backgroundRepeat: "repeat, repeat-y",
      };
    case "type":
      return { backgroundColor: dark ? "#000" : "#fff" };
    default:
      return {
        backgroundColor: id === "dots" ? (dark ? "#000" : "#fff") : "#f2f2f7",
        backgroundImage: `url(/backdrops/${id}.png)`,
        backgroundSize: "402px 874px",
        backgroundRepeat: "repeat",
      };
  }
}

/**
 * A backdrop behind the page. `scrolls`: drawn over the page's whole height and
 * scrolled with it, so glass that stays put sees it move underneath.
 */
export function Backdrop({ id, scheme, scrolls = false }: { id: BackdropId; scheme: "light" | "dark"; scrolls?: boolean }) {
  return (
    <div aria-hidden="true" className={`demo-backdrop${scrolls ? " demo-backdrop--scroll" : ""}`} style={backdropStyle(id, scheme)}>
      {id === "type" ? (
        <div className="demo-backdrop__words">
          {Array.from({ length: scrolls ? 120 : 40 }, (_, i) => (
            <span key={i} style={{ color: WORD_COLORS[(i * 3) % WORD_COLORS.length] }}>
              {WORDS[i % WORDS.length]}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
