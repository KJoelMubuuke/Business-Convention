import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // The business rules must not depend on the framework or the database.
    files: ["lib/domain/**"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: ["next", "next/*", "react", "@supabase/*", "**/services/*", "**/repositories/*", "**/supabase/*"],
      }],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
