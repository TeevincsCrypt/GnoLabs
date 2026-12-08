// OpenAI-compatible test endpoint for e2e/ai-fix.mjs. Returns the escrow
// template's Release check as a "fix", plus one invalid path that GnoStudio
// must reject. Never point a real deployment at this.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";

const fixed = readFileSync(new URL("../templates/escrow/escrow.gno", import.meta.url), "utf8");
const port = Number(process.env.PORT || 3300);

createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    res.setHeader("content-type", "application/json");
    if (req.url.endsWith("/models")) return res.end(JSON.stringify({ data: [{ id: "stub-model" }] }));
    const j = JSON.parse(body || "{}");
    const user = (j.messages || []).filter((m) => m.role === "user").map((m) => m.content).join("\n");
    const pkg = /^package (\w+)$/m.exec(user)?.[1] ?? "escrow";
    const content = JSON.stringify({
      summary: "Restored the buyer check in Release so only the buyer can release the coins.",
      files: [
        { path: "escrow.gno", content: fixed.replace(/^package escrow$/m, `package ${pkg}`) },
        { path: "../evil.gno", content: "package x" },
      ],
      notes: ["Test stub response."],
    });
    res.end(JSON.stringify({ model: j.model, choices: [{ message: { role: "assistant", content } }] }));
  });
}).listen(port, "127.0.0.1", () => console.log(`ai stub on http://127.0.0.1:${port}`));
