import { Suspense } from "react";
import { InputFixture } from "@/fixtures/InputFixture";

export default function InputFixturePage() {
  return (
    <Suspense>
      <InputFixture />
    </Suspense>
  );
}
