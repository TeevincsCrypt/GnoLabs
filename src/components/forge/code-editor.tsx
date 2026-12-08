"use client";
import * as React from "react";
import Editor, { loader, type Monaco, type OnMount } from "@monaco-editor/react";
import type { editor as MonacoEditor } from "monaco-editor";
import { languageFor } from "@/lib/forge/projects";
import type { Diagnostic } from "@/lib/types";
import { useSettings } from "@/lib/store/settings";
import { LoadingBlock } from "../ui/spinner";

// Monaco is self-hosted from /public/monaco (copied by scripts/copy-monaco.mjs).
loader.config({ paths: { vs: "/monaco/vs" } });

let themeDefined = false;
function defineTheme(monaco: Monaco) {
  if (themeDefined) return;
  themeDefined = true;
  monaco.editor.defineTheme("gnostudio-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "comment", foreground: "6b6b76", fontStyle: "italic" },
      { token: "keyword", foreground: "c792ea" },
      { token: "string", foreground: "9ece6a" },
      { token: "number", foreground: "f0b44c" },
      { token: "type", foreground: "5ee0a6" },
    ],
    colors: {
      "editor.background": "#0b0b0e",
      "editor.foreground": "#e4e4ea",
      "editorLineNumber.foreground": "#3c3c46",
      "editorLineNumber.activeForeground": "#9a9aa6",
      "editor.lineHighlightBackground": "#14141a",
      "editor.selectionBackground": "#2a4a3c",
      "editorCursor.foreground": "#3fcf8e",
      "editorIndentGuide.background1": "#1c1c22",
      "editorWidget.background": "#131317",
      "editorWidget.border": "#24242b",
      "editorGutter.background": "#0b0b0e",
      "scrollbarSlider.background": "#2c2c3466",
    },
  });
}

export const MODEL_PREFIX = "file:///gnostudio/";
export const modelUri = (projectId: string, path: string) => `${MODEL_PREFIX}${projectId}/${path}`;

export interface CodeEditorHandle {
  getSelection(): string;
  revealLine(line: number, column?: number): void;
  focus(): void;
}

export const CodeEditor = React.forwardRef<
  CodeEditorHandle,
  {
    projectId: string;
    path: string;
    value: string;
    onChange: (v: string) => void;
    onSave: () => void;
    diagnostics: Diagnostic[];
    allPaths: string[];
  }
>(function CodeEditor({ projectId, path, value, onChange, onSave, diagnostics, allPaths }, ref) {
  const settings = useSettings();
  const editorRef = React.useRef<MonacoEditor.IStandaloneCodeEditor | null>(null);
  const monacoRef = React.useRef<Monaco | null>(null);
  const saveRef = React.useRef(onSave);
  saveRef.current = onSave;

  React.useImperativeHandle(ref, () => ({
    getSelection() {
      const ed = editorRef.current;
      const sel = ed?.getSelection();
      if (!ed || !sel || sel.isEmpty()) return "";
      return ed.getModel()?.getValueInRange(sel) ?? "";
    },
    revealLine(line, column = 1) {
      const ed = editorRef.current;
      if (!ed) return;
      ed.revealLineInCenter(line);
      ed.setPosition({ lineNumber: line, column });
      ed.focus();
    },
    focus() {
      editorRef.current?.focus();
    },
  }));

  const applyMarkers = React.useCallback(() => {
    const monaco = monacoRef.current;
    if (!monaco) return;
    for (const p of allPaths) {
      const model = monaco.editor.getModel(monaco.Uri.parse(modelUri(projectId, p)));
      if (!model) continue;
      const ds = diagnostics.filter((d) => d.file === p);
      monaco.editor.setModelMarkers(
        model,
        "gnostudio",
        ds.map((d) => {
          const line = Math.min(Math.max(1, d.line || 1), model.getLineCount());
          const col = d.column ?? 1;
          return {
            startLineNumber: line,
            startColumn: col,
            endLineNumber: line,
            endColumn: d.column ? Math.max(col + 1, model.getLineMaxColumn(line)) : model.getLineMaxColumn(line),
            message: `${d.message}${d.code ? ` (${d.code})` : ""}\n— ${d.source}`,
            severity: d.severity === "error" ? monaco.MarkerSeverity.Error : d.severity === "warning" ? monaco.MarkerSeverity.Warning : monaco.MarkerSeverity.Info,
          };
        }),
      );
    }
  }, [diagnostics, allPaths, projectId]);

  React.useEffect(applyMarkers, [applyMarkers, path]);

  const onMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => saveRef.current());
    applyMarkers();
  };

  return (
    <Editor
      key={projectId}
      path={modelUri(projectId, path)}
      language={languageFor(path)}
      value={value}
      theme={settings.editorTheme}
      beforeMount={defineTheme}
      onMount={onMount}
      onChange={(v) => onChange(v ?? "")}
      loading={<LoadingBlock label="Loading editor…" />}
      options={{
        fontSize: settings.editorFontSize,
        fontFamily: "var(--font-geist-mono), ui-monospace, monospace",
        fontLigatures: false,
        minimap: { enabled: false },
        wordWrap: settings.wordWrap ? "on" : "off",
        tabSize: 4,
        insertSpaces: false,
        detectIndentation: false,
        renderWhitespace: "selection",
        scrollBeyondLastLine: false,
        smoothScrolling: true,
        automaticLayout: true,
        padding: { top: 10 },
        bracketPairColorization: { enabled: true },
        "semanticHighlighting.enabled": false,
        fixedOverflowWidgets: true,
      }}
    />
  );
});
