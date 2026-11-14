import type { Metadata } from "next";
import { ButtonsDemo } from "@/demos/ButtonsDemo";

export const metadata: Metadata = { title: "Buttons — Liquid Glass" };

export default function ButtonsDemoPage() {
  return <ButtonsDemo />;
}
