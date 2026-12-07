import "server-only";

/**
 * Groq chat completions (OpenAI-compatible API), called only from the server
 * so GROQ_API_KEY never reaches the browser.
 */
const BASE = process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1";

export function aiConfigured(): boolean {
  return Boolean(process.env.GROQ_API_KEY);
}

export function aiModel(): string {
  return process.env.GROQ_MODEL || "llama-3.3-70b-versatile";
}

export class AiError extends Error {
  constructor(message: string, public readonly status = 502) {
    super(message);
  }
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export async function chat(messages: ChatMessage[], opts: { json?: boolean; temperature?: number; maxTokens?: number } = {}): Promise<{ content: string; model: string; usage?: unknown }> {
  if (!aiConfigured()) throw new AiError("AI is not configured: set GROQ_API_KEY on the server.", 503);
  let res: Response;
  try {
    res = await fetch(`${BASE}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      body: JSON.stringify({
        model: aiModel(),
        messages,
        temperature: opts.temperature ?? 0.2,
        max_tokens: opts.maxTokens ?? 4096,
        ...(opts.json ? { response_format: { type: "json_object" } } : {}),
      }),
      signal: AbortSignal.timeout(90_000),
      cache: "no-store",
    });
  } catch (e) {
    throw new AiError(`Could not reach Groq: ${(e as Error).message}`);
  }
  const body = (await res.json().catch(() => null)) as
    | { choices?: { message?: { content?: string } }[]; model?: string; usage?: unknown; error?: { message?: string } }
    | null;
  if (!res.ok) {
    throw new AiError(`Groq returned HTTP ${res.status}: ${body?.error?.message ?? "unknown error"}`, res.status === 429 ? 429 : 502);
  }
  const content = body?.choices?.[0]?.message?.content;
  if (!content) throw new AiError("Groq returned an empty response.");
  return { content, model: body?.model ?? aiModel(), usage: body?.usage };
}

export async function listModels(): Promise<string[]> {
  if (!aiConfigured()) return [];
  const res = await fetch(`${BASE}/models`, {
    headers: { authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  if (!res.ok) throw new AiError(`Groq returned HTTP ${res.status} listing models`);
  const body = (await res.json()) as { data?: { id: string }[] };
  return (body.data ?? []).map((m) => m.id).sort();
}
