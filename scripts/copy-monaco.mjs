// Self-hosts Monaco: copies monaco-editor/min/vs to public/monaco/vs so the
// editor loads without a third-party CDN.
import { cpSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const pkgDir = new URL("../node_modules/monaco-editor", import.meta.url).pathname;
const version = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8")).version;
const dest = new URL("../public/monaco/vs", import.meta.url).pathname;
const marker = join(dest, `.version-${version}`);
if (existsSync(marker)) process.exit(0);
cpSync(join(pkgDir, "min/vs"), dest, { recursive: true });
cpSync(join(pkgDir, "package.json"), marker);
console.log(`monaco-editor ${version} copied to public/monaco/vs`);
