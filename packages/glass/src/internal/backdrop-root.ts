import { type RefObject, useEffect } from "react";

const dev = typeof process !== "undefined" && process.env.NODE_ENV !== "production";
const warned = new WeakSet<Element>();

// Rehearsals draw controls through one device pixel to compile their pipelines ahead of use: unseen on purpose.
const REHEARSAL = '[data-phase="rehearsing"], .glass-menu-layer[data-phase="closed"], .tab-bar__rehearsal, .glass-segmented__rehearsal, .glass-switch__rehearsal, .glass-slider__rehearsal';

function backdropRootReason(style: CSSStyleDeclaration): string | null {
  if (style.opacity !== "" && Number(style.opacity) < 1) return `opacity: ${style.opacity}`;
  if (style.filter && style.filter !== "none") return `filter: ${style.filter}`;
  if (style.maskImage && style.maskImage !== "none") return `mask-image: ${style.maskImage}`;
  if (style.clipPath && style.clipPath !== "none") return `clip-path: ${style.clipPath}`;
  if (style.backdropFilter && style.backdropFilter !== "none") return `backdrop-filter: ${style.backdropFilter}`;
  if (style.mixBlendMode && style.mixBlendMode !== "normal") return `mix-blend-mode: ${style.mixBlendMode}`;
  return null;
}

/**
 * An ancestor that is a backdrop root cuts glass off from the page: its filters read nothing past it and draw their box opaque.
 * Development builds say so once per glass.
 */
export function useBackdropRootWarning(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!dev) return;
    const element = ref.current;
    if (!element || warned.has(element)) return;
    for (let el = element.parentElement; el && el !== document.documentElement; el = el.parentElement) {
      if (el.matches(REHEARSAL)) return;
      const reason = backdropRootReason(getComputedStyle(el));
      if (!reason) continue;
      warned.add(element);
      console.warn(`@adamexu/glass: an ancestor of this glass has ${reason}, which makes it a backdrop root: the glass cannot see the page behind it. Fade or clip the glass itself (--glass-alpha) instead.`, el, element);
      return;
    }
  });
}
