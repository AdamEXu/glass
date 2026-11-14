import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
const research = args.includes("--research") ? args[args.indexOf("--research") + 1] : "/Users/adam/.t3/projects/glass/web/ui";
const ours = join(root, "packages/glass/src");
const diffDoc = join(root, "packages/glass/RESEARCH_DIFF.md");

if (!existsSync(research)) {
  console.error(`research-parity: no research ui at ${research} (pass --research <path to glass/web/ui>)`);
  process.exit(2);
}

function files(dir) {
  const out = new Map();
  const walk = (at) => {
    for (const name of readdirSync(at)) {
      if (name === ".DS_Store") continue;
      const path = join(at, name);
      if (statSync(path).isDirectory()) walk(path);
      else out.set(relative(dir, path), readFileSync(path));
    }
  };
  walk(dir);
  return out;
}

function listed() {
  const section = readFileSync(diffDoc, "utf8").split(/^## /m).find((part) => part.startsWith("Source differences"));
  if (!section) throw new Error("RESEARCH_DIFF.md has no '## Source differences' section");
  const rows = new Map();
  for (const line of section.split("\n")) {
    const match = line.match(/^\|\s*`([^`]+)`\s*\|\s*(added|modified|removed)\s*\|/);
    if (match) rows.set(match[1], match[2]);
  }
  return rows;
}

const theirs = files(research);
const mine = files(ours);
const allowed = listed();

const actual = new Map();
for (const [path, bytes] of mine) {
  if (!theirs.has(path)) actual.set(path, "added");
  else if (!bytes.equals(theirs.get(path))) actual.set(path, "modified");
}
for (const path of theirs.keys()) if (!mine.has(path)) actual.set(path, "removed");

const unlisted = [...actual].filter(([path, kind]) => allowed.get(path) !== kind);
const stale = [...allowed].filter(([path, kind]) => actual.get(path) !== kind);
const identical = [...theirs.keys()].filter((path) => mine.has(path) && mine.get(path).equals(theirs.get(path))).length;

console.log(`research-parity: ${relative(root, ours)} vs ${research}`);
console.log(`  research files: ${theirs.size}, package files: ${mine.size}, byte-identical: ${identical}`);
for (const [path, kind] of actual) console.log(`  ${allowed.get(path) === kind ? "listed  " : "UNLISTED"} ${kind.padEnd(8)} ${path}`);
for (const [path, kind] of stale) if (!actual.has(path)) console.log(`  STALE    ${kind.padEnd(8)} ${path} (RESEARCH_DIFF.md lists it, but it does not differ)`);

if (unlisted.length || stale.length) {
  console.error(`research-parity: FAIL, ${unlisted.length} unlisted difference(s), ${stale.length} stale row(s) in RESEARCH_DIFF.md`);
  process.exit(1);
}
console.log(`research-parity: OK, every difference is listed in RESEARCH_DIFF.md`);
