"use client";

import type { CSSProperties, ReactNode } from "react";
import { GlassGroup as GroupImpl } from "./group/GlassGroup";

export type GlassGroupProps = {
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
};

export function GlassGroup(props: GlassGroupProps) {
  return <GroupImpl {...props} />;
}
