import type { Metadata } from "next";
import { NavigationDemo } from "@/demos/NavigationDemo";

export const metadata: Metadata = { title: "Navigation bar — Liquid Glass" };

export default function NavigationDemoPage() {
  return <NavigationDemo />;
}
