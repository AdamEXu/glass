import type { Metadata } from "next";
import { ListDemo } from "@/demos/ListDemo";

export const metadata: Metadata = { title: "List and Form — Liquid Glass" };

export default function ListDemoPage() {
  return <ListDemo />;
}
