"use client";

import { Sheet, type SheetProps } from "@adamexu/glass";

export type GlassSheetProps = SheetProps;

export function GlassSheet({ detents = ["medium", "large"], ...props }: GlassSheetProps) {
  return <Sheet detents={detents} {...props} />;
}
