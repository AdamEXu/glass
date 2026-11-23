import pkg from "../../../packages/glass/package.json";

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://glass.axu.dev").replace(/\/$/, "");
export const GITHUB_URL = "https://github.com/AdamEXu/glass";
export const NPM_URL = "https://www.npmjs.com/package/@adamexu/glass";
export const PACKAGE = pkg.name;
export const VERSION = pkg.version;
export const INSTALL = `npm i ${pkg.name}`;
export const REGISTRY_URL = `${SITE_URL}/r`;
