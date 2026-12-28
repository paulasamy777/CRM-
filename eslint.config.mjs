import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const WRONG_SPELLING = "/instalment/i";
const HIDDEN_BRAND = "/ticket\\s*tribe/i";
const HEX_COLOR = "/#[0-9a-fA-F]{3,8}\\b/";

const goldenRules = {
  files: ["src/**/*.{ts,tsx}"],
  rules: {
    "no-console": "error",
    "@typescript-eslint/no-explicit-any": "error",
    "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    "react/no-danger": "error",
    "no-restricted-syntax": [
      "error",
      ...["Literal", "JSXText"].flatMap((node) => [
        { selector: `${node}[value=${WRONG_SPELLING}]`, message: 'Spell it "installment" (UX-04).' },
        { selector: `${node}[value=${HIDDEN_BRAND}]`, message: "Never show Ticket Tribe in the UI." },
      ]),
      { selector: `JSXAttribute[name.name="className"] Literal[value=${HEX_COLOR}]`, message: "Use a color token, not a hex value." },
      { selector: `Identifier[name=${WRONG_SPELLING}]`, message: 'Spell it "installment" in identifiers too.' },
    ],
  },
};

/** Imports only point downwards: app → features → components → lib (design 3.3). */
const layer = (files, group, message) => ({
  files,
  rules: { "no-restricted-imports": ["error", { patterns: [{ group, message }] }] },
});

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  goldenRules,
  layer(
    ["src/features/**/*.{ts,tsx}"],
    ["@/features/*", "@/app/*"],
    "A feature never imports another feature. Use a relative path inside the feature, or move shared code to components or lib.",
  ),
  layer(["src/components/**/*.{ts,tsx}"], ["@/features/*", "@/app/*"], "Shared components know nothing about features."),
  layer(["src/lib/**/*.{ts,tsx}"], ["@/features/*", "@/components/*", "@/app/*"], "lib is the lowest layer."),
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "playwright-report/**", "test-results/**"]),
]);
