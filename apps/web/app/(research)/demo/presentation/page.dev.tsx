import type { Metadata } from "next";
import { PresentationDemo } from "@/demos/PresentationDemo";

export const metadata: Metadata = { title: "Alert, Dialog and Popover — Liquid Glass" };

export default function PresentationDemoPage() {
  return <PresentationDemo />;
}
