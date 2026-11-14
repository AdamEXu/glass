import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// REGISTRY_URL: where public/r is served; items name their base item by URL. GLASS_SPEC: what `@adamexu/glass`
// resolves to on install (a version range, or file:/path/to/glass.tgz to test before publishing).
const root = fileURLToPath(new URL("..", import.meta.url));
const web = join(root, "apps/web");
const args = process.argv.slice(2);
const check = args.includes("--check");
const outArg = args.includes("--out") ? args[args.indexOf("--out") + 1] : null;
const { version } = JSON.parse(readFileSync(join(root, "packages/glass/package.json"), "utf8"));
const registryUrl = (process.env.REGISTRY_URL ?? "https://raw.githubusercontent.com/AdamEXu/glass/main/apps/web/public/r").replace(/\/$/, "");
const glassSpec = process.env.GLASS_SPEC ?? `^${version}`;

const source = JSON.parse(readFileSync(join(web, "registry.json"), "utf8"));
const local = new Set(source.items.map((item) => item.name));
const registry = {
  ...source,
  items: source.items.map((item) => ({
    ...item,
    dependencies: item.dependencies?.map((dep) => (dep === "@adamexu/glass" ? `@adamexu/glass@${glassSpec}` : dep)),
    registryDependencies: item.registryDependencies?.map((dep) => (local.has(dep) ? `${registryUrl}/${dep}.json` : dep)),
  })),
};

const scratch = mkdtempSync(join(tmpdir(), "glass-registry-"));
const out = check ? join(scratch, "r") : outArg ? resolve(outArg) : join(web, "public/r");
const manifest = join(web, ".registry.build.json");
writeFileSync(manifest, JSON.stringify(registry, null, 2));
try {
  if (!check) rmSync(out, { recursive: true, force: true });
  execFileSync(join(web, "node_modules/.bin/shadcn"), ["build", manifest, "--output", relative(web, out) || out, "--cwd", web], { stdio: "inherit" });
} finally {
  rmSync(manifest, { force: true });
}

if (check) {
  const committed = join(web, "public/r");
  const names = (dir) => readdirSync(dir).sort();
  const stale = [...new Set([...names(out), ...names(committed)])].filter((name) => {
    try {
      return readFileSync(join(out, name), "utf8") !== readFileSync(join(committed, name), "utf8");
    } catch {
      return true;
    }
  });
  rmSync(scratch, { recursive: true, force: true });
  if (stale.length) {
    console.error(`build-registry: apps/web/public/r is stale (${stale.join(", ")}); run pnpm build-registry`);
    process.exit(1);
  }
  console.log("build-registry: public/r is up to date");
} else {
  rmSync(scratch, { recursive: true, force: true });
  console.log(`build-registry: ${registry.items.length} items -> ${relative(root, out)} (${registryUrl}, @adamexu/glass@${glassSpec})`);
}
