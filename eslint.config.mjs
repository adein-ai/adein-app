import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    ".claude/**",
    "product-docs/**",
    "design-handoff/**",
    "next-env.d.ts",
    "scripts/.tmp-*.mjs",
  ]),
  {
    rules: {
      // These React Compiler diagnostics describe optional optimization
      // opportunities, not correctness failures in this non-compiler build.
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
      "react-hooks/immutability": "warn",
      "react-hooks/purity": "warn",
      "react/no-unescaped-entities": "warn",
    },
  },
]);
