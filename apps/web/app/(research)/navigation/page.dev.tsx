import { Suspense } from "react";
import { NavigationFixture } from "@/fixtures/NavigationFixture";

export default function NavigationFixturePage() {
  return (
    <Suspense>
      <NavigationFixture />
    </Suspense>
  );
}
