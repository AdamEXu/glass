"use client";

import type { ReactNode } from "react";
import { DemoPage, Phone } from "./Phone";

export function PresentationPhone({ title, offset, bare = false, children }: { title: string; offset?: number; bare?: boolean; children: ReactNode }) {
  return (
    <Phone title={title}>
      {bare ? (
        children
      ) : (
        <>
          <DemoPage title={title} offset={offset} />
          <div className="doc-pres-controls">{children}</div>
        </>
      )}
    </Phone>
  );
}
