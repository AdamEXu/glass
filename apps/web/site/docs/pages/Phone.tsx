"use client";

import { type Frame, GlassProvider, PresentationRoot } from "@adamexu/glass";
import { type ReactNode, useLayoutEffect, useState } from "react";
import { useTheme } from "../../theme";
import { type DeviceIdiom, glassIdiom, presentationIdiom } from "../../ui/Device";

function useViewportFrame(element: HTMLElement | null) {
  const [frame, setFrame] = useState<Frame | null>(null);
  useLayoutEffect(() => {
    if (!element) return;
    const measure = () => {
      const r = element.getBoundingClientRect();
      setFrame((f) => (f && f.x === r.x && f.y === r.y && f.width === r.width && f.height === r.height ? f : { x: r.x, y: r.y, width: r.width, height: r.height }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, { capture: true, passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, { capture: true });
    };
  }, [element]);
  return frame;
}

export function Phone({ wide = false, idiom = "phone", children }: { title?: string; wide?: boolean; idiom?: DeviceIdiom; children: ReactNode }) {
  const { scheme, tintAmount } = useTheme();
  const [screen, setScreen] = useState<HTMLDivElement | null>(null);
  const frame = useViewportFrame(screen);
  return (
    <div ref={setScreen} className={`doc-phone${wide ? " doc-phone--wide" : ""}`} data-scheme={scheme} style={{ colorScheme: scheme }}>
      {frame && screen ? (
        <GlassProvider scheme={scheme} tintAmount={tintAmount} idiom={glassIdiom(idiom)}>
          <PresentationRoot idiom={presentationIdiom(idiom)} window={frame} root={screen}>
            {children}
          </PresentationRoot>
        </GlassProvider>
      ) : null}
    </div>
  );
}

const TILES = ["#ff5a1f", "#2b55ff", "#ffcf33", "#18b56b", "#ff8fb1", "#121211", "#d9d7cf", "#2b55ff", "#ff5a1f", "#18b56b", "#ffcf33", "#ff8fb1"];

export function DemoPage({ title, offset = 0 }: { title: string; offset?: number }) {
  return (
    <div className="doc-page">
      <span className="doc-page__title">{title}</span>
      <div className="doc-page__grid">
        {TILES.map((_, i) => (
          <div key={i} className="doc-tile">
            <span className="doc-tile__art" style={{ background: TILES[(i + offset) % TILES.length] }} />
            <span>Item {i + 1}</span>
            <span className="doc-tile__sub">{title}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
