"use client";

import { CameraCutout, GlassProvider, type Idiom as PresentationIdiom, type Pose, StatusBar, useGlassSettings } from "@adamexu/glass";
import { type ReactNode, useRef } from "react";
import { useBoxSize } from "./useBoxSize";

export type DeviceIdiom = "phone" | "pad" | "duo-outer" | "duo-inner" | "duo-portrait";

const POSE: Record<DeviceIdiom, Pose> = { phone: "phone", pad: "pad", "duo-outer": "duoOuter", "duo-inner": "duoInnerLandscape", "duo-portrait": "duoInnerPortrait" };

export const glassIdiom = (idiom: DeviceIdiom) => (idiom === "phone" || idiom === "pad" ? idiom : "duo");

export const presentationIdiom = (idiom: DeviceIdiom): PresentationIdiom => (idiom === "phone" || idiom === "pad" ? idiom : idiom === "duo-outer" ? "duoOuter" : "duoInner");

export function DeviceScreen({ idiom, width, children }: { idiom: DeviceIdiom; width: number; children: ReactNode }) {
  const { scheme, tintAmount } = useGlassSettings();
  return (
    <>
      <GlassProvider scheme={scheme} tintAmount={tintAmount} idiom={glassIdiom(idiom)}>
        {children}
      </GlassProvider>
      <StatusBar pose={POSE[idiom]} scheme={scheme} cutout="on" width={width} />
      <CameraCutout pose={POSE[idiom]} mode="on" width={width} />
    </>
  );
}

export function Device({ idiom, className, children }: { idiom: DeviceIdiom; className?: string; children: ReactNode }) {
  const { scheme } = useGlassSettings();
  const screen = useRef<HTMLDivElement>(null);
  const size = useBoxSize(screen);
  return (
    <div ref={screen} data-snap className={`device device--${idiom} ${className ?? ""}`} data-scheme={scheme} style={{ colorScheme: scheme }}>
      {size ? (
        <div className="device__screen">
          <DeviceScreen idiom={idiom} width={size.width}>
            {children}
          </DeviceScreen>
        </div>
      ) : null}
    </div>
  );
}
