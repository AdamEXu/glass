import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../packages/glass/src", import.meta.url));
const banned = [/location\.search/, /window\.__/];

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else if (/\.(tsx?|mjs|js|css)$/.test(name)) yield path;
  }
}

const hits = [];
for (const path of files(root)) {
  readFileSync(path, "utf8")
    .split("\n")
    .forEach((line, i) => {
      for (const pattern of banned) if (pattern.test(line)) hits.push(`${relative(process.cwd(), path)}:${i + 1}: ${line.trim()}`);
    });
}
if (hits.length) {
  console.error(`check-no-debug: ${hits.length} debug hook(s) in packages/glass/src:\n${hits.join("\n")}`);
  process.exit(1);
}
console.log("check-no-debug: clean");
