import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";
import { rollup } from "rollup";
import { dts } from "rollup-plugin-dts";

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

// Every module index.ts re-exports is its own entry, so a consumer's bundler drops whole modules it never imports
// (with their top-level tables) instead of relying on statement-level tree shaking.
// The split entries' own files are bare re-exports nothing imports, so they are deleted after the build.
const reexported = [...readFileSync(join(root, "src/index.ts"), "utf8").matchAll(/export \{[^}]*\} from "\.\/([^"]+)"/g)].map((match) => match[1]);
const entryPoints = [
  { in: join(root, "src/index.ts"), out: "index" },
  ...[...new Set(reexported)].map((path) => ({ in: join(root, "src", path), out: `split/${path.replaceAll("/", "-")}` })),
];

const library: esbuild.BuildOptions = {
  entryPoints,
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

const types = join(root, "dist-types");

async function declarations() {
  rmSync(types, { recursive: true, force: true });
  execFileSync(join(root, "node_modules/.bin/tsc"), ["-p", join(root, "tsconfig.build.json"), "--outDir", types], { stdio: "inherit" });
  const bundle = await rollup({ input: join(types, "index.d.ts"), plugins: [dts()], external: [/^react(\/|$)/, /^react-dom(\/|$)/] });
  await bundle.write({ file: join(dist, "index.d.ts"), format: "es" });
  await bundle.close();
  rmSync(types, { recursive: true, force: true });
}

if (watch) {
  const contexts = await Promise.all([esbuild.context(library), esbuild.context(styles)]);
  await Promise.all(contexts.map((context) => context.watch()));
  console.log("watching packages/glass");
} else {
  rmSync(dist, { recursive: true, force: true });
  await Promise.all([esbuild.build(library), esbuild.build(styles)]);
  rmSync(join(dist, "split"), { recursive: true });
  await declarations();
  console.log("built packages/glass/dist");
}
