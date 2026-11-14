import { Suspense } from "react";
import { ButtonFixture } from "@/lab/ButtonFixture";

export default function Page() {
  return (
    <Suspense>
      <ButtonFixture />
    </Suspense>
  );
}
