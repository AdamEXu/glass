import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const root = dirname(fileURLToPath(import.meta.url));
const dist = join(root, "dist");
const watch = process.argv.includes("--watch");

async function buildWorker() {
  const result = await esbuild.build({
    entryPoints: [join(root, "src/engine/worker.ts")],
    bundle: true,
    format: "iife",
    target: "es2022",
    minify: true,
    write: false,
    metafile: true,
    logOverride: { "module level directive": "silent" },
  });
  const code = result.outputFiles[0].text;
  mkdirSync(dist, { recursive: true });
  writeFileSync(join(dist, "worker.js"), code);
  return { code, inputs: Object.keys(result.metafile.inputs).map((input) => join(process.cwd(), input)) };
}

const inlineWorker: esbuild.Plugin = {
  name: "inline-worker",
  setup(build) {
    build.onResolve({ filter: /\/workerSource$/ }, (args) => ({ path: join(args.resolveDir, `${args.path}.ts`), namespace: "worker-source" }));
    build.onLoad({ filter: /.*/, namespace: "worker-source" }, async () => {
      const { code, inputs } = await buildWorker();
      return { contents: `export const workerSource = ${JSON.stringify(code)};`, loader: "js", watchFiles: inputs };
    });
  },
};

const library: esbuild.BuildOptions = {
  entryPoints: [join(root, "src/index.ts")],
  bundle: true,
  splitting: true,
  format: "esm",
  target: "es2022",
  outdir: dist,
  jsx: "automatic",
  external: ["react", "react-dom", "react/jsx-runtime"],
  banner: { js: '"use client";' },
  chunkNames: "chunks/[name]-[hash]",
  plugins: [inlineWorker],
  logOverride: { "module level directive": "silent" },
};

const styles: esbuild.BuildOptions = {
  entryPoints: [join(root, "src/styles/index.css")],
  bundle: true,
  outfile: join(dist, "styles.css"),
};

const declarations = () => execFileSync(join(root, "node_modules/.bin/tsc"), ["-p", join(root, "tsconfig.build.json")], { stdio: "inherit" });

if (watch) {
  const contexts = await Promise.all([esbuild.context(library), esbuild.context(styles)]);
  await Promise.all(contexts.map((context) => context.watch()));
  console.log("watching packages/glass");
} else {
  rmSync(dist, { recursive: true, force: true });
  await Promise.all([esbuild.build(library), esbuild.build(styles)]);
  declarations();
  console.log("built packages/glass/dist");
}
