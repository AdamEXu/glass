import type { Margins } from "./maps";

/**
 * How far a filter layer around `rect` (client px, its glass or glass's bounds) reaches, up to `reach`: cut back to the
 * viewport (Chrome reads no backdrop past it, and blur tails should see what's there) where the page can't scroll that way.
 * Glass off-screen, or on a page that scrolls past that edge, keeps it all, as scrolling will bring it where it counts.
 */
export function fitMargins(rect: { top: number; right: number; bottom: number; left: number }, reach: number): Margins {
  const root = document.documentElement;
  const vw = root.clientWidth;
  const vh = root.clientHeight;
  const room = (distance: number) => Math.max(0, Math.min(reach, Math.floor(distance + 1e-3)));
  const offscreen = rect.bottom < 0 || rect.top > vh || rect.right < 0 || rect.left > vw;
  const scrollsY = offscreen || root.scrollHeight > vh;
  const scrollsX = offscreen || root.scrollWidth > vw;
  return {
    top: scrollsY ? reach : room(rect.top),
    right: scrollsX ? reach : room(vw - rect.right),
    bottom: scrollsY ? reach : room(vh - rect.bottom),
    left: scrollsX ? reach : room(rect.left),
  };
}
