import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, watch, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const root = dirname(fileURLToPath(import.meta.url));
const src = join(root, "src");
const fonts = join(root, "fonts");
const dist = join(root, "dist");

function* walk(dir: string): Generator<string> {
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* walk(path);
    else yield path;
  }
}

const isFile = (path: string) => existsSync(path) && statSync(path).isFile();

// Each module stays its own file, so consumers' bundlers see the module graph research wrote:
// `new Worker(new URL("./lens.worker.js", import.meta.url))`, CSS side-effect imports and JSON imports.
// Specifiers become fully specified because webpack requires that inside a "type": "module" package.
function specifier(from: string, spec: string): string {
  const target = resolve(dirname(from), spec);
  if (/\.tsx?$/.test(spec) && isFile(target)) return spec.replace(/\.tsx?$/, ".js");
  if (/\.(css|json)$/.test(spec) && isFile(target)) return spec;
  if (isFile(`${target}.ts`) || isFile(`${target}.tsx`)) return `${spec}.js`;
  if (isFile(join(target, "index.ts")) || isFile(join(target, "index.tsx"))) return `${spec}/index.js`;
  throw new Error(`${relative(root, from)}: cannot resolve "${spec}"`);
}

const relativeSpec = /((?:\bfrom|\bimport|\bnew URL\()\s*\(?\s*)"(\.\.?\/[^"]*)"/g;

async function compile(file: string) {
  const out = join(dist, relative(src, file)).replace(/\.tsx?$/, ".js");
  const { code } = await esbuild.transform(readFileSync(file, "utf8"), {
    loader: file.endsWith(".tsx") ? "tsx" : "ts",
    jsx: "automatic",
    format: "esm",
    target: "es2022",
    sourcefile: relative(root, file),
  });
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, code.replace(relativeSpec, (_, head: string, spec: string) => `${head}"${specifier(file, spec)}"`));
}

// The lens workers import the module that spawns them. Left as a module graph that cycle hangs Turbopack's
// production build, so each worker ships as one self-contained file with nothing to resolve.
async function compileWorker(file: string) {
  const out = join(dist, relative(src, file)).replace(/\.ts$/, ".js");
  const result = await esbuild.build({ entryPoints: [file], bundle: true, format: "esm", target: "es2022", platform: "browser", write: false });
  const code = result.outputFiles[0].text;
  if (/\bimport\b|new Worker/.test(code)) throw new Error(`${relative(root, file)}: bundled worker still imports or spawns`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, code);
}

// Research serves Inter from its app's /fonts/; the package ships the same files next to dist.
function copyCss(file: string) {
  const out = join(dist, relative(src, file));
  const toFonts = relative(dirname(out), join(dist, "fonts"));
  const css = readFileSync(file, "utf8").replace(/url\("\/fonts\/([^"]+)"\)/g, (_, name: string) => {
    if (!isFile(join(fonts, name))) throw new Error(`${relative(root, file)}: no font ${name} in fonts/`);
    return `url("${toFonts}/${name}")`;
  });
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, css);
}

function copy(file: string, from: string, to: string) {
  const out = join(to, relative(from, file));
  mkdirSync(dirname(out), { recursive: true });
  copyFileSync(file, out);
}

async function emit() {
  const jobs: Promise<void>[] = [];
  for (const file of walk(src)) {
    if (file.endsWith(".worker.ts")) jobs.push(compileWorker(file));
    else if (/\.tsx?$/.test(file)) jobs.push(compile(file));
    else if (file.endsWith(".css")) copyCss(file);
    else if (file.endsWith(".json")) copy(file, src, dist);
    else throw new Error(`${relative(root, file)}: no build rule`);
  }
  for (const file of walk(fonts)) copy(file, fonts, join(dist, "fonts"));
  await Promise.all(jobs);
}

function declarations() {
  execFileSync(join(root, "node_modules/.bin/tsc"), ["-p", join(root, "tsconfig.build.json"), "--outDir", dist], { stdio: "inherit" });
  for (const file of walk(dist)) {
    if (!file.endsWith(".d.ts")) continue;
    const from = join(src, relative(dist, file));
    const types = readFileSync(file, "utf8")
      .replace(/^import "[^"]+\.css";\n/gm, "")
      .replace(relativeSpec, (_, head: string, spec: string) => `${head}"${specifier(from, spec)}"`);
    writeFileSync(file, types);
  }
}

rmSync(dist, { recursive: true, force: true });
await emit();
if (process.argv.includes("--watch")) {
  let queued: NodeJS.Timeout | undefined;
  watch(src, { recursive: true }, () => {
    clearTimeout(queued);
    queued = setTimeout(() => emit().then(() => console.log("rebuilt packages/glass/dist"), (error) => console.error(error)), 50);
  });
  console.log("watching packages/glass/src");
} else {
  declarations();
  console.log("built packages/glass/dist");
}
