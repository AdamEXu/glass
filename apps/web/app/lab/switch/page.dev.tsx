import { Suspense } from "react";
import { SwitchFixture } from "@/lab/SwitchFixture";

export default function Page() {
  return (
    <Suspense>
      <SwitchFixture />
    </Suspense>
  );
}
