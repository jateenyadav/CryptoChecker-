import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";

export default [
  { ignores: ["dist", "node_modules", "test-results", "playwright-report", "brag-output", ".netlify"] },
  {
    files: ["src/**/*.{js,jsx}"],
    languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: { ...globals.browser }, parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { "react-hooks": reactHooks, "react-refresh": reactRefresh },
    rules: {
      ...js.configs.recommended.rules,
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
      "no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
    },
  },
  { files: ["src/test/**", "src/context/**", "src/components/Account.jsx"], languageOptions: { globals: { ...globals.browser, ...globals.node } }, rules: { "react-refresh/only-export-components": "off" } },
  {
    files: ["server/**/*.{js,mjs}", "netlify/**/*.mjs", "e2e/**/*.js", "*.config.js"],
    languageOptions: { ecmaVersion: "latest", sourceType: "module", globals: { ...globals.node } },
    rules: { ...js.configs.recommended.rules, "no-unused-vars": ["warn", { argsIgnorePattern: "^_" }] },
  },
];
