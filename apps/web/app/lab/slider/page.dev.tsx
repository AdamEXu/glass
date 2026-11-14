import { Suspense } from "react";
import { SliderFixture } from "@/lab/SliderFixture";

export default function Page() {
  return (
    <Suspense>
      <SliderFixture />
    </Suspense>
  );
}
