import type { Metadata } from "next";
import { ControlsDemo } from "@/demos/ControlsDemo";

export const metadata: Metadata = { title: "Small controls — Liquid Glass" };

export default function ControlsDemoPage() {
  return <ControlsDemo />;
}
