"use client";

import { Slider, type SliderProps } from "@adamexu/glass";
import { useThemeColor } from "@/components/ui/glass";

export type GlassSliderProps = Omit<SliderProps, "value" | "defaultValue" | "onValueChange" | "onValueCommit"> & {
  value?: number[];
  defaultValue?: number[];
  onValueChange?: (value: number[]) => void;
  onValueCommit?: (value: number[]) => void;
};

export function GlassSlider({ value, defaultValue, onValueChange, onValueCommit, min = 0, max = 100, tint, ...props }: GlassSliderProps) {
  const primary = useThemeColor("--primary");
  return (
    <Slider
      value={value?.[0]}
      defaultValue={defaultValue?.[0]}
      onValueChange={onValueChange && ((next) => onValueChange([next]))}
      onValueCommit={onValueCommit && ((next) => onValueCommit([next]))}
      min={min}
      max={max}
      tint={tint ?? primary}
      {...props}
    />
  );
}
