"use client";

import type { Alert } from "@adamexu/glass";
import type { ComponentProps } from "react";

export { Alert as GlassAlertDialog } from "@adamexu/glass";
export type { PresentationAction as GlassAlertDialogAction } from "@adamexu/glass";
export type GlassAlertDialogProps = ComponentProps<typeof Alert>;
