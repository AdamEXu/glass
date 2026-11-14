"use client";

import { type HTMLAttributes, type Ref, useCallback, useRef } from "react";
import { BakeProvider, useBakeRoot } from "./engine/bake";
import { useGlassRender } from "./internal/settings";

export type GlassSurfaceProps = HTMLAttributes<HTMLDivElement> & {
  rigid?: boolean;
  ref?: Ref<HTMLDivElement>;
};

/**
 * Glass inside is drawn once at rest and scrolls with the page at no per-frame cost. Without `rigid` what lies under the
 * surface must be a flat colour; with it the backdrop is inside the surface and moves with it.
 */
export function GlassSurface({ rigid = false, ref, children, ...rest }: GlassSurfaceProps) {
  const root = useRef<HTMLDivElement | null>(null);
  const bake = useBakeRoot(root, { rigid, enabled: useGlassRender() === "glass" });
  const setRoot = useCallback(
    (element: HTMLDivElement | null) => {
      root.current = element;
      if (typeof ref === "function") ref(element);
      else if (ref) ref.current = element;
    },
    [ref],
  );
  return (
    <BakeProvider value={bake}>
      <div ref={setRoot} {...rest}>
        {children}
      </div>
    </BakeProvider>
  );
}
