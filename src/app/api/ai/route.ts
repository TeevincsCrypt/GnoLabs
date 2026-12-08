import { AiError } from "@/lib/ai/groq";
import { AI_TASKS, runAi, type AiRequest } from "@/lib/ai/run";
import { checkFiles } from "@/lib/exec/local";
import { fail, json, rateLimit, readJson } from "@/lib/server/http";

/**
 * Groq-backed assistant. Returns proposals only: file changes are applied in
 * the browser after the developer reviews the diff.
 */
export async function POST(req: Request) {
  const limited = rateLimit(req, "ai", Number(process.env.GNOSTUDIO_AI_RATE_PER_MIN || 20));
  if (limited) return limited;
  const body = await readJson<Partial<AiRequest>>(req);
  if (body instanceof Response) return body;
  if (!AI_TASKS.includes(body.task as AiRequest["task"])) return fail("Unknown AI task.");
  let files;
  if (body.files !== undefined && !(Array.isArray(body.files) && body.files.length === 0)) {
    const checked = checkFiles(body.files);
    if (checked.error) return fail(checked.error);
    files = checked.files;
  }
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : undefined);
  try {
    const result = await runAi({
      task: body.task as AiRequest["task"],
      files,
      pkgPath: str(body.pkgPath, 256),
      activeFile: str(body.activeFile, 256),
      selection: str(body.selection, 20_000),
      prompt: str(body.prompt, 8_000),
      context: str(body.context, 60_000),
    });
    return json({ result });
  } catch (e) {
    if (e instanceof AiError) return fail(e.message, e.status);
    return fail((e as Error).message, 502);
  }
}
