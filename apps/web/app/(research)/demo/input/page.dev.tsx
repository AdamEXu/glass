import type { Metadata, Viewport } from "next";
import { InputDemo } from "@/demos/InputDemo";

export const metadata: Metadata = { title: "Text input — Liquid Glass" };
// An on-screen keyboard covers the page instead of resizing it, as on iOS; web/ui/input/keyboard.ts adds its height to the scroll view's inset.
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", interactiveWidget: "resizes-visual" };

export default function InputDemoPage() {
  return <InputDemo />;
}
