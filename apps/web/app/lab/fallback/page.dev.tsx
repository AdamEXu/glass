import { Suspense } from "react";
import { FallbackLab } from "@/lab/FallbackLab";

export default function FallbackPage() {
  return (
    <Suspense>
      <FallbackLab />
    </Suspense>
  );
}
