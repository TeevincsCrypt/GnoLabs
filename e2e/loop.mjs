import { check, createProject, getFile, localContext, panel, removeBuyerCheck, setFile } from "./common.mjs";

const { browser, ctx } = await localContext();
const page = await ctx.newPage();
await createProject(page, "Escrow Realm", `escrow-loop-${Date.now() % 100000}`);
const original = await getFile(page, "escrow.gno");
await setFile(page, "escrow.gno", removeBuyerCheck(original));

await page.getByRole("button", { name: "Run loop" }).click();
await page.waitForFunction(() => /\d+ passed, \d+ failed|tests? passed/.test(document.body.innerText), null, { timeout: 120000 });
await page.getByRole("button", { name: "Run loop" }).waitFor({ state: "visible" });
await page.waitForFunction(() => !document.querySelector("button[disabled] .animate-spin"), null, { timeout: 120000 });
const loopText = await panel(page).innerText();
check(/Type-check passed/.test(loopText), "compile succeeds");
check(/5 passed, 1 failed/.test(loopText), "one test fails");

await page.getByRole("tab", { name: /Tests/ }).click();
check((await panel(page).innerText()).includes("TestOnlyBuyerReleases"), "failing test listed");

await setFile(page, "escrow.gno", original);
await page.getByRole("tab", { name: /Loop/ }).click();
await page.getByRole("button", { name: "Retest" }).click();
await page.waitForFunction(() => /Fixed:/.test([...document.querySelectorAll("[role=tabpanel][aria-label]")].pop()?.innerText || ""), null, { timeout: 120000 });
const retest = await panel(page).innerText();
check(/Fixed: TestOnlyBuyerReleases/.test(retest), "retest reports the fix");
check(/Compile: success → success/.test(retest), "compile status compared");
await browser.close();
