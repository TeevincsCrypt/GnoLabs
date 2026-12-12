import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Same files as eslint-config-next's react-hooks plugin (so .cjs scripts
    // such as media/teaser/render.cjs are linted without these overrides).
    files: ["**/*.{js,jsx,mjs,ts,tsx,mts,cts}"],
    rules: {
      // GnoLabs resets dialog state and starts loads in effects keyed on
      // their inputs (open, path, network). Kept visible as warnings rather
      // than rewritten around the React Compiler's preferred patterns.
      "react-hooks/set-state-in-effect": "warn",
      // Flags Date.now() inside async event handlers declared in components.
      "react-hooks/purity": "warn",
    },
  },
  {
    // CommonJS Node scripts (media/teaser/render.cjs) load modules with require().
    files: ["**/*.cjs"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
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
