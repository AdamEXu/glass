import type { Metadata } from "next";
import { Suspense } from "react";
import { GlassDemoApp } from "@/demos/app/GlassDemoApp";

export const metadata: Metadata = { title: "GlassDemo" };

export default function AppPage() {
  // Suspense: the query says the device, and the Pickers tab starts on now, read in the browser, not at build time.
  return (
    <Suspense>
      <GlassDemoApp />
    </Suspense>
  );
}
