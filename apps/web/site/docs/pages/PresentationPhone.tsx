"use client";

import { type Frame, PresentationRoot } from "@adamexu/glass";
import { type ReactNode, useLayoutEffect, useState } from "react";
import { DemoPage, Phone } from "./Phone";

export function PresentationPhone({ title, offset, bare = false, children }: { title: string; offset?: number; bare?: boolean; children: ReactNode }) {
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  const [win, setWin] = useState<Frame | null>(null);
  useLayoutEffect(() => {
    if (!frame) return;
    const measure = () => {
      const r = frame.getBoundingClientRect();
      setWin((w) => (w && w.x === r.x && w.y === r.y && w.width === r.width && w.height === r.height ? w : { x: r.x, y: r.y, width: r.width, height: r.height }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, { capture: true, passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, { capture: true });
    };
  }, [frame]);
  return (
    <Phone title={title}>
      <div ref={setFrame} className="doc-pres-window">
        {bare ? null : <DemoPage title={title} offset={offset} />}
        {win && frame ? (
          <PresentationRoot idiom="phone" window={win} root={frame}>
            {bare ? children : <div className="doc-pres-controls">{children}</div>}
          </PresentationRoot>
        ) : null}
      </div>
    </Phone>
  );
}
