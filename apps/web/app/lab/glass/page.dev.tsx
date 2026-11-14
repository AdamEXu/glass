import { Suspense } from "react";
import { GlassFixture } from "@/lab/GlassFixture";

export default function GlassFixturePage() {
  return (
    <Suspense>
      <GlassFixture />
    </Suspense>
  );
}
