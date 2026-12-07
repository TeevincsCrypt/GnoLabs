/** Limits applied to every execution request, client- and server-side. */
export const EXEC_LIMITS = {
  maxFiles: 64,
  maxFileBytes: 256 * 1024,
  maxTotalBytes: 1024 * 1024,
  maxPathLength: 200,
  timeoutMs: Number(process.env.GNOSTUDIO_EXEC_TIMEOUT_MS || 60_000),
  maxOutputBytes: 512 * 1024,
  maxConcurrent: Number(process.env.GNOSTUDIO_EXEC_CONCURRENCY || 2),
} as const;

const SEGMENT_RE = /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/;

/**
 * Validates a project-relative path. Rejects absolute paths, traversal,
 * hidden files and anything outside a conservative character set, so a path
 * can be joined to a workspace directory safely.
 */
export function validateRelativePath(path: string): string | null {
  if (!path || path.length > EXEC_LIMITS.maxPathLength) return "path is empty or too long";
  if (path.startsWith("/") || path.includes("\\")) return "path must be relative and use '/'";
  const segments = path.split("/");
  for (const s of segments) {
    if (s === "" || s === "." || s === "..") return "path contains an empty, '.' or '..' segment";
    if (!SEGMENT_RE.test(s)) return `invalid path segment "${s}"`;
  }
  return null;
}
