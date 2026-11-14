import type { Metadata } from "next";
import { SwitchDemo } from "@/demos/SwitchDemo";

export const metadata: Metadata = { title: "Switch — Liquid Glass" };

export default function SwitchDemoPage() {
  return <SwitchDemo />;
}
