import "server-only";

/**
 * Groq chat completions (OpenAI-compatible API), called only from the server
 * so GROQ_API_KEY never reaches the browser.
 */
const BASE = process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1";

export function aiConfigured(): boolean {
  return Boolean(process.env.GROQ_API_KEY);
}

/**
 * Chat models to use when GROQ_MODEL is not set, best first. Groq retires
 * models over time, so the first one the key can actually use is chosen from
 * its live /models list.
 */
export const PREFERRED_MODELS = ["openai/gpt-oss-120b", "llama-3.3-70b-versatile", "openai/gpt-oss-20b"];
/** Ids in /models that are not chat models (speech, TTS, safety classifiers). */
const NOT_CHAT = /whisper|orpheus|guard|safeguard|tts|playai/i;

/** Picks the model: GROQ_MODEL if set, else the first preferred chat model in `available`. */
export function pickModel(available: string[], configured = process.env.GROQ_MODEL): string {
  if (configured) return configured;
  return PREFERRED_MODELS.find((m) => available.includes(m)) ?? available.find((m) => !NOT_CHAT.test(m)) ?? PREFERRED_MODELS[0];
}

let resolved: { model: string; at: number } | null = null;
const RESOLVE_TTL_MS = 10 * 60_000;

/** The model chat requests use. Looks up the key's models at most every 10 minutes. */
export async function resolveModel(): Promise<string> {
  if (process.env.GROQ_MODEL) return process.env.GROQ_MODEL;
  if (resolved && Date.now() - resolved.at < RESOLVE_TTL_MS) return resolved.model;
  try {
    resolved = { model: pickModel(await listModels()), at: Date.now() };
    return resolved.model;
  } catch {
    return resolved?.model ?? PREFERRED_MODELS[0];
  }
}

/** Last known model, without a network call (for status reports). */
export function aiModel(): string {
  return process.env.GROQ_MODEL || resolved?.model || PREFERRED_MODELS[0];
}

/** Drops <think>…</think> blocks that some reasoning models put in the answer. */
export function stripThinking(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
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
  const model = await resolveModel();
  let res: Response;
  try {
    res = await fetch(`${BASE}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      body: JSON.stringify({
        model,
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
    | { choices?: { message?: { content?: string }; finish_reason?: string }[]; model?: string; usage?: unknown; error?: { message?: string } }
    | null;
  if (!res.ok) {
    // A retired or unknown model: look the list up again on the next request.
    if (res.status === 404 || res.status === 400) resolved = null;
    throw new AiError(`Groq returned HTTP ${res.status} for model ${model}: ${body?.error?.message ?? "unknown error"}`, res.status === 429 ? 429 : 502);
  }
  const choice = body?.choices?.[0];
  const content = stripThinking(choice?.message?.content ?? "");
  if (!content) {
    throw new AiError(choice?.finish_reason === "length" ? "The model used its whole token budget before answering. Try again or pick a smaller request." : "Groq returned an empty response.");
  }
  return { content, model: body?.model ?? model, usage: body?.usage };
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
