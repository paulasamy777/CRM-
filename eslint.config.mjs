import path from "node:path";
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const SRC = path.join(import.meta.dirname, "src");
const LAYERS = ["lib", "components", "features", "app"];
const SERVER_DOORS = [path.join("lib", "auth", "session.ts"), "instrumentation.ts"];

/**
 * Imports only point downwards: app → features → components → lib, and a feature never imports
 * another feature (design 3.3). The backend in src/server uses lib only, and only API routes, the
 * page session and the start of the server may use it, so no secret or query reaches a screen. It resolves the path, so "@/" and "../" imports are both checked.
 */
const layers = {
  create(context) {
    const [fromLayer, fromFeature] = path.relative(SRC, context.filename).split(path.sep);
    const check = (node) => {
      const source = node.source?.value;
      if (typeof source !== "string") return;
      const target = source.startsWith("@/")
        ? path.join(SRC, source.slice(2))
        : source.startsWith(".")
          ? path.resolve(path.dirname(context.filename), source)
          : null;
      if (!target) return;
      const [toLayer, toFeature] = path.relative(SRC, target).split(path.sep);
      const mayUseServer = fromLayer === "server" || (fromLayer === "app" && fromFeature === "api") || SERVER_DOORS.includes(path.relative(SRC, context.filename));
      if (toLayer === "server" && !mayUseServer) {
        context.report({ node, message: "Only API routes use src/server. A screen calls lib/api." });
      } else if (fromLayer === "server" && (["app", "features", "components"].includes(toLayer) || (target.includes(path.join("api", "mock")) && fromFeature !== "demo.ts"))) {
        context.report({ node, message: "src/server uses lib only, and only demo.ts reads the mock data." });
      } else if (LAYERS.indexOf(toLayer) > LAYERS.indexOf(fromLayer) && LAYERS.includes(fromLayer)) {
        context.report({ node, message: `${fromLayer} must not import from ${toLayer}. Imports only point downwards.` });
      } else if (fromLayer === "features" && toLayer === "features" && fromFeature !== toFeature) {
        context.report({ node, message: "A feature never imports another feature. Move shared code to components or lib." });
      }
    };
    return { ImportDeclaration: check, ExportNamedDeclaration: check, ExportAllDeclaration: check, ImportExpression: check };
  },
};

const banned = [
  ["/instalment/i", 'Spell it "installment" (UX-04).'],
  ["/ticket\\s*tribe/i", "Never show Ticket Tribe in the UI."],
  ["/(^|\\[|\\s)#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})(\\]|\\s|$)/", "Use a color token, not a hex value."],
];

const goldenRules = {
  files: ["src/**/*.{ts,tsx}"],
  plugins: { tripit: { rules: { layers } } },
  rules: {
    "tripit/layers": "error",
    "no-console": "error",
    "@typescript-eslint/no-explicit-any": "error",
    "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    "react/no-danger": "error",
    "no-restricted-syntax": [
      "error",
      ...banned.flatMap(([pattern, message]) => [
        { selector: `Literal[value=${pattern}]`, message },
        { selector: `JSXText[value=${pattern}]`, message },
        { selector: `TemplateElement[value.raw=${pattern}]`, message },
      ]),
      { selector: "Identifier[name=/instalment/i]", message: 'Spell it "installment" in identifiers too.' },
    ],
  },
};

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  goldenRules,
  globalIgnores([".next/**", "out/**", "build/**", "vendor/**", "next-env.d.ts", "playwright-report/**", "test-results/**"]),
]);
