"use client";

import { GlassEffect } from "@adamexu/glass";
import type { ComponentProps } from "react";

export type GlassCardProps = ComponentProps<typeof GlassEffect>;

export function GlassCard({ shape = { type: "rect", cornerRadius: 34 }, ...props }: GlassCardProps) {
  return <GlassEffect shape={shape} {...props} />;
}
