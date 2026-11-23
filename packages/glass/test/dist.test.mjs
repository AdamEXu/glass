import assert from "node:assert/strict";
import { existsSync, globSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = join(root, "dist");
const files = (pattern) => globSync(pattern, { cwd: dist }).map((name) => join(dist, name));
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

const missingFrom = (file, specs) =>
  specs.filter((spec) => !existsSync(resolve(dirname(file), spec))).map((spec) => `${relative(root, file)} -> ${spec}`);

test("dist is built", () => {
  assert.ok(existsSync(join(dist, "index.js")), "packages/glass/dist is missing: run pnpm --filter @adamexu/glass build");
});

test("every path the manifest names exists", () => {
  const paths = [pkg.main, pkg.module, pkg.types, ...pkg.files];
  for (const target of Object.values(pkg.exports)) paths.push(...(typeof target === "string" ? [target] : Object.values(target)));
  const missing = paths.filter((path) => !path.includes("*") && !existsSync(join(root, path)));
  assert.deepEqual(missing, []);
});

test("the package resolves by name, and each stylesheet through ./*.css", () => {
  const resolved = (spec) => fileURLToPath(import.meta.resolve(spec));
  assert.equal(resolved(pkg.name), join(dist, "index.js"));
  assert.equal(resolved(`${pkg.name}/package.json`), join(root, "package.json"));
  const css = files("**/*.css");
  assert.ok(css.length > 0);
  for (const file of css) assert.equal(resolved(`${pkg.name}/${relative(dist, file)}`), file);
});

test("every file a module, worker or declaration refers to exists", () => {
  const missing = [];
  for (const file of [...files("**/*.js"), ...files("**/*.d.ts")]) {
    const source = readFileSync(file, "utf8");
    const specs = [...source.matchAll(/(?:\bfrom|\bimport|\bnew URL\()\s*\(?\s*"(\.\.?\/[^"]*)"/g)].map((match) => match[1]);
    missing.push(...missingFrom(file, specs));
  }
  assert.deepEqual(missing, []);
});

test("every url() in the stylesheets exists, and Inter's woff2 files are used", () => {
  const missing = [];
  const fonts = new Set();
  for (const file of files("**/*.css")) {
    const urls = [...readFileSync(file, "utf8").matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map((match) => match[1]);
    const paths = urls.filter((url) => !/^(data:|#)/.test(url));
    missing.push(...missingFrom(file, paths));
    for (const path of paths) if (path.endsWith(".woff2")) fonts.add(resolve(dirname(file), path));
  }
  assert.deepEqual(missing, []);
  assert.deepEqual([...fonts].sort(), files("fonts/*.woff2").sort());
});

test("Inter's license ships beside its fonts", () => {
  const ofl = readFileSync(join(dist, "fonts/OFL.txt"), "utf8");
  assert.match(ofl, /^Copyright \(c\) 2016 The Inter Project Authors/);
  assert.match(ofl, /SIL OPEN FONT LICENSE Version 1\.1/);
});
