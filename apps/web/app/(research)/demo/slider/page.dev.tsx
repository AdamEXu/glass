import type { Metadata } from "next";
import { SliderDemo } from "@/demos/SliderDemo";

export const metadata: Metadata = { title: "Slider — Liquid Glass" };

export default function SliderDemoPage() {
  return <SliderDemo />;
}
