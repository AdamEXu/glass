"use client";

import { Glass, type GlassProps } from "@adamexu/glass";
import { useThemeLength } from "@/components/ui/glass";

export type GlassCardProps = Omit<GlassProps, "shape"> & { radius?: number };

export function GlassCard({ radius, style, ...props }: GlassCardProps) {
  const themeRadius = useThemeLength("--radius", 10);
  return <Glass shape={{ radius: radius ?? themeRadius * 1.4 }} style={{ padding: 24, ...style }} {...props} />;
}
