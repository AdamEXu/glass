import type { Metadata } from "next";
import { SegmentedDemo } from "@/demos/SegmentedDemo";

export const metadata: Metadata = { title: "Segmented control — Liquid Glass" };

export default function SegmentedDemoPage() {
  return <SegmentedDemo />;
}
