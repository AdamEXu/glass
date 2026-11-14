"use client";

import { Popover, type PopoverProps } from "@adamexu/glass";

const SIDES = { top: "top", bottom: "bottom", left: "left", right: "right" } as const;

export type GlassPopoverProps = Omit<PopoverProps, "placement"> & { side?: keyof typeof SIDES };

export function GlassPopover({ side, ...props }: GlassPopoverProps) {
  return <Popover placement={side && SIDES[side]} {...props} />;
}
