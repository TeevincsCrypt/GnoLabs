"use client";
import Editor, { loader } from "@monaco-editor/react";
import { languageFor } from "@/lib/forge/projects";
import { LoadingBlock } from "./spinner";

loader.config({ paths: { vs: "/monaco/vs" } });

/** Read-only syntax-highlighted code (Monaco), used for on-chain source. */
export function CodeView({ path, value, height = "100%", line }: { path: string; value: string; height?: string | number; line?: number }) {
  return (
    <Editor
      path={`file:///readonly/${path}`}
      language={languageFor(path)}
      value={value}
      theme="vs-dark"
      height={height}
      loading={<LoadingBlock label="Loading viewer…" />}
      onMount={(ed) => {
        if (line) {
          ed.revealLineInCenter(line);
          ed.setSelection({ startLineNumber: line, startColumn: 1, endLineNumber: line, endColumn: 1000 });
        }
      }}
      options={{
        readOnly: true,
        domReadOnly: true,
        minimap: { enabled: false },
        fontSize: 12.5,
        fontFamily: "var(--font-geist-mono), ui-monospace, monospace",
        scrollBeyondLastLine: false,
        automaticLayout: true,
        renderLineHighlight: "none",
        tabSize: 4,
        padding: { top: 8 },
      }}
    />
  );
}
