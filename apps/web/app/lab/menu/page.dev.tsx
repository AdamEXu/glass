import { Suspense } from "react";
import { MenuFixture } from "@/lab/MenuFixture";

export default function Page() {
  return (
    <Suspense>
      <MenuFixture />
    </Suspense>
  );
}
