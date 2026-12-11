// Import → deploy → call → showcase, against a local gnodev node and a
// tx-indexer that follows it (the app built with NEXT_PUBLIC_LOCAL_INDEXER_URL).
import { createRequire } from "node:module";
import { BASE_URL, check, getFile, localContext } from "./common.mjs";
import { ADDR, installTestWallet } from "./wallet.mjs";

const { zipSync, strToU8 } = createRequire(import.meta.url)("fflate");
const INDEXER = process.env.LOCAL_INDEXER || "http://127.0.0.1:8546/graphql/query";

const pkg = `tally${Date.now() % 100000}`;
const SRC = `package ${pkg}

import "strconv"

var total int

// Add adds n to the total and returns the new total.
func Add(cur realm, n int) int {
	if !cur.IsCurrent() {
		panic("spoofed realm")
	}
	if n <= 0 {
		panic("n must be positive")
	}
	total += n
	return total
}

// Total returns the running total.
func Total() int {
	return total
}

func Render(_ string) string {
	return "# Tally\\n\\nTotal: " + strconv.Itoa(total) + "\\n"
}
`;
const TEST = `package ${pkg}

import "testing"

func TestAdd(cur realm, t *testing.T) {
	if got := Add(cross(cur), 2); got != 2 {
		t.Fatalf("got %d, want 2", got)
	}
}
`;
const zip = zipSync({
  [`${pkg}/gnomod.toml`]: strToU8(`module = "gno.land/r/alice/${pkg}"\ngno = "0.9"\n`),
  [`${pkg}/${pkg}.gno`]: strToU8(SRC),
  [`${pkg}/${pkg}_test.gno`]: strToU8(TEST),
  [`${pkg}/notes.txt`]: strToU8("not part of the package"),
});

const { browser, ctx } = await localContext();
const calls = await installTestWallet(ctx);
const page = await ctx.newPage();
const dialogText = () => page.getByRole("dialog").innerText();

// 1. Import
await page.goto(`${BASE_URL}/forge`, { waitUntil: "networkidle" });
await page.getByRole("button", { name: "New project" }).first().click();
await page.getByRole("tab", { name: /Import your project/ }).click();
await page.locator("[data-testid=import-zip]").setInputFiles({ name: `${pkg}.zip`, mimeType: "application/zip", buffer: Buffer.from(zip) });
await page.waitForSelector("[data-testid=import-summary]");
const summary = await page.locator("[data-testid=import-summary]").innerText();
check(summary.includes(`package ${pkg}`) && summary.includes("3 files"), "zip read: package found with its 3 files");
check(/1 file left out/.test(summary), "file outside the package listed as left out");
check((await page.locator("#ppath").inputValue()) === `gno.land/r/myname/${pkg}`, "path proposed in the developer's namespace, keeping the package name");
await page.getByRole("button", { name: "Import project" }).click();
await page.waitForURL(/\/forge\/p_/);
await page.waitForSelector(".monaco-editor", { timeout: 30000 });
check((await getFile(page, `${pkg}.gno`)) === SRC, "imported source kept byte for byte");

// 2. Deploy
await page.getByRole("button", { name: "Deploy", exact: true }).click();
let dlg = page.getByRole("dialog");
await dlg.getByRole("button", { name: "Connect Adena" }).click();
await dlg.getByRole("button", { name: /Switch Adena to/ }).click();
await page.waitForFunction(() => !/Pre-deploy checks are running/.test(document.querySelector("[role=dialog]").innerText), null, { timeout: 90000 });
const pkgPath = `gno.land/r/${ADDR}/${pkg}`;
check((await dlg.locator("#pkgpath").inputValue()) === pkgPath, "deploy path in the signer's namespace");
await dlg.locator("input[type=checkbox]").check();
await dlg.getByRole("button", { name: /sign in Adena/ }).click();
await page.waitForFunction(() => /On-chain status\s*live/i.test(document.querySelector("[role=dialog]")?.innerText || ""), null, { timeout: 120000 });
check(calls.includes("DoContract /vm.m_addpkg memo=Deployed with GnoLabs"), "deploy transaction carries the GnoLabs memo");

// 3. Call from GnoLens
await dlg.getByRole("link", { name: "Call a function" }).click();
await page.waitForURL(/tab=functions/);
await page.getByRole("button", { name: "Call Add" }).click({ timeout: 30000 });
check((await page.getByRole("dialog").count()) === 1, "only the call dialog is visible (the deploy dialog left with its page)");
dlg = page.getByRole("dialog");
await dlg.locator("#arg-n").fill("5");
const sign = dlg.getByRole("button", { name: /sign in Adena/ });
check(await sign.isDisabled(), "call needs explicit authorization");
await dlg.locator("input[type=checkbox]").check();
await sign.click();
await page.waitForSelector("[data-testid=call-result]", { timeout: 60000 });
let text = await dialogText();
check(/Add succeeded/.test(text) && /Tx hash\s*\S{44}/.test(text), "call committed with a real hash");
check(/Returned\s*\(5 int\)/.test(text), "returned value decoded from the chain: (5 int)");
check(calls.includes("DoContract /vm.m_call memo=Called with GnoLabs"), "call transaction carries the GnoLabs memo");
const okHash = /Tx hash\s*(\S{44})/.exec(text)[1];

await dlg.getByRole("button", { name: "Call again" }).click();
await dlg.locator("#arg-n").fill("0");
await dlg.locator("input[type=checkbox]").check();
await dlg.getByRole("button", { name: /sign in Adena/ }).click();
await page.waitForFunction(() => /not completed/.test(document.body.innerText), null, { timeout: 60000 });
text = await dialogText();
check(/n must be positive/.test(text) && !/Add succeeded/.test(text), "a call the realm refuses is reported with the chain's message");
await page.keyboard.press("Escape");

// 4. Showcase, once the indexer has the successful call
const seen = async () => {
  const q = { query: `{ getTransactions(where: { hash: { eq: "${okHash}" } }) { hash } }` };
  const r = await fetch(INDEXER, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(q) }).then((x) => x.json());
  return (r.data?.getTransactions ?? []).length > 0;
};
for (let i = 0; i < 30 && !(await seen()); i++) await new Promise((r) => setTimeout(r, 1000));
await page.goto(`${BASE_URL}/showcase`, { waitUntil: "networkidle" });
await page.waitForSelector("[data-testid=showcase-table]", { timeout: 30000 });
await page.getByRole("button", { name: "Refresh" }).click();
await page.waitForFunction((p) => document.body.innerText.includes(p), pkgPath, { timeout: 30000 });
const row = page.locator("tr", { hasText: pkgPath });
const cells = await row.locator("td").allInnerTexts();
check(cells.length > 0, "showcase lists the imported package");
check(cells[1] === "live", "showcase reads the package status from the chain");
check(cells[4] === "1" && cells[5] === "1", "showcase counts the one successful call and its caller");
await browser.close();
