import { Suspense } from "react";
import { SheetFixture } from "@/fixtures/SheetFixture";

export default function SheetFixturePage() {
  return (
    <Suspense>
      <SheetFixture />
    </Suspense>
  );
}
