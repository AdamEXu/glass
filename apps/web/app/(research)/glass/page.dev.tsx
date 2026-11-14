import { Suspense } from "react";
import { GlassFixture } from "@/fixtures/GlassFixture";

export default function GlassFixturePage() {
  return (
    <Suspense>
      <GlassFixture />
    </Suspense>
  );
}
