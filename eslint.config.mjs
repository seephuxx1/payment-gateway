import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/** Layering: app → features → shared → config. Lower layers never reach up (see ARCHITECTURE.md). */
const noUp = (message, ...patterns) => ({
  "no-restricted-imports": ["error", { patterns: patterns.map((group) => ({ group: [group], message })) }],
});

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,

  {
    files: ["src/config/**/*.{ts,tsx}"],
    rules: noUp(
      "config is the lowest layer: it must not import features, shared or app.",
      "@/features/*",
      "@/shared/*",
      "@/app/*",
    ),
  },
  {
    files: ["src/shared/**/*.{ts,tsx}"],
    rules: noUp("shared code must stay independent of features and routes.", "@/features/*", "@/app/*"),
  },
  {
    files: ["src/features/**/*.{ts,tsx}"],
    rules: noUp("features must not import from route files (src/app).", "@/app/*"),
  },
  {
    // Test code may reach into anything.
    files: ["tests/**/*.{ts,mts}"],
    rules: { "@typescript-eslint/no-explicit-any": "off" },
  },

  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "coverage/**"]),
]);

export default eslintConfig;
