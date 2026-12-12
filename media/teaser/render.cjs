// Renders teaser.html to PNG frames with Playwright. Usage:
//   node render.cjs <outdir> [fps] [t1,t2,...]   (times: only those frames, for review)
const path = require("path");
const fs = require("fs");
const { chromium } = require("playwright");
(async () => {
  const out = process.argv[2];
  const fps = Number(process.argv[3] || 30);
  const only = process.argv[4] ? process.argv[4].split(",").map(Number) : null;
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto("file://" + path.join(__dirname, "teaser.html"));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  const dur = await page.evaluate(() => window.DURATION);
  const times = only ?? Array.from({ length: Math.round(dur * fps) }, (_, i) => i / fps);
  for (let i = 0; i < times.length; i++) {
    await page.evaluate((t) => window.render(t), times[i]);
    const name = only ? `t${times[i].toFixed(2)}.png` : `f${String(i).padStart(5, "0")}.png`;
    await page.screenshot({ path: path.join(out, name) });
    if (!only && i % 150 === 0) console.log(`${i}/${times.length}`);
  }
  await browser.close();
})();
