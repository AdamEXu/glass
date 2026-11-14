"use client";

import { CameraCutout, GlassProvider, StatusBar, useGlassSettings } from "@adamexu/glass";
import { type ReactNode, useRef } from "react";
import { useBoxSize } from "./useBoxSize";

export function Device({ idiom, className, children }: { idiom: "phone" | "pad"; className?: string; children: ReactNode }) {
  const { scheme, tintAmount } = useGlassSettings();
  const screen = useRef<HTMLDivElement>(null);
  const size = useBoxSize(screen);
  return (
    <div ref={screen} data-snap className={`device device--${idiom} ${className ?? ""}`} data-scheme={scheme} style={{ colorScheme: scheme }}>
      {size ? (
        <div className="device__screen">
          <GlassProvider scheme={scheme} tintAmount={tintAmount} idiom={idiom}>
            {children}
          </GlassProvider>
          <StatusBar pose={idiom} scheme={scheme} cutout="on" width={size.width} />
          <CameraCutout pose={idiom} mode="on" width={size.width} />
        </div>
      ) : null}
    </div>
  );
}
