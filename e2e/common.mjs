import { createRequire } from "node:module";

// Playwright is not a project dependency: install it where you run these
// checks (npm install --no-save playwright && npx playwright install chromium).
const { chromium } = createRequire(import.meta.url)("playwright");

export const BASE_URL = process.env.BASE_URL || "http://localhost:3000";

/** A browser context with GnoStudio's network set to the local gnodev node. */
export async function localContext() {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => localStorage.setItem("gnostudio:settings", JSON.stringify({ network: "local" })));
  return { browser, ctx };
}

export async function createProject(page, templateTitle, name) {
  await page.goto(`${BASE_URL}/forge`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "New project" }).first().click();
  await page.getByRole("dialog").getByText(templateTitle).click();
  await page.fill("#pname", name);
  await page.getByRole("button", { name: "Create project" }).click();
  await page.waitForURL(/\/forge\/p_/);
  await page.waitForSelector(".monaco-editor", { timeout: 30000 });
}

/** Reads and writes a file through the editor (window.monaco from the self-hosted loader). */
export const getFile = (page, file) =>
  page.evaluate((file) => window.monaco.editor.getModels().find((x) => x.uri.path.endsWith(file)).getValue(), file);

export const setFile = (page, file, content) =>
  page.evaluate(({ file, content }) => window.monaco.editor.getModels().find((x) => x.uri.path.endsWith(file)).setValue(content), { file, content });

export const panel = (page) => page.locator("[role=tabpanel][aria-label]").last();

export function check(cond, label) {
  if (!cond) {
    console.error(`FAIL ${label}`);
    process.exitCode = 1;
  } else console.log(`ok   ${label}`);
}

export const removeBuyerCheck = (v) => v.replace(/\tif cur\.Previous\(\)\.Address\(\) != e\.Buyer \{\n\t\tpanic\("only the buyer can release"\)\n\t\}\n/, "");
