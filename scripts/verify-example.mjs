import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { _electron, chromium } from "playwright";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const url = flag("--url", null);
const electronMain = flag("--electron", null);
const out = resolve(flag("--out", "example.png"));
const csp = flag("--csp", null);
const headless = args.includes("--headless");
const expected = flag("--expect-console", null);

if (!url && !electronMain) {
  console.error("usage: verify-example.mjs --url URL | --electron APP_DIR [--out PNG] [--csp POLICY] [--expect-console REGEX] [--headless]");
  process.exit(2);
}

const problems = [];
const notes = { workers: 0, scripts: new Set(), console: [] };
let browser;
let app;
let page;

// Real display colour profile: Playwright's default --force-color-profile=srgb once hid a real bug.
if (electronMain) {
  const dir = resolve(electronMain);
  const executablePath = createRequire(resolve(dir, "package.json"))("electron");
  app = await _electron.launch({ executablePath, args: [dir], cwd: dir });
  page = await app.firstWindow();
  if (!headless) await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setPosition(-3000, -3000));
} else {
  browser = await chromium.launch({ channel: "chrome", headless, ignoreDefaultArgs: ["--force-color-profile=srgb"], args: headless ? [] : ["--window-position=-3000,-3000"] });
  page = await browser.newPage({ viewport: { width: 520, height: 900 }, deviceScaleFactor: 2 });
}

page.on("worker", () => (notes.workers += 1));
page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));
page.on("console", (message) => {
  if (message.type() !== "error" && message.type() !== "warning") return;
  const line = `${message.type()}: ${message.text()} (${message.location().url})`;
  notes.console.push(line);
  if (message.type() === "error" && !(expected && new RegExp(expected).test(line))) problems.push(`console ${line}`);
});
page.on("requestfailed", (request) => problems.push(`request failed: ${request.url()} ${request.failure()?.errorText}`));
page.on("response", (response) => {
  if (response.status() >= 400) problems.push(`HTTP ${response.status()}: ${response.url()}`);
  if (response.request().resourceType() === "script") notes.scripts.add(response.url());
});

if (csp) {
  await page.route("**/*", async (route) => {
    if (route.request().resourceType() !== "document") return route.continue();
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), "content-security-policy": csp } });
  });
}

if (url) await page.goto(url, { waitUntil: "load" });
else await page.waitForLoadState("load");

const settle = async (step) => {
  try {
    await page.waitForFunction(
      () => {
        const glass = [...document.querySelectorAll(".glass-effect:not(.glass-effect--member)")];
        return glass.length > 0 && glass.every((el) => el.dataset.ready === "true");
      },
      null,
      { timeout: 30_000 },
    );
  } catch {
    problems.push(`${step}: glass never became ready`);
  }
  await page.waitForTimeout(600);
  const state = await page.evaluate(() => ({
    glass: document.querySelectorAll(".glass-effect").length,
    fallback: [...document.querySelectorAll("[data-fallback]")].map((el) => el.getAttribute("data-fallback")),
    feImages: document.querySelectorAll("feImage").length,
    dataMaps: [...document.querySelectorAll("feImage")].filter((el) => (el.getAttribute("href") ?? "").startsWith("data:")).length,
  }));
  if (state.fallback.length) problems.push(`${step}: fallback rendering (${[...new Set(state.fallback)].join(", ")})`);
  if (!state.feImages || !state.dataMaps) problems.push(`${step}: no glass maps in the page`);
  return { step, ...state, scripts: notes.scripts.size };
};

const steps = [await settle("load")];
const click = async (role, name, step) => {
  await page.getByRole(role, { name, exact: true }).click({ force: true });
  steps.push(await settle(step));
};
await click("radio", "Clear", "tint 0 light (lazy table)");
await click("radio", "Tinted", "tint 1 light (lazy table)");
await page.getByRole("switch").click({ force: true });
steps.push(await settle("dark"));
await click("radio", "Clear", "tint 0 dark (lazy table)");
await click("tab", "Explore", "tab Explore");
await click("tab", "Home", "tab Home");
await click("radio", "Default", "tint default dark");
mkdirSync(dirname(out), { recursive: true });
await page.waitForTimeout(1500);
await page.screenshot({ path: out.replace(/\.png$/, "-dark.png") });
await page.getByRole("switch").click({ force: true });
steps.push(await settle("light"));
await page.waitForTimeout(1500);
await page.screenshot({ path: out });

const report = { target: url ?? electronMain, csp, workers: notes.workers, steps, console: notes.console, problems };
writeFileSync(out.replace(/\.png$/, ".json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await (app ?? browser).close();
process.exit(problems.length ? 1 : 0);
