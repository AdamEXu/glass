import Link from "next/link";
import { CASES } from "@/scripts/cases.mjs";

export default function Lab() {
  return (
    <main style={{ padding: 24, display: "grid", gap: 8 }}>
      <h1>Parity lab</h1>
      {Object.entries(CASES).map(([name, query]) => (
        <Link key={name} href={`/lab/glass?${query}`}>
          {name}
        </Link>
      ))}
    </main>
  );
}
