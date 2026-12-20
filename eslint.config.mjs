import js from "@eslint/js";
import nextPlugin from "@next/eslint-plugin-next";
import vitest from "@vitest/eslint-plugin";
import prettier from "eslint-config-prettier";
import betterTailwindcss from "eslint-plugin-better-tailwindcss";
import boundaries from "eslint-plugin-boundaries";
import importX from "eslint-plugin-import-x";
import jsxA11y from "eslint-plugin-jsx-a11y";
import perfectionist from "eslint-plugin-perfectionist";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import testingLibrary from "eslint-plugin-testing-library";
import globals from "globals";
import path from "node:path";
import { fileURLToPath } from "node:url";
import tseslint from "typescript-eslint";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const tailwindEntryPoint = path.resolve(__dirname, "apps/web/src/styles/globals.css");

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/build/**",
      "**/.next/**",
      "**/generated/**",
      "pnpm-lock.yaml",
      "api/**",
      ".claude/**",
    ],
  },

  js.configs.recommended,

  ...tseslint.configs.recommended,

  perfectionist.configs["recommended-natural"],

  {
    files: ["apps/web/**/*.{ts,tsx}"],
    languageOptions: {
      globals: { ...globals.browser },
      parserOptions: {
        ecmaFeatures: { jsx: true },
      },
    },
    plugins: {
      "@next/next": nextPlugin,
      "better-tailwindcss": betterTailwindcss,
      "import-x": importX,
      "jsx-a11y": jsxA11y,
      react,
      "react-hooks": reactHooks,
    },
    rules: {
      ...react.configs.recommended.rules,
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.configs.recommended.rules,
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs["core-web-vitals"].rules,
      "@next/next/no-html-link-for-pages": "off",
      "better-tailwindcss/enforce-consistent-class-order": "off",
      "better-tailwindcss/enforce-consistent-line-wrapping": "off",
      "better-tailwindcss/no-conflicting-classes": "warn",
      "better-tailwindcss/no-deprecated-classes": "warn",
      "better-tailwindcss/no-duplicate-classes": "warn",
      "better-tailwindcss/no-unknown-classes": [
        "warn",
        {
          ignore: ["dark", "group", "peer", "fill-mode-both", "delay-\\d+"],
        },
      ],
      "better-tailwindcss/no-unnecessary-whitespace": "warn",
      "import-x/no-cycle": "warn",
      "import-x/no-duplicates": "warn",
      "import-x/no-self-import": "error",
      "jsx-a11y/no-autofocus": ["error", { ignoreNonDOM: true }],
      "jsx-a11y/no-noninteractive-tabindex": [
        "error",
        { allowExpressionValues: true, roles: ["tabpanel", "region"], tags: [] },
      ],
      "no-restricted-syntax": [
        "error",
        {
          message:
            "An SVG title element renders a native browser tooltip. Name the svg with aria-label, and use TooltipHint for a visible hint.",
          selector:
            "JSXElement[openingElement.name.name=/^(svg|g)$/] JSXOpeningElement[name.name='title']",
        },
        {
          message:
            'A MiniMap with a non-empty ariaLabel renders an SVG title, which shows a native browser tooltip. Pass ariaLabel="" and hide the minimap from assistive tech.',
          selector:
            "JSXOpeningElement[name.name='MiniMap']:not(:has(JSXAttribute[name.name='ariaLabel'][value.value='']))",
        },
      ],
      "react-hooks/set-state-in-effect": "warn",
      "react/forbid-component-props": [
        "error",
        {
          forbid: [
            {
              disallowedFor: ["Badge", "Button", "GenreIcon", "Link", "UiIcon"],
              message:
                "A title prop renders a native browser tooltip. Use TooltipHint, or TruncatedText for clipped text.",
              propName: "title",
            },
          ],
        },
      ],
      "react/forbid-dom-props": [
        "error",
        {
          forbid: [
            {
              message:
                "A title attribute renders a native browser tooltip. Use TooltipHint, or TruncatedText for clipped text.",
              propName: "title",
            },
          ],
        },
      ],
      "react/prop-types": "off",
      "react/react-in-jsx-scope": "off",
    },
    settings: {
      "better-tailwindcss": {
        entryPoint: tailwindEntryPoint,
      },
      "import-x/resolver-next": [
        (
          await import("eslint-import-resolver-typescript").then(
            (m) => m.createTypeScriptImportResolver,
          )
        )({
          alwaysTryTypes: true,
          project: ["apps/web/tsconfig.json"],
        }),
      ],
      react: { version: "19" },
    },
  },

  {
    files: ["apps/api/**/*.ts"],
    languageOptions: {
      globals: { ...globals.node },
    },
  },

  {
    files: ["apps/api/src/modules/**/*.ts"],
    ignores: ["apps/api/src/modules/**/*.{test,spec}.ts"],
    plugins: {
      boundaries,
    },
    rules: {
      "boundaries/dependencies": [
        "error",
        {
          default: "allow",
          rules: [
            {
              disallow: { to: [{ internalPath: "!index.ts", type: ["module"] }] },
              from: { type: ["module"] },
              message:
                "Cross-module imports must go through the module public API barrel (index.ts), not its internal folders (api/application/domain/infrastructure).",
            },
            {
              allow: {
                to: [
                  {
                    captured: { moduleName: "books" },
                    internalPath: "domain/best-offer.ts",
                    type: ["module"],
                  },
                ],
              },
              from: { captured: { moduleName: "publishers" }, type: ["module"] },
            },
            {
              allow: {
                to: [
                  {
                    captured: { moduleName: "reading-goals" },
                    internalPath: "eligibility.ts",
                    type: ["module"],
                  },
                ],
              },
              from: { captured: { moduleName: "lists" }, type: ["module"] },
            },
          ],
        },
      ],
    },
    settings: {
      "boundaries/elements": [
        {
          capture: ["moduleName"],
          mode: "folder",
          pattern: "apps/api/src/modules/*",
          type: "module",
        },
      ],
      "import/resolver": {
        typescript: {
          alwaysTryTypes: true,
          project: ["apps/api/tsconfig.json"],
        },
      },
    },
  },

  {
    files: ["apps/web/src/features/**/*.{ts,tsx}"],
    ignores: ["apps/web/src/features/**/*.{test,stories,fixtures}.{ts,tsx}"],
    plugins: {
      boundaries,
    },
    rules: {
      "boundaries/dependencies": [
        "warn",
        {
          default: "allow",
          rules: [
            {
              disallow: {
                to: [
                  {
                    internalPath: "!{index.ts,api/*-keys.ts,api/*-effects.ts}",
                    type: ["feature"],
                  },
                ],
              },
              from: { type: ["feature"] },
              message:
                "Cross-feature imports go through the feature's index.ts, its api/*-keys.ts query-key factory or its api/*-effects.ts cache-effects module, not its internal folders.",
            },
          ],
        },
      ],
    },
    settings: {
      "boundaries/elements": [
        {
          capture: ["featureName"],
          mode: "folder",
          pattern: "apps/web/src/features/*",
          type: "feature",
        },
      ],
      "import/resolver": {
        typescript: {
          alwaysTryTypes: true,
          project: ["apps/web/tsconfig.json"],
        },
      },
    },
  },

  {
    files: ["apps/api/src/modules/**/*.controller.ts"],
    rules: {
      "perfectionist/sort-classes": "off",
    },
  },

  {
    files: ["apps/web/src/components/ui/**/*.{ts,tsx}"],
    rules: {
      "better-tailwindcss/no-conflicting-classes": "off",
      "better-tailwindcss/no-unknown-classes": "off",
      "jsx-a11y/anchor-has-content": "off",
      "jsx-a11y/click-events-have-key-events": "off",
      "jsx-a11y/no-noninteractive-element-interactions": "off",
      "perfectionist/sort-objects": "off",
    },
  },

  {
    files: ["apps/web/src/components/ui/sidebar.tsx"],
    rules: {
      "react/forbid-dom-props": "off",
    },
  },

  {
    files: ["**/*.{test,spec}.{ts,tsx}"],
    plugins: {
      vitest,
    },
    rules: {
      ...vitest.configs.recommended.rules,
    },
  },

  {
    files: ["apps/web/**/*.{test,spec}.{ts,tsx}"],
    plugins: {
      "testing-library": testingLibrary,
    },
    rules: {
      ...testingLibrary.configs["flat/react"].rules,
    },
  },

  {
    files: ["**/*.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },

  prettier,
);
