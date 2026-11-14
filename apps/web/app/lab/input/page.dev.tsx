import { Suspense } from "react";
import { InputFixture } from "@/lab/InputFixture";

export default function Page() {
  return (
    <Suspense>
      <InputFixture />
    </Suspense>
  );
}
