import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const args = process.argv.slice(2);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1].split(",") : null;
const names = readdirSync(join(root, "examples")).filter((name) => existsSync(join(root, "examples", name, "package.json")) && (!only || only.includes(name)));

if (!existsSync(join(root, ".pack/glass.tgz"))) {
  console.error("examples: no .pack/glass.tgz, run `pnpm tarball` after building the package");
  process.exit(1);
}

const run = (cwd, command, commandArgs) => execFileSync(command, commandArgs, { cwd, stdio: "inherit", env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" } });

for (const name of names) {
  const dir = join(root, "examples", name);
  console.log(`\n== examples/${name}`);
  // npm keeps an installed file: tarball whose version did not change, so drop it to pick up the fresh pack.
  // Bundler caches key on that same unchanged version, so they go too.
  for (const stale of ["node_modules/@adamexu", "node_modules/.vite", ".next"]) rmSync(join(dir, stale), { recursive: true, force: true });
  rmSync(join(dir, "package-lock.json"), { force: true });
  run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
  run(dir, "npm", ["run", "build"]);
}
console.log(`\nexamples built: ${names.join(", ")}`);
