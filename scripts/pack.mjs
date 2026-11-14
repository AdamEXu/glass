import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const pkg = join(root, "packages/glass");
const out = join(root, ".pack");
const { version } = JSON.parse(readFileSync(join(pkg, "package.json"), "utf8"));

mkdirSync(out, { recursive: true });
const tarball = join(out, `adamexu-glass-${version}.tgz`);
rmSync(tarball, { force: true });
execFileSync("npm", ["pack", "--pack-destination", out], { cwd: pkg, stdio: ["ignore", "ignore", "inherit"] });
copyFileSync(tarball, join(out, "glass.tgz"));
console.log(`packed ${tarball} -> .pack/glass.tgz`);
