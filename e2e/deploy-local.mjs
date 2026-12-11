// Drives the deploy dialog with a test wallet. The wallet implements the
// injected Adena methods GnoLabs calls; its DoContract signs and broadcasts
// the real addpkg transaction with gnokey against a local gnodev node.
import { check, createProject, localContext } from "./common.mjs";
import { ADDR, installTestWallet } from "./wallet.mjs";

const { browser, ctx } = await localContext();
const calls = await installTestWallet(ctx);

const page = await ctx.newPage();
const name = `deploy${Date.now() % 100000}`;
await createProject(page, "Counter Realm", name);
await page.getByRole("button", { name: "Deploy", exact: true }).click();
const dlg = page.getByRole("dialog");
await dlg.getByRole("button", { name: "Connect Adena" }).click();
await dlg.getByRole("button", { name: /Switch Adena to/ }).click();
check(calls.slice(0, 4).join(",") === "AddEstablish,SwitchNetwork dev,AddNetwork dev,SwitchNetwork dev", "wrong network detected, network added and switched");
await page.waitForFunction(() => !/Pre-deploy checks are running/.test(document.querySelector("[role=dialog]").innerText), null, { timeout: 90000 });
check((await dlg.locator("#pkgpath").inputValue()) === `gno.land/r/${ADDR}/${name}`, "path defaults to the signer's namespace");
const signButton = dlg.getByRole("button", { name: /sign in Adena/ });
check(await signButton.isDisabled(), "signing needs explicit authorization");
await dlg.locator("input[type=checkbox]").check();
await signButton.click();
await page.waitForFunction(() => /Inspect in/.test(document.querySelector("[role=dialog]")?.innerText || ""), null, { timeout: 120000 });
await page.waitForFunction(() => /On-chain status\s*live/i.test(document.querySelector("[role=dialog]")?.innerText || ""), null, { timeout: 120000 });
const text = await dlg.innerText();
check(/Transaction committed/.test(text), "transaction committed");
check(/Tx hash\s*\S{44}/.test(text), "real transaction hash shown");
check(/On-chain status\s*live/i.test(text), "package reported live");
await browser.close();
