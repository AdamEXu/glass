"use client";

import { Button, type ButtonProps } from "@adamexu/glass";
import { useThemeColor } from "@/components/ui/glass";

const VARIANTS = {
  default: "glassProminent",
  destructive: "glassProminent",
  outline: "bordered",
  secondary: "glass",
  ghost: "borderless",
  link: "plain",
} as const;

const SIZES = {
  default: "regular",
  xs: "mini",
  sm: "small",
  lg: "large",
  icon: "regular",
  "icon-xs": "mini",
  "icon-sm": "small",
  "icon-lg": "large",
} as const;

export type GlassButtonProps = Omit<ButtonProps, "variant" | "size"> & {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
};

// A prominent button's label is white: a light --primary (shadcn's dark theme) keeps the system accent instead.
function prominentTint(color: string | undefined) {
  const [r, g, b] = (color?.match(/[\d.]+/g) ?? []).map(Number);
  return color && 0.2126 * r + 0.7152 * g + 0.0722 * b < 160 ? color : undefined;
}

export function GlassButton({ variant = "default", size = "default", tint, shape, ...props }: GlassButtonProps) {
  const primary = useThemeColor("--primary");
  const themed = variant === "default" ? prominentTint(primary) : variant === "outline" || variant === "ghost" || variant === "link" ? primary : undefined;
  return (
    <Button
      variant={VARIANTS[variant]}
      size={SIZES[size]}
      destructive={variant === "destructive"}
      tint={tint ?? themed}
      shape={shape ?? (size.startsWith("icon") ? "circle" : "automatic")}
      {...props}
    />
  );
}
