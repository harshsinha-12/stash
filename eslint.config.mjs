import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  prettier,
  {
    rules: {
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
      "react/jsx-no-target-blank": ["error", { enforceDynamicLinks: "always" }],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/lib/env/public.ts", "src/lib/env/server.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            'MemberExpression[object.name="process"]:matches([computed=false][property.name="env"], [computed=true][property.value="env"]):not([parent.type="MemberExpression"][parent.computed=false][parent.property.name="NODE_ENV"]):not([parent.type="MemberExpression"][parent.computed=true][parent.property.value="NODE_ENV"])',
          message: "Read app configuration through src/lib/env.",
        },
        {
          selector:
            ':matches(VariableDeclarator[init.name="process"] ObjectPattern > Property[key.name="env"], ImportDeclaration[source.value=/^(node:)?process$/] > ImportSpecifier[imported.name="env"])',
          message: "Read app configuration through src/lib/env.",
        },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
    "next-env.d.ts",
    // Legacy UI concept kept for reference only.
    "prototype/**",
    ".claude/**",
  ]),
]);
