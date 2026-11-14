import type { Metadata } from "next";
import { MenuDemo } from "@/demos/MenuDemo";

export const metadata: Metadata = { title: "Menu — Liquid Glass" };

export default function MenuDemoPage() {
  return <MenuDemo />;
}
