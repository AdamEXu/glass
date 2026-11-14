import { Suspense } from "react";
import { SegmentedFixture } from "@/lab/SegmentedFixture";

export default function Page() {
  return (
    <Suspense>
      <SegmentedFixture />
    </Suspense>
  );
}
