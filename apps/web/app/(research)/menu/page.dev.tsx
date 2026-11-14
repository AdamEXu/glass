import { Suspense } from "react";
import { MenuFixture } from "@/fixtures/MenuFixture";

export default function Page() {
  return (
    <Suspense>
      <MenuFixture />
    </Suspense>
  );
}
