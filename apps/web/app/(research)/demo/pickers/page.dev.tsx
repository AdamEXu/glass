import type { Metadata } from "next";
import { Suspense } from "react";
import { PickersDemo } from "@/demos/PickersDemo";

export const metadata: Metadata = { title: "Pickers — Liquid Glass" };

export default function PickersDemoPage() {
  // Suspense: the pickers start on today, read in the browser, not at build time.
  return (
    <Suspense>
      <PickersDemo />
    </Suspense>
  );
}
