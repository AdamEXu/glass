import { Suspense } from "react";
import { ListFixture } from "@/lab/ListFixture";

export default function Page() {
  return (
    <Suspense>
      <ListFixture />
    </Suspense>
  );
}
