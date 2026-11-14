import { Suspense } from "react";
import { PickersFixture } from "@/fixtures/PickersFixture";

export default function PickersFixturePage() {
  return (
    <Suspense>
      <PickersFixture />
    </Suspense>
  );
}
