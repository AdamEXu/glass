import { Suspense } from "react";
import { SegmentedFixture } from "@/fixtures/SegmentedFixture";

export default function SegmentedFixturePage() {
  return (
    <Suspense>
      <SegmentedFixture />
    </Suspense>
  );
}
