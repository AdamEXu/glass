import { Suspense } from "react";
import { ButtonFixture } from "@/fixtures/ButtonFixture";

export default function ButtonFixturePage() {
  return (
    <Suspense>
      <ButtonFixture />
    </Suspense>
  );
}
