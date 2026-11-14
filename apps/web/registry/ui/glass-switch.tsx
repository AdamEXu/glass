"use client";

import { Switch, type SwitchProps } from "@adamexu/glass";

export type GlassSwitchProps = SwitchProps;

export function GlassSwitch(props: GlassSwitchProps) {
  return <Switch {...props} />;
}
