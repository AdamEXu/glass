import { Suspense } from "react";
import { PresentationFixture } from "@/lab/PresentationFixture";

export default function Page() {
  return (
    <Suspense>
      <PresentationFixture />
    </Suspense>
  );
}
