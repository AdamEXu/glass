"use client";

import { SegmentedControl, type SegmentedControlProps } from "@adamexu/glass";

const SIZES = { sm: "small", default: "regular", lg: "large" } as const;

export type GlassSegmentedControlProps<T extends string> = Omit<SegmentedControlProps<T>, "size"> & { size?: keyof typeof SIZES };

export function GlassSegmentedControl<T extends string>({ size = "default", ...props }: GlassSegmentedControlProps<T>) {
  return <SegmentedControl<T> size={SIZES[size]} {...props} />;
}
