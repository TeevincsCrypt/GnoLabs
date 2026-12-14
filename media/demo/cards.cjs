// Renders the still layers of the GnoLabs demo video with Playwright:
// one chapter frame per chapter (header, card behind the footage, caption
// band) and the outro card with the real mainnet deployment.
// Usage: NODE_PATH=$(npm root -g) node cards.cjs <outdir> <chapters.json>
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const out = process.argv[2];
const chapters = JSON.parse(fs.readFileSync(process.argv[3], "utf8"));
const here = __dirname;
const asset = (p) => "data:" + (p.endsWith(".png") ? "image/png" : "font/woff2") + ";base64," + fs.readFileSync(path.join(here, p)).toString("base64");
const logo = asset("../teaser/logo.png");
const geist = asset("../teaser/Geist-Variable.woff2");
const mono = asset("../teaser/GeistMono-Variable.woff2");

const base = `
<style>
@font-face { font-family: Geist; src: url(${geist}); font-weight: 100 900; }
@font-face { font-family: GeistMono; src: url(${mono}); font-weight: 100 900; }
* { margin: 0; box-sizing: border-box; }
body { width: 1920px; height: 1080px; overflow: hidden; font-family: Geist; color: #150b14;
  background: radial-gradient(1200px 700px at 15% 0%, #fbf3ea 0%, transparent 60%), radial-gradient(1000px 700px at 100% 100%, #f1ebf3 0%, transparent 60%), #f7f4f2; }
.header { position: absolute; left: 80px; right: 80px; top: 22px; height: 56px; display: flex; align-items: center; gap: 16px; }
.header img { width: 40px; height: 40px; }
.brand { font-size: 26px; font-weight: 700; letter-spacing: -0.02em; }
.sep { width: 1px; height: 26px; background: #d9d1d6; margin: 0 6px; }
.chapter { font-size: 24px; font-weight: 500; color: #4a3d45; }
.chapter b { font-family: GeistMono; font-weight: 600; color: #8a5a3c; margin-right: 10px; }
.pill { margin-left: auto; font-size: 18px; font-weight: 500; padding: 8px 16px; border-radius: 999px; background: #150b14; color: #fff; display: flex; align-items: center; gap: 10px; }
.pill i { width: 9px; height: 9px; border-radius: 50%; background: #3ccf7a; display: inline-block; }
.card { position: absolute; left: 80px; top: 100px; width: 1760px; height: 786px; border-radius: 14px; background: #fff;
  box-shadow: 0 30px 80px -20px rgba(40, 20, 35, 0.28), 0 0 0 1px rgba(40, 20, 35, 0.08); }
</style>`;

const chapterHtml = (c) => `<!doctype html><html><head>${base}</head><body>
<div class="header"><img src="${logo}"><span class="brand">GnoLabs</span><span class="sep"></span>
<span class="chapter"><b>${c.num}</b>${c.title}</span>
<span class="pill"><i></i>Live demo · Gno.land mainnet</span></div>
<div class="card"></div></body></html>`;

const outroHtml = (o) => `<!doctype html><html><head>${base}
<style>
.wrap { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; }
.wrap img { width: 96px; height: 96px; margin-bottom: 22px; }
h1 { font-size: 58px; font-weight: 700; letter-spacing: -0.03em; text-align: center; }
h1 em { font-style: normal; color: #8a5a3c; }
.rows { margin-top: 40px; width: 1180px; background: #fff; border-radius: 16px; padding: 26px 36px;
  box-shadow: 0 30px 80px -20px rgba(40, 20, 35, 0.25), 0 0 0 1px rgba(40, 20, 35, 0.08); }
.row { display: flex; gap: 24px; padding: 13px 0; border-bottom: 1px solid #ece7ea; font-size: 22px; }
.row:last-child { border-bottom: 0; }
.row span { width: 190px; color: #6e6168; flex: none; }
.row code { font-family: GeistMono; font-size: 20px; word-break: break-all; }
.note { margin-top: 26px; font-size: 20px; color: #6e6168; text-align: center; max-width: 1180px; line-height: 1.45; }
.url { margin-top: 30px; font-size: 24px; font-weight: 600; padding: 12px 26px; border-radius: 999px; background: #150b14; color: #fff; }
</style></head><body><div class="wrap">
<img src="${logo}">
<h1>Deployed to <em>Gno.land mainnet</em> with GnoLabs</h1>
<div class="rows">
${o.rows.map(([k, v]) => `<div class="row"><span>${k}</span><code>${v}</code></div>`).join("")}
</div>
<div class="note">${o.note}</div>
<div class="url">gnolabs.vercel.app</div>
</div></body></html>`;

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  for (const c of chapters.chapters) {
    await page.setContent(chapterHtml(c), { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(out, `chapter-${c.id}.png`) });
  }
  await page.setContent(outroHtml(chapters.outro), { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(out, "outro.png") });
  await browser.close();
  console.log("cards ok");
})();
