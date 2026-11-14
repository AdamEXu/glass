import type { Metadata } from "next";
import { ContainersDemo } from "@/demos/ContainersDemo";

export const metadata: Metadata = { title: "Containers — Liquid Glass" };

export default function ContainersDemoPage() {
  return <ContainersDemo />;
}
