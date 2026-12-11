import { describe, expect, it } from "vitest";
import { parseWorkerUrl } from "@/lib/exec/adapter";

describe("GNOLABS_WORKER_URL", () => {
  it("adds https:// when the scheme is missing", () => {
    expect(parseWorkerUrl("gnolabs-production.up.railway.app").url?.origin).toBe("https://gnolabs-production.up.railway.app");
  });
  it("keeps a full address and ignores spaces, quotes and a trailing slash", () => {
    expect(parseWorkerUrl("  https://worker.example.com/  ").url?.origin).toBe("https://worker.example.com");
    expect(parseWorkerUrl('"http://127.0.0.1:3001"').url?.origin).toBe("http://127.0.0.1:3001");
  });
  it("treats an empty value as not configured", () => {
    expect(parseWorkerUrl(undefined)).toEqual({});
    expect(parseWorkerUrl("   ")).toEqual({});
  });
  it("explains an address it cannot use", () => {
    expect(parseWorkerUrl("https://exa mple.com").error).toMatch(/not a valid address/);
    expect(parseWorkerUrl("ftp://worker.example.com").error).toMatch(/http\(s\)/);
  });
});
