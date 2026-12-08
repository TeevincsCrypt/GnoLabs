"use client";
import Editor, { DiffEditor, loader, type Monaco } from "@monaco-editor/react";

// Monaco is served from /public/monaco (copied from node_modules by
// scripts/copy-monaco.mjs), never from a CDN.
loader.config({ paths: { vs: "/monaco/vs" } });

export const DEFAULT_EDITOR_THEME = "gnostudio-light";

let themesDefined = false;

/** GnoStudio's editor themes: white, and brown-black ("ink"). Pass as beforeMount. */
export function defineThemes(monaco: Monaco) {
  if (themesDefined) return;
  themesDefined = true;
  monaco.editor.defineTheme("gnostudio-light", {
    base: "vs",
    inherit: true,
    rules: [
      { token: "comment", foreground: "9d9197", fontStyle: "italic" },
      { token: "keyword", foreground: "6a1f52" },
      { token: "string", foreground: "1f6f4a" },
      { token: "number", foreground: "a35f00" },
      { token: "type", foreground: "2556b8" },
    ],
    colors: {
      "editor.background": "#ffffff",
      "editor.foreground": "#150b14",
      "editorLineNumber.foreground": "#cfc6cb",
      "editorLineNumber.activeForeground": "#6e6168",
      "editor.lineHighlightBackground": "#faf7f9",
      "editor.lineHighlightBorder": "#00000000",
      "editor.selectionBackground": "#150b1422",
      "editor.inactiveSelectionBackground": "#150b1412",
      "editorCursor.foreground": "#150b14",
      "editorIndentGuide.background1": "#f0ebee",
      "editorWidget.background": "#ffffff",
      "editorWidget.border": "#ece7ea",
      "editorGutter.background": "#ffffff",
      "scrollbarSlider.background": "#d8d0d466",
    },
  });
  monaco.editor.defineTheme("gnostudio-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "comment", foreground: "8a7a84", fontStyle: "italic" },
      { token: "keyword", foreground: "e6a8d0" },
      { token: "string", foreground: "a8d8b0" },
      { token: "number", foreground: "f0c27a" },
      { token: "type", foreground: "a9c4ff" },
    ],
    colors: {
      "editor.background": "#150b14",
      "editor.foreground": "#f3eef1",
      "editorLineNumber.foreground": "#4a3a44",
      "editorLineNumber.activeForeground": "#b8aab2",
      "editor.lineHighlightBackground": "#1f121c",
      "editor.selectionBackground": "#ffffff26",
      "editorCursor.foreground": "#ffffff",
      "editorIndentGuide.background1": "#2a1a25",
      "editorWidget.background": "#1f121c",
      "editorWidget.border": "#3a2833",
      "editorGutter.background": "#150b14",
      "scrollbarSlider.background": "#ffffff22",
    },
  });
}

export { Editor, DiffEditor, loader };
export type { Monaco, OnMount } from "@monaco-editor/react";
