import Link from "next/link";
import { CASES } from "@/scripts/cases.mjs";

export default function Lab() {
  return (
    <main style={{ padding: 24, display: "grid", gap: 8 }}>
      <h1>Parity lab</h1>
      <Link href="/lab/autosize">auto size</Link>
      <Link href="/lab/scheme">scheme=&quot;system&quot;</Link>
      <Link href="/lab/fallback">fallback (in Chrome: /lab/fallback?force=fallback)</Link>
      <Link href="/lab/a11y">reduced motion and transparency</Link>
      <Link href="/lab/input">input (?scene= research JSON, container none)</Link>
      {Object.entries(CASES).map(([name, query]) => (
        <Link key={name} href={`/lab/glass?${query}`}>
          {name}
        </Link>
      ))}
    </main>
  );
}
