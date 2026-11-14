import { Suspense } from "react";
import { SwitchFixture } from "@/fixtures/SwitchFixture";

export default function SwitchFixturePage() {
  return (
    <Suspense>
      <SwitchFixture />
    </Suspense>
  );
}
