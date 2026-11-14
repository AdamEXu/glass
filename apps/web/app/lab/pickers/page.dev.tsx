import { Suspense } from "react";
import { PickersFixture } from "@/lab/PickersFixture";

export default function Page() {
  return (
    <Suspense>
      <PickersFixture />
    </Suspense>
  );
}
