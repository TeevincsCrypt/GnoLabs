import { check, createProject, getFile, localContext, panel, removeBuyerCheck, setFile } from "./common.mjs";

const { browser, ctx } = await localContext();
const page = await ctx.newPage();
await createProject(page, "Escrow Realm", `escrow-ai-${Date.now() % 100000}`);
await setFile(page, "escrow.gno", removeBuyerCheck(await getFile(page, "escrow.gno")));

await page.getByRole("button", { name: "Run loop" }).click();
await page.waitForFunction(() => /5 passed, 1 failed/.test(document.body.innerText), null, { timeout: 120000 });
await page.getByRole("tab", { name: /Loop/ }).click();
await page.getByRole("button", { name: "Fix with AI" }).click();
const dlg = page.getByRole("dialog");
await dlg.waitFor({ timeout: 60000 });
check(/Discarded 1 invalid file proposal/.test(await dlg.innerText()), "invalid path rejected");
check(!(await getFile(page, "escrow.gno")).includes("only the buyer can release"), "nothing written before Apply");

await dlg.getByRole("button", { name: /^Apply/ }).click();
await page.waitForTimeout(300);
check((await getFile(page, "escrow.gno")).includes("only the buyer can release"), "fix applied");
check(await page.getByRole("button", { name: "Retest" }).isDisabled(), "Retest disabled during automatic retest");
await page.waitForFunction(() => /Fixed:/.test([...document.querySelectorAll("[role=tabpanel][aria-label]")].pop()?.innerText || ""), null, { timeout: 120000 });
check(/Fixed: TestOnlyBuyerReleases/.test(await panel(page).innerText()), "retest reports the fix");
await browser.close();
