import type { Metadata } from "next";
import { Playground } from "@/site/Playground";

export const metadata: Metadata = {
  title: "Playground",
  description: "Tweak the material, tint, appearance, shape and size of one piece of glass and copy the JSX.",
  alternates: { canonical: "/playground" },
};

export default function PlaygroundPage() {
  return (
    <main className="wrap pg-page">
      <header className="pg-page__head">
        <h1>Playground</h1>
        <p>One piece of glass. Change the material, the shape and what is behind it, then copy the JSX.</p>
      </header>
      <Playground />
    </main>
  );
}
