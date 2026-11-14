import type { Metadata } from "next";
import { GlassDemo } from "@/demos/GlassDemo";

export const metadata: Metadata = { title: "Glass — Liquid Glass" };

export default function GlassDemoPage() {
  return <GlassDemo />;
}
