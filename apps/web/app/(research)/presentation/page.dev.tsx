import { Suspense } from "react";
import { PresentationFixture } from "@/fixtures/PresentationFixture";

export default function PresentationFixturePage() {
  return (
    <Suspense>
      <PresentationFixture />
    </Suspense>
  );
}
