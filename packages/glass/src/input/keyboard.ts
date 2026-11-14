"use client";

import { type RefObject, useEffect } from "react";

/**
 * An on-screen keyboard adds to the scroll view's bottom inset on iOS instead of moving the page. While a field has focus,
 * what visualViewport says the keyboard covers goes on the host's scroller as bottom padding; the browser keeps the field
 * in view itself.
 */
export function useKeyboardInset(active: boolean, scroller: RefObject<HTMLElement | null> | null) {
  useEffect(() => {
    const vv = window.visualViewport;
    const el = scroller?.current;
    if (!active || !vv || !el) return;
    const before = el.style.paddingBottom;
    const update = () => {
      const covered = window.innerHeight - vv.height - vv.offsetTop;
      // Under ~120 px it's a browser's toolbar coming and going, not a keyboard.
      el.style.paddingBottom = covered > 120 ? `${Math.round(covered)}px` : before;
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      el.style.paddingBottom = before;
    };
  }, [active, scroller]);
}
