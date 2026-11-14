import { Suspense } from "react";
import { NavigationFixture } from "@/lab/NavigationFixture";

export default function Page() {
  return (
    <Suspense>
      <NavigationFixture />
    </Suspense>
  );
}
