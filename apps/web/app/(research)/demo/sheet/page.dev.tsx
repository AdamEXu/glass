import type { Metadata } from "next";
import { SheetDemo } from "@/demos/SheetDemo";

export const metadata: Metadata = { title: "Sheet — Liquid Glass" };

export default function SheetDemoPage() {
  return <SheetDemo />;
}
