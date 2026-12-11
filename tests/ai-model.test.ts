import { describe, expect, it } from "vitest";
import { pickModel, stripThinking } from "@/lib/ai/groq";

// The model list a GnoLabs Groq key returned on 2026-12-11.
const LIVE = ["allam-2-7b", "canopylabs/orpheus-arabic-saudi", "canopylabs/orpheus-v1-english", "meta-llama/llama-prompt-guard-2-22m", "meta-llama/llama-prompt-guard-2-86m", "openai/gpt-oss-120b", "openai/gpt-oss-20b", "openai/gpt-oss-safeguard-20b", "qwen/qwen3.8-27b", "whisper-large-v3", "whisper-large-v3-turbo"];

describe("AI model choice", () => {
  it("picks the first preferred model the key can use", () => {
    expect(pickModel(LIVE, undefined)).toBe("openai/gpt-oss-120b");
    expect(pickModel(["llama-3.3-70b-versatile", "openai/gpt-oss-20b"], undefined)).toBe("llama-3.3-70b-versatile");
  });
  it("falls back to a chat model, never speech or safety classifiers", () => {
    expect(pickModel(["whisper-large-v3", "meta-llama/llama-prompt-guard-2-22m", "qwen/qwen3.8-27b"], undefined)).toBe("qwen/qwen3.8-27b");
  });
  it("respects GROQ_MODEL", () => {
    expect(pickModel(LIVE, "qwen/qwen3.8-27b")).toBe("qwen/qwen3.8-27b");
  });
  it("removes thinking blocks from answers", () => {
    expect(stripThinking('<think>plan\nsteps</think>\n{"a":1}')).toBe('{"a":1}');
    expect(stripThinking("plain answer")).toBe("plain answer");
  });
});
