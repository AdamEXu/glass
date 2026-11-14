import { Suspense } from "react";
import { ControlsFixture } from "@/lab/ControlsFixture";

export default function Page() {
  return (
    <Suspense>
      <ControlsFixture />
    </Suspense>
  );
}
