import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // GnoStudio resets dialog state and starts loads in effects keyed on
      // their inputs (open, path, network). Kept visible as warnings rather
      // than rewritten around the React Compiler's preferred patterns.
      "react-hooks/set-state-in-effect": "warn",
      // Flags Date.now() inside async event handlers declared in components.
      "react-hooks/purity": "warn",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Generated copy of monaco-editor (scripts/copy-monaco.mjs).
    "public/monaco/**",
  ]),
]);

export default eslintConfig;
