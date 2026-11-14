import { Suspense } from "react";
import { SheetFixture } from "@/lab/SheetFixture";

export default function Page() {
  return (
    <Suspense>
      <SheetFixture />
    </Suspense>
  );
}
