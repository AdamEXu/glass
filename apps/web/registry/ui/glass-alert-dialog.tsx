"use client";

import { Alert, type AlertProps } from "@adamexu/glass";

export type GlassAlertDialogProps = Omit<AlertProps, "message" | "actions"> & {
  description?: string;
  cancelLabel?: string;
  actionLabel?: string;
  destructive?: boolean;
  onAction?: () => void;
  onCancel?: () => void;
};

export function GlassAlertDialog({ description, cancelLabel = "Cancel", actionLabel = "Continue", destructive, onAction, onCancel, ...props }: GlassAlertDialogProps) {
  return (
    <Alert
      message={description}
      actions={[
        { label: cancelLabel, role: "cancel", onAction: onCancel },
        { label: actionLabel, role: destructive ? "destructive" : undefined, onAction },
      ]}
      {...props}
    />
  );
}
