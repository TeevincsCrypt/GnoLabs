"use client";
import Editor, { DiffEditor, loader } from "@monaco-editor/react";

// Monaco is served from /public/monaco (copied from node_modules by
// scripts/copy-monaco.mjs), never from a CDN.
loader.config({ paths: { vs: "/monaco/vs" } });

export { Editor, DiffEditor, loader };
export type { Monaco, OnMount } from "@monaco-editor/react";
