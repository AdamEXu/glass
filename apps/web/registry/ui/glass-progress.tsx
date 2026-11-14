"use client";

import { ProgressView, type ProgressViewProps } from "@adamexu/glass";
import { useThemeColor } from "@/components/ui/glass";

export type GlassProgressProps = Omit<ProgressViewProps, "value" | "max"> & {
  /** 0 to 100, as shadcn's Progress; null or left out spins. */
  value?: number | null;
};

export function GlassProgress({ value, tint, ...props }: GlassProgressProps) {
  const primary = useThemeColor("--primary");
  return <ProgressView value={value} max={100} tint={tint ?? primary} {...props} />;
}
