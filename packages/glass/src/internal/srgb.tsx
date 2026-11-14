"use client";

import { type CSSProperties, type ReactNode, type SVGProps, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { useBake } from "../engine/bake";
import { ensureSpaceLayers, type FilterSpace, filterSpace, P3_TO_SRGB, SPACE_LAYERS, SRGB_TO_P3, subscribeFilterSpace } from "../engine/colorSpace";

const TO_SRGB = `url(#${SPACE_LAYERS.toSrgb})`;
const TO_DISPLAY = `url(#${SPACE_LAYERS.toDisplay})`;

/** The space backdrop filters run in (engine/colorSpace.ts); "srgb" on the server and in the first render. */
export function useFilterSpace(): FilterSpace {
  return useSyncExternalStore(subscribeFilterSpace, filterSpace, () => "srgb");
}

/**
 * A `<filter>` whose primitives run in sRGB whatever the display: on a P3
 * display the backdrop is converted to sRGB before `children` and their
 * result back after. `children` must read the backdrop as the default input,
 * not by `SourceGraphic`.
 */
export function SrgbFilter({ children, ...props }: SVGProps<SVGFilterElement> & { children: ReactNode }) {
  const p3 = useFilterSpace() === "p3";
  return (
    <filter {...props} colorInterpolationFilters="sRGB">
      {p3 ? <feColorMatrix colorInterpolationFilters="linearRGB" type="matrix" values={P3_TO_SRGB} /> : null}
      {children}
      {p3 ? <feColorMatrix colorInterpolationFilters="linearRGB" type="matrix" values={SRGB_TO_P3} /> : null}
    </filter>
  );
}

/**
 * Children blended in sRGB on a P3 display (engine/colorSpace.ts SPACE_LAYERS):
 * a backdrop layer turning what is under the box into sRGB levels, the
 * children, and one turning it all back. Colors drawn by the children must be
 * written with `spellInSrgb` while `active`. Off (or in sRGB) it renders the
 * children alone. The children must be positioned (they paint in order with
 * the layers), and nothing between here and the page may be a backdrop root
 * (opacity, filter, mask, clip-path).
 */
export function SrgbBlend({ active, live = false, style, children }: { active: boolean; /** Comes and goes with a touch: never baked. */ live?: boolean; style?: CSSProperties; children: ReactNode }) {
  useLayoutEffect(() => {
    if (active) ensureSpaceLayers();
  }, [active]);
  const bake = useBake();
  const toSrgb = useRef<HTMLSpanElement>(null);
  const toDisplay = useRef<HTMLSpanElement>(null);
  const host = useRef<HTMLSpanElement>(null);
  const baked = active && !live && !!bake;
  useLayoutEffect(() => {
    if (!baked || !toSrgb.current || !host.current) return;
    const element = toSrgb.current.parentElement!;
    return bake.register({
      element,
      host: host.current,
      flat: true,
      layers: () => {
        const content: HTMLElement[] = [];
        for (let el = toSrgb.current!.nextElementSibling; el && el !== toDisplay.current; el = el.nextElementSibling) content.push(el as HTMLElement);
        return { box: toSrgb.current!.getBoundingClientRect(), filters: [TO_SRGB, TO_DISPLAY], content };
      },
    });
  }, [baked, bake]);
  return (
    <>
      {baked ? <span ref={host} aria-hidden="true" className="glass-bake" /> : null}
      {active ? <span ref={toSrgb} aria-hidden="true" className="srgb-blend srgb-blend--to-srgb" style={{ backdropFilter: TO_SRGB, WebkitBackdropFilter: TO_SRGB, ...style }} /> : null}
      {children}
      {active ? <span ref={toDisplay} aria-hidden="true" className="srgb-blend srgb-blend--to-display" style={{ backdropFilter: TO_DISPLAY, WebkitBackdropFilter: TO_DISPLAY, ...style }} /> : null}
    </>
  );
}
