import { Suspense } from "react";
import { ContainerFixture } from "@/fixtures/ContainerFixture";

export default function ContainerFixturePage() {
  return (
    <Suspense>
      <ContainerFixture />
    </Suspense>
  );
}
