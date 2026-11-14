"use client";

import { useEffect } from "react";

/**
 * An on-screen keyboard (a phone's or tablet's browser) doesn't move the page on iOS: it adds to the scroll view's bottom inset, and the field's kept in view. A laptop's keyboard changes nothing.
 * While a field has focus: visualViewport says how much of the layout viewport it covers, which goes on the scroll view as padding. The browser itself scrolls the field into view.
 */
export function useKeyboardInset(active: boolean, root: { current: HTMLElement | null }) {
  useEffect(() => {
    const vv = window.visualViewport;
    const scroller = root.current?.closest<HTMLElement>(".nav-page__scroller, .list[data-standalone]");
    if (!active || !vv || !scroller) return;
    const before = scroller.style.paddingBottom;
    const update = () => {
      const covered = window.innerHeight - vv.height - vv.offsetTop;
      // (Under ~120 it's a browser's bar coming and going, not a keyboard.)
      scroller.style.paddingBottom = covered > 120 ? `${Math.round(covered)}px` : before;
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      scroller.style.paddingBottom = before;
    };
  }, [active, root]);
}
