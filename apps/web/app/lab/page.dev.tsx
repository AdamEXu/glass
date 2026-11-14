import Link from "next/link";
import { CASES } from "@/scripts/cases.mjs";
import { TABBAR_CASES } from "@/scripts/tabbar-cases.mjs";

export default function Lab() {
  return (
    <main style={{ padding: 24, display: "grid", gap: 8 }}>
      <h1>Parity lab</h1>
      <Link href="/lab/autosize">auto size</Link>
      <Link href="/lab/scheme">scheme=&quot;system&quot;</Link>
      <Link href="/lab/fallback">fallback (in Chrome: /lab/fallback?force=fallback)</Link>
      <Link href="/lab/a11y">reduced motion and transparency</Link>
      <Link href="/lab/input">input (?scene= research JSON, container none)</Link>
      <Link href="/lab/controls">stepper, progress, gauge, link</Link>
      <Link href="/lab/pickers">pickers (research scene JSON in ?scene=)</Link>
      <Link href="/lab/navigation">navigation stack</Link>
      <Link href="/lab/list">list and form</Link>
      {Object.entries(CASES).map(([name, query]) => (
        <Link key={name} href={`/lab/glass?${query}`}>
          {name}
        </Link>
      ))}
      {Object.entries(TABBAR_CASES).map(([name, { query }]) => (
        <Link key={name} href={`/lab/tabbar?${query}${query ? "&" : ""}idiom=phone&style=automatic&customize=1`}>
          {name}
        </Link>
      ))}
    </main>
  );
}
