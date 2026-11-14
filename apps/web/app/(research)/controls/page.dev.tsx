import { Suspense } from "react";
import { ControlsFixture } from "@/fixtures/ControlsFixture";

export default function ControlsFixturePage() {
  return (
    <Suspense>
      <ControlsFixture />
    </Suspense>
  );
}
