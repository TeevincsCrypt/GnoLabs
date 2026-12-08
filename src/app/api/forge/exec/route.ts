import { execute } from "@/lib/exec/adapter";
import { checkFiles } from "@/lib/exec/local";
import { checkExecToken, fail, json, rateLimit, readJson } from "@/lib/server/http";
import type { ExecAction } from "@/lib/types";

const ACTIONS: ExecAction[] = ["fmt", "lint", "test"];

/**
 * Runs one fixed gno command (fmt, lint or test) over the posted package files
 * in a private temp directory. No shell, no user-controlled arguments.
 */
export async function POST(req: Request) {
  const denied = checkExecToken(req) ?? rateLimit(req, "exec", Number(process.env.GNOSTUDIO_EXEC_RATE_PER_MIN || 30));
  if (denied) return denied;
  const body = await readJson<{ action?: string; files?: unknown }>(req);
  if (body instanceof Response) return body;
  if (!ACTIONS.includes(body.action as ExecAction)) return fail(`action must be one of ${ACTIONS.join(", ")}`);
  const checked = checkFiles(body.files);
  if (checked.error) return fail(checked.error);
  const result = await execute(body.action as ExecAction, checked.files!);
  return json({ result });
}
