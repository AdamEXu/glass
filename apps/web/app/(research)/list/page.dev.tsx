import { Suspense } from "react";
import { ListFixture } from "@/fixtures/ListFixture";

export default function ListFixturePage() {
  return (
    <Suspense>
      <ListFixture />
    </Suspense>
  );
}
