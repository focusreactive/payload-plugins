import { defineConfig, type DummyRuleMap, type OxlintOverride } from "oxlint";
import core from "ultracite/oxlint/core";
import next from "ultracite/oxlint/next";

// Curated overrides on top of ultracite's React/Next ruleset.
// Disabled rules are noisy on this codebase without catching real bugs.

// ── Architectural import boundaries for payload-plugin-analytics ──────────
// Ported from the package's former eslint.config.js. Restriction fragments
// are shared so each region can restate exactly what applies to it.
const ANALYTICS = "packages/payload-plugin-analytics";
const GA4_SDK = {
  name: "@google-analytics/data",
  message:
    "Import the GA4 SDK only inside src/services/ga4DataClient or src/services/analyticsService. Call runQuery instead.",
};
const SERVER_ONLY_PATHS = [
  { name: "react", message: "services/ and endpoints/ are server-only." },
  { name: "react-dom", message: "services/ and endpoints/ are server-only." },
];
const SERVER_ONLY_NEXT = {
  group: ["next/*"],
  message: "services/ and endpoints/ are server-only — no next/* imports.",
};
const TEST_SEAM = {
  group: ["**/services/ga4DataClient", "**/services/ga4DataClient/index"],
  importNames: ["__setGa4ClientForTests", "__resetGa4Client"],
  message: "Test seam — only *.test.ts files may import it.",
};

// ── Framework-agnostic core for payload-plugin-translator ─────────────────
// src/core/** is the consolidated framework-agnostic surface (slice 7, Option C):
// no Payload, no React/Next, and no downward edges into the plugin adapter
// (src/server, src/client). The cheap in-repo backstop is
// src/core/__tests__/no-payload-boundary.test.ts; this lint makes the boundary fail at edit
// time too. Test files in this zone are exempt (the conformance test deliberately
// imports payload types to assert structural compatibility).
const TRANSLATOR = "packages/payload-plugin-translator";
const TRANSLATOR_CORE_PATHS = [
  { name: "payload", message: "translator-core must stay framework-agnostic — no payload import." },
  {
    name: "react",
    message: "translator-core must stay framework-agnostic — no react import.",
  },
  {
    name: "react-dom",
    message: "translator-core must stay framework-agnostic — no react-dom import.",
  },
  { name: "next", message: "translator-core must stay framework-agnostic — no next import." },
];
// ── The traversal engine (payload-plugin-translator/src/traversal) ────────
// The engine depends on nothing: not a library, not the plugin wrapped around it. That is two
// bans, and only one of them a glob can state at every depth. The framework ban can. The "nothing
// above your own folder" ban cannot — `*` does not cross `/`, and no glob counts how far a `..`
// climbs — so it is written one directory at a time, and what the depths miss is caught by
// src/traversal/__tests__/depends-on-nothing.test.ts, which resolves each path over the files the
// engine ships. Its tests and fixtures are exempt here and held by the two scans that read them.
const ENGINE_ESCAPE = "The traversal engine imports nothing above its own folder.";
const ENGINE_BARREL_ONLY = {
  group: ["**/traversal/**", "!**/traversal/index"],
  message: "Enter the traversal engine through traversal/index; its internals are its own.",
};
const ENGINE_ROOT_ESCAPE = { group: ["../**"], message: ENGINE_ESCAPE };
const ENGINE_NESTED_ESCAPE = { group: ["../../**"], message: ENGINE_ESCAPE };

const TRANSLATOR_CORE_PATTERNS = [
  {
    group: ["payload/*"],
    message: "translator-core must stay framework-agnostic — no payload/* import.",
  },
  {
    group: ["@payloadcms/*"],
    message: "translator-core must stay framework-agnostic — no @payloadcms/* import.",
  },
  {
    group: ["next/*"],
    message: "translator-core must stay framework-agnostic — no next/* import.",
  },
  {
    group: ["**/server/**"],
    message: "translator-core (src/core) may not depend on the plugin adapter (src/server).",
  },
  {
    group: ["**/client/**"],
    message: "translator-core (src/core) may not depend on the plugin adapter (src/client).",
  },
];

// ── payload-plugin-translator: client layers (app > widgets > features > entities > shared) ──
// The written rules are in the package CLAUDE.md, "Client layers". A glob sees a specifier only as
// text, so a sibling slice reached as `../../other-feature` is caught by
// src/client/__tests__/layersHold.test.ts, not here.
const TRANSLATOR_CLIENT = `${TRANSLATOR}/src/client`;
type ClientLayer = "app" | "widgets" | "features" | "entities" | "shared";
const CLIENT_LAYERS: readonly ClientLayer[] = ["app", "widgets", "features", "entities", "shared"];

const CLIENT_ROOTS = {
  group: ["**/core/**", "**/server/**", "**/composition/**"],
  message:
    "The admin client does not import the core, the server or the composition; only boundary files (*.server.ts(x), *.export.ts(x)) may reach server/shared and core/domain.",
};
const BOUNDARY_ROOTS = {
  group: [
    "**/core/**",
    "!**/core/domain/**",
    "**/server/**",
    "!**/server/shared/**",
    "**/composition/**",
  ],
  message: "A boundary file may reach only server/shared and core/domain outside the client.",
};
const CLIENT_TYPES = {
  group: ["**/types/**", "!**/types/wire/**"],
  allowTypeImports: true,
  message:
    "The admin client imports values only from src/types/wire; the rest of src/types is `import type`.",
};
const upward = (layer: ClientLayer, message: string) => ({
  group: [`**/${layer}/**`],
  message,
});
const CLIENT_LAYER_BANS: Record<ClientLayer, object[]> = {
  app: [],
  widgets: [
    upward("app", "A widget does not import the app layer."),
    upward("widgets", "A widget does not import another widget."),
  ],
  features: [
    upward("app", "A feature does not import the app layer."),
    upward("widgets", "A feature does not import a widget."),
    upward("features", "A feature does not import another feature."),
  ],
  entities: [
    upward("app", "An entity does not import the app layer."),
    upward("widgets", "An entity does not import a widget."),
    upward("features", "An entity does not import a feature."),
    {
      ...upward("entities", "An entity takes only types from another entity."),
      allowTypeImports: true,
    },
  ],
  shared: (["app", "widgets", "features", "entities"] as const).map((layer) =>
    upward(layer, "shared imports no layer above it.")
  ),
};
// Keeping Payload out of the entity's data path is what lets its hooks and repository run in vitest
// without mocking @payloadcms/ui.
const PAYLOAD_RUNTIME_PATH = {
  name: "payload",
  allowTypeImports: true,
  message: "An entity's model, api, queries and mutations take only types from Payload.",
};
const PAYLOAD_RUNTIME_PATTERN = {
  group: ["payload/**", "@payloadcms/**"],
  allowTypeImports: true,
  message: "An entity's model, api, queries and mutations take only types from Payload.",
};
const OFETCH = {
  name: "ofetch",
  message: "Talk to the server through client/shared/api, not ofetch directly.",
};

type ClientZone = {
  layer: ClientLayer;
  boundary?: boolean;
  payloadFree?: boolean;
  fetches?: boolean;
};
const clientImportRules = ({
  layer,
  boundary,
  payloadFree,
  fetches,
}: ClientZone): DummyRuleMap => ({
  "no-restricted-imports": [
    "error",
    {
      paths: [...(fetches ? [] : [OFETCH]), ...(payloadFree ? [PAYLOAD_RUNTIME_PATH] : [])],
      patterns: [
        boundary ? BOUNDARY_ROOTS : CLIENT_ROOTS,
        CLIENT_TYPES,
        ...CLIENT_LAYER_BANS[layer],
        ...(payloadFree ? [PAYLOAD_RUNTIME_PATTERN] : []),
      ],
    },
  ],
});
const sourcesIn = (dir: string) => [`${dir}/**/*.ts`, `${dir}/**/*.tsx`];
const boundaryFilesIn = (dir: string) =>
  ["server.ts", "server.tsx", "export.ts", "export.tsx"].map((tag) => `${dir}/**/*.${tag}`);
const ENTITY_INTERNALS = ["model", "api", "queries", "mutations"].map(
  (folder) => `${TRANSLATOR_CLIENT}/entities/*/${folder}`
);

// Broad → specific: options replace and the last matching override wins, so each zone restates
// every restriction its files carry.
const TRANSLATOR_CLIENT_ZONES: OxlintOverride[] = [
  ...CLIENT_LAYERS.map((layer) => ({
    files: sourcesIn(`${TRANSLATOR_CLIENT}/${layer}`),
    rules: clientImportRules({ layer }),
  })),
  {
    files: sourcesIn(`${TRANSLATOR_CLIENT}/shared/api`),
    rules: clientImportRules({ layer: "shared", fetches: true }),
  },
  {
    files: ENTITY_INTERNALS.flatMap(sourcesIn),
    rules: clientImportRules({ layer: "entities", payloadFree: true }),
  },
  ...CLIENT_LAYERS.map((layer) => ({
    files: boundaryFilesIn(`${TRANSLATOR_CLIENT}/${layer}`),
    rules: clientImportRules({ layer, boundary: true }),
  })),
  {
    files: ENTITY_INTERNALS.flatMap(boundaryFilesIn),
    rules: clientImportRules({ layer: "entities", boundary: true, payloadFree: true }),
  },
  // Client tests import fixtures, the stub and whatever they exercise.
  {
    files: [`${TRANSLATOR_CLIENT}/**/__tests__/**`],
    rules: { "no-restricted-imports": "off" },
  },
];

const VISUAL_EDITING = "packages/payload-plugin-visual-editing/src";
const REACT_FREE = {
  message: "The server of visual editing stays free of React.",
};
const PAGE_CORE = {
  message:
    "The protocol, the page core and the DOM adapter of visual editing run on a site without React, Next and @payloadcms packages; only src/client/react imports them.",
};

const CONTENT_AGENT = "packages/payload-plugin-content-agent";
const CONTENT_AGENT_MODULES = {
  group: ["**/modules/**"],
  message: "The core of the content agent does not import a module.",
};

const CMS_SCOPED_CACHE = {
  name: "next/cache",
  importNames: ["unstable_cache", "revalidateTag", "unstable_cacheTag", "cacheTag"],
  message:
    "Use scopedCache / revalidateScopedTag from @/lib/utils/scopedCache, which prefix every key and tag with the branch.",
};
const CMS_REACT_COMPILER = {
  name: "react",
  importNames: ["useMemo", "useCallback"],
  message: "React Compiler is enabled in apps/cms and memoizes for you.",
};
const CMS_DAL_ONLY = {
  name: "payload",
  importNames: ["getPayload"],
  message:
    "App code reaches Payload through @/dal (getPayloadClient or a domain method), never getPayload directly.",
};

export default defineConfig({
  extends: [core, next],
  ignorePatterns: [
    "**/.next/**",
    "**/dist/**",
    "**/node_modules/**",
    "**/.turbo/**",
    "**/coverage/**",
    // Payload autogenerated output — never lint/format.
    // Migrations live at different paths per app (apps/cms/src/database/migrations,
    // apps/dev/src/migrations), so match the folder name anywhere.
    "**/migrations/**",
    "**/payload-types.ts",
    "**/importMap.js",
    "upload-data-scripta/**",
    "apps/cms/scripts/**",
    `${CONTENT_AGENT}/src/ui/generatedStyles.ts`,
    `${CONTENT_AGENT}/evals/{results,baselines}/**`,
    `${CONTENT_AGENT}/lab/.state/**`,
  ],
  rules: {
    // Style/preference rules ────────────────────────────────────────────
    // Alphabetical key sorting conflicts with logical Payload field configs.
    "sort-keys": "off",
    // Codebase mixes function declarations and expressions intentionally.
    "func-style": "off",
    // PascalCase for React components is the project convention.
    "unicorn/filename-case": "off",
    // Type aliases and interfaces are both fine; pick what reads best locally.
    "typescript/consistent-type-definitions": "off",
    // Nested ternaries are sometimes the clearest option.
    "no-nested-ternary": "off",
    // Single-line `if (cond) return x;` is readable and idiomatic.
    curly: "off",

    // Equality / null handling ──────────────────────────────────────────
    // `!= null` / `== null` is the standard nullish-coalescing check.
    "no-eq-null": "off",
    eqeqeq: "off",
    "typescript/no-non-null-assertion": "error",
    "typescript/no-explicit-any": "error",

    // Async / await ─────────────────────────────────────────────────────
    // Next.js requires `async` on certain exports even without await.
    "require-await": "off",
    // `(await import('...')).default` is a common dynamic-import pattern.
    "unicorn/no-await-expression-member": "off",

    // Array / object idioms ─────────────────────────────────────────────
    // `forEach` is fine; not every loop needs to be a `for`.
    "unicorn/no-array-for-each": "off",
    // Spread arrays and `Array.from` are both legitimate.
    "unicorn/no-useless-spread": "off",
    "unicorn/prefer-spread": "off",
    // `JSON.parse(JSON.stringify(x))` is intentional when structuredClone isn't available.
    "unicorn/prefer-structured-clone": "off",

    // Low-level operators ───────────────────────────────────────────────
    // Hash functions and bit-fiddling need these.
    "no-bitwise": "off",
    "no-plusplus": "off",
    "unicorn/prefer-math-trunc": "off",

    // Module systems ────────────────────────────────────────────────────
    // postcss / tailwind configs require CommonJS `module.exports`.
    "unicorn/prefer-module": "off",
    // `import.meta.dirname` / `import.meta.filename` are undefined under Turbopack
    // bundling — we must use `path.dirname(fileURLToPath(import.meta.url))`.
    "unicorn/prefer-import-meta-properties": "off",

    // Comments and naming ───────────────────────────────────────────────
    "no-inline-comments": "off",
    // `e` / `err` are fine names for caught errors.
    "unicorn/catch-error-name": "off",

    // Style preferences ─────────────────────────────────────────────────
    // Destructuring is a stylistic choice, not a correctness issue.
    "prefer-destructuring": "off",
    // Arrow body style (block vs expression) is a stylistic choice.
    "arrow-body-style": "off",
    // Braces around case bodies are optional.
    "unicorn/switch-case-braces": "off",
    // Negated conditions read fine in many contexts.
    "no-negated-condition": "off",
    "unicorn/no-negated-condition": "off",
    // Explicit `undefined` is sometimes clearer than omitting it.
    "unicorn/no-useless-undefined": "off",
    // T[] and Array<T> are both fine; project mixes them.
    "typescript/array-type": "off",
    // class-methods-use-this has too many false positives on interface implementations.
    "class-methods-use-this": "off",
    // Numeric separators (1_000_000) are nice-to-have, not required.
    "unicorn/numeric-separators-style": "off",
    // Complexity rule fires on hand-written parsers and serializers; rarely actionable.
    complexity: "off",
    // Empty fallback in spreads — minor.
    "unicorn/no-useless-fallback-in-spread": "off",
    // Number.isNaN vs isNaN — both work.
    "unicorn/prefer-number-properties": "off",
    // String.prototype.replaceAll requires ES2021; older code uses replace + /g.
    "unicorn/prefer-string-replace-all": "off",
    // toSorted is newer; .sort() is fine.
    "unicorn/no-array-sort": "off",
    // Callback-to-await rewrites change semantics; leave to humans.
    "promise/prefer-await-to-callbacks": "off",
    // One import statement per module: `import { value, type Type } from "x"`.
    "no-duplicate-imports": "error",
    "import/no-duplicates": "off",
    // Type-only imports are nice but not load-bearing.
    "typescript/consistent-type-imports": "off",
    "import/no-cycle": "error",
    // Barrel files (re-export indexes) are a deliberate API surface choice here.
    "oxc/no-barrel-file": "off",
    // `Array.prototype.reduce` is fine.
    "unicorn/no-array-reduce": "off",
    // Nested ternaries — already disabled the eslint variant.
    "unicorn/no-nested-ternary": "off",
    // ban-types catches `{}` and `Object` — sometimes intentional in generics.
    "typescript/ban-types": "off",
    // `new Promise(...)` is sometimes necessary.
    "promise/avoid-new": "off",
    // JSDoc param descriptions are nice-to-have, not required.
    "jsdoc/require-param-description": "off",
    "jsdoc/require-returns-description": "off",
    // `import { default as X }` is a style choice.
    "import/no-named-default": "off",
    // Object shorthand — autofixable, leave for editor.
    "object-shorthand": "off",
    "no-empty": "error",
    // Other unicorn micro-style rules.
    "unicorn/prefer-ternary": "off",
    "unicorn/prefer-dom-node-dataset": "off",
    "unicorn/prefer-array-find": "off",
    "unicorn/no-object-as-default-parameter": "off",
    "unicorn/no-lonely-if": "off",
    "unicorn/escape-case": "off",
    "unicorn/custom-error-definition": "off",
    "unicorn/prefer-modern-dom-apis": "off",
    "unicorn/prefer-bigint-literals": "off",
    "unicorn/prefer-at": "off",
    "unicorn/no-useless-switch-case": "off",
    "unicorn/no-typeof-undefined": "off",
    "unicorn/no-new-array": "off",
    "typescript/consistent-indexed-object-style": "off",
    // TODO/FIXME comments are tracking devices, not errors.
    "no-warning-comments": "off",
    // Promise executor returns are sometimes intentional in tests.
    "no-promise-executor-return": "off",
    // Param reassignment is fine in many cases (e.g., normalizing inputs).
    "no-param-reassign": "off",
    // Default case — TypeScript's exhaustiveness already covers this.
    "default-case": "off",
    // Long-tail singletons — all style preferences, none catch real bugs.
    "default-param-last": "off",
    "func-names": "off",
    "logical-assignment-operators": "off",
    "no-alert": "off",
    "no-lonely-if": "off",
    "no-loop-func": "off",
    "no-useless-return": "off",
    "prefer-template": "off",
    "promise/no-return-wrap": "off",
    "typescript/no-import-type-side-effects": "off",
    "typescript/no-inferrable-types": "off",
    "typescript/no-invalid-void-type": "off",
    "unicorn/consistent-existence-index-check": "off",
    "unicorn/no-array-reverse": "off",
    "unicorn/no-immediate-mutation": "off",

    // Variant key management uses dynamic delete intentionally.
    "typescript/no-dynamic-delete": "error",
    "no-console": ["error", { allow: ["warn", "error"] }],
    "max-lines-per-function": ["error", { max: 350 }],
    "max-depth": ["error", 4],
    "max-params": ["error", 4],
    "typescript/ban-ts-comment": ["error", { "ts-expect-error": "allow-with-description" }],
    "no-useless-catch": "error",
    "no-empty-function": "error",
    // Parameter properties are intentional for DI in classes.
    "typescript/parameter-properties": "error",
    // Some helpers are intentionally closed over for state isolation.
    "unicorn/consistent-function-scoping": "error",
    "unicorn/prefer-default-parameters": "error",
    // Callback-heavy preset logic uses promise chains for readability.
    "promise/prefer-await-to-then": "error",
    // Large component files use forward refs intentionally.
    "no-use-before-define": "error",
    // Most existing regexes are ASCII-only; `u` flag adds no safety.
    "require-unicode-regexp": "error",
    // Off: its default demands a separate `import type`, which no-duplicate-imports forbids.
    "import/consistent-type-specifier-style": "off",
    "no-shadow": "error",
    // Unused vars allowed when prefixed with `_`; flag otherwise.
    "no-unused-vars": "error",
    "getter-return": "error",
    "no-unreachable": "error",
    "oxc/bad-match-all-arg": "error",
  },
  overrides: [
    {
      files: [
        "**/*.test.ts",
        "**/*.test.tsx",
        "**/*.spec.ts",
        "**/*.spec.tsx",
        "**/__tests__/**",
        "**/tests/**",
        "**/e2e/**",
      ],
      rules: {
        "max-lines-per-function": "off",
        "typescript/no-non-null-assertion": "off",
        "typescript/no-explicit-any": "off",
        "unicorn/consistent-function-scoping": "off",
      },
    },
    {
      // Every preview branch of apps/cms shares one Vercel data cache, so an unscoped key lets one
      // branch serve another's content. scopedCache.ts is the one place allowed to reach
      // next/cache's keyed APIs; everything else goes through it.
      files: ["apps/cms/src/**/*.ts", "apps/cms/src/**/*.tsx"],
      rules: {
        "no-restricted-properties": [
          "error",
          { object: "React", property: "useMemo", message: CMS_REACT_COMPILER.message },
          { object: "React", property: "useCallback", message: CMS_REACT_COMPILER.message },
        ],
        "no-restricted-imports": [
          "error",
          {
            paths: [CMS_SCOPED_CACHE, CMS_REACT_COMPILER, CMS_DAL_ONLY],
          },
        ],
      },
    },
    {
      files: ["apps/cms/src/lib/utils/scopedCache.ts"],
      rules: { "no-restricted-imports": "off" },
    },
    {
      files: ["apps/cms/src/lib/dal/**"],
      rules: {
        "no-restricted-imports": ["error", { paths: [CMS_SCOPED_CACHE, CMS_REACT_COMPILER] }],
      },
    },
    {
      // Presentational boundary (apps/cms): each block's and collection's
      // colocated ui/ folder is the presentational section — props in, JSX
      // out. Data/Payload access belongs in the controller (Component.tsx),
      // never in the ui/ section.
      files: ["apps/cms/src/blocks/*/ui/**", "apps/cms/src/collections/*/ui/**"],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            paths: [CMS_SCOPED_CACHE, CMS_REACT_COMPILER],
            patterns: [
              {
                group: [
                  "@/payload-types",
                  "@/dal",
                  "@/dal/*",
                  "@/lib/adapters",
                  "@/lib/adapters/*",
                  "payload",
                  "@payloadcms/*",
                ],
                message:
                  "A colocated ui/ section must stay Payload-agnostic. Move data/Payload access into the block's Component.tsx and pass plain props into the section.",
              },
            ],
          },
        ],
      },
    },

    // Architectural import boundaries (ported from the former
    // packages/payload-plugin-analytics/eslint.config.js).
    //
    // oxlint applies overrides in order; for a matching file the LAST override
    // that sets a rule wins (eslint flat-config semantics — `no-restricted-imports`
    // options replace, they do not merge). Each region below therefore restates
    // every restriction that applies to it, ordered broad → specific.
    //
    // NOTE: the original ESLint config layered three separate
    // `no-restricted-imports` blocks over overlapping globs. Under "last wins",
    // the GA4-isolation block was silently shadowed by the test-seam block and
    // never actually enforced. This port restores the intended behaviour — all
    // three boundaries now hold simultaneously (verified to have zero existing
    // violations in the codebase).
    // (1) All analytics source: GA4 SDK is server-internal; the GA4 test seam
    //     must not be imported outside *.test files.
    {
      files: [`${ANALYTICS}/src/**/*.ts`, `${ANALYTICS}/src/**/*.tsx`],
      rules: {
        "no-restricted-imports": ["error", { paths: [GA4_SDK], patterns: [TEST_SEAM] }],
      },
    },
    // (2) services/ and endpoints/ are server-only — no React/Next imports.
    //     GA4 + test-seam restrictions from (1) still apply, so restate them.
    {
      files: [
        `${ANALYTICS}/src/services/**/*.ts`,
        `${ANALYTICS}/src/services/**/*.tsx`,
        `${ANALYTICS}/src/endpoints/**/*.ts`,
        `${ANALYTICS}/src/endpoints/**/*.tsx`,
      ],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            paths: [GA4_SDK, ...SERVER_ONLY_PATHS],
            patterns: [TEST_SEAM, SERVER_ONLY_NEXT],
          },
        ],
      },
    },
    // (3) The two GA4-owning service dirs MAY import the GA4 SDK. They stay
    //     server-only and still must not import the test seam.
    {
      files: [
        `${ANALYTICS}/src/services/ga4DataClient/**/*.ts`,
        `${ANALYTICS}/src/services/ga4DataClient/**/*.tsx`,
        `${ANALYTICS}/src/services/analyticsService/**/*.ts`,
        `${ANALYTICS}/src/services/analyticsService/**/*.tsx`,
      ],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            paths: [...SERVER_ONLY_PATHS],
            patterns: [TEST_SEAM, SERVER_ONLY_NEXT],
          },
        ],
      },
    },
    // (4) Test files may import anything, including the GA4 test seam.
    {
      files: [`${ANALYTICS}/src/**/*.test.ts`, `${ANALYTICS}/src/**/*.test.tsx`],
      rules: { "no-restricted-imports": "off" },
    },

    // ── payload-plugin-translator: framework-agnostic core boundary ───────
    // Same last-match-wins / options-REPLACE semantics as the analytics zones
    // above: each region restates the full restriction set it needs.
    // (T1) Everything in the package enters the traversal engine through its barrel.
    {
      files: [`${TRANSLATOR}/src/**/*.ts`, `${TRANSLATOR}/src/**/*.tsx`],
      rules: {
        "no-restricted-imports": ["error", { patterns: [ENGINE_BARREL_ONLY] }],
      },
    },
    // (T2) The consolidated payload-free core (slice 7, Option C): no payload /
    //      react / next at all, and no downward edges into the plugin adapter
    //      (src/server, src/client). One zone now covers the whole surface —
    //      field-traversal, lexical, content-projection, field-config, utils,
    //      translation-pipeline, translation-providers all live under src/core.
    {
      files: [`${TRANSLATOR}/src/core/**/*.ts`],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            paths: TRANSLATOR_CORE_PATHS,
            patterns: [...TRANSLATOR_CORE_PATTERNS, ENGINE_BARREL_ONLY],
          },
        ],
      },
    },
    // (T3) The traversal engine at every depth: never a framework, never the plugin's own halves.
    {
      files: [`${TRANSLATOR}/src/traversal/**/*.ts`],
      rules: {
        "no-restricted-imports": [
          "error",
          { paths: TRANSLATOR_CORE_PATHS, patterns: TRANSLATOR_CORE_PATTERNS },
        ],
      },
    },
    // (T4) The engine's own files, at its root — and nothing above the folder.
    {
      files: [`${TRANSLATOR}/src/traversal/*.ts`],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            paths: TRANSLATOR_CORE_PATHS,
            patterns: [...TRANSLATOR_CORE_PATTERNS, ENGINE_ROOT_ESCAPE],
          },
        ],
      },
    },
    // (T5) The same, one directory down.
    {
      files: [`${TRANSLATOR}/src/traversal/*/*.ts`],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            paths: TRANSLATOR_CORE_PATHS,
            patterns: [...TRANSLATOR_CORE_PATTERNS, ENGINE_NESTED_ESCAPE],
          },
        ],
      },
    },
    // (T6) Tests are exempt throughout: the conformance/boundary tests deliberately import
    //      payload types to assert structural compatibility, and a language's tests read what
    //      a walk collected through the engine's own fixtures.
    {
      files: [`${TRANSLATOR}/src/**/*.test.ts`, `${TRANSLATOR}/src/**/*.test.tsx`],
      rules: { "no-restricted-imports": "off" },
    },
    // (T3) The wire contracts sit below the client and the server alike, so they import nothing
    //      but each other: any other import would drag one side's code into the other.
    {
      files: [`${TRANSLATOR}/src/types/wire/*.ts`],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            patterns: [
              { group: ["**", "!./*"], message: "Wire contracts import only each other." },
            ],
          },
        ],
      },
    },
    ...TRANSLATOR_CLIENT_ZONES,
    {
      files: [`${VISUAL_EDITING}/server/**`],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            paths: ["react", "react-dom", "@payloadcms/ui"].map((name) => ({
              name,
              ...REACT_FREE,
            })),
            patterns: [{ group: ["react/*", "react-dom/*", "@payloadcms/ui/*"], ...REACT_FREE }],
          },
        ],
      },
    },
    {
      files: [
        `${VISUAL_EDITING}/client/**`,
        `${VISUAL_EDITING}/shared/**`,
        `${VISUAL_EDITING}/dom/**`,
        `${VISUAL_EDITING}/rich-text/**`,
        `${VISUAL_EDITING}/stripMarkers.ts`,
      ],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            paths: ["react", "react-dom", "next"].map((name) => ({ name, ...PAGE_CORE })),
            patterns: [
              { group: ["react/**", "react-dom/**", "next/**", "@payloadcms/**"], ...PAGE_CORE },
            ],
          },
        ],
      },
    },
    {
      files: [`${VISUAL_EDITING}/client/react/**`],
      rules: { "no-restricted-imports": "off" },
    },
    {
      files: [`${VISUAL_EDITING}/client/visualEditingRow.ts`],
      rules: { "max-params": "off" },
    },
    {
      files: [`${CONTENT_AGENT}/src/**`],
      rules: { "no-restricted-imports": ["error", { patterns: [CONTENT_AGENT_MODULES] }] },
    },
    {
      // Many walkers of the agent call each other, so no order of these functions satisfies the rule.
      files: [`${CONTENT_AGENT}/**`],
      rules: { "no-use-before-define": ["error", { functions: false }] },
    },
    {
      // The code moved here as it was. An assertion marks a value that a check before it guarantees.
      files: [`${CONTENT_AGENT}/src/**`],
      rules: {
        "typescript/no-non-null-assertion": "off",
        "jsdoc/check-tag-names": ["error", { definedTags: ["beta"] }],
      },
    },
    {
      // The start of the memory and its migrations are news for the server log, not warnings.
      files: [`${CONTENT_AGENT}/src/{agent,memory,plugin}/**`],
      rules: { "no-console": ["error", { allow: ["warn", "error", "log"] }] },
    },
    {
      // Seeds, a scripted model and graders for the test host. None of it ships.
      files: [`${CONTENT_AGENT}/lab/**`, `${CONTENT_AGENT}/evals/**`],
      rules: {
        "max-lines-per-function": "off",
        "max-params": "off",
        "max-depth": "off",
        "typescript/no-explicit-any": "off",
        "typescript/no-non-null-assertion": "off",
      },
    },
    {
      files: [`${CONTENT_AGENT}/tests/**`],
      rules: { "no-empty-function": "off", "max-params": "off" },
    },
    {
      // Command line tools: their output is the result.
      files: [
        `${CONTENT_AGENT}/scripts/**`,
        `${CONTENT_AGENT}/evals/**`,
        `${CONTENT_AGENT}/lab/**`,
      ],
      rules: { "no-console": "off" },
    },
    {
      files: [`${CONTENT_AGENT}/src/ui/**`],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            paths: [{ name: "zod", message: "The browser bundle stays free of zod." }],
            patterns: [
              {
                group: ["**/borders.js"],
                message: "src/borders.ts loads zod. In the browser use src/ui/lib/narrow.ts.",
              },
              CONTENT_AGENT_MODULES,
            ],
          },
        ],
      },
    },
    {
      files: ["apps/cms/src/lib/dal/searchPosts.ts"],
      rules: { "max-params": "off" },
    },
    {
      files: [
        "packages/payload-plugin-translator/src/server/modules/plugin-config/openSegments.ts",
      ],
      rules: { "require-unicode-regexp": "off" },
    },
    {
      files: ["packages/payload-plugin-workflows/src/agent.ts"],
      rules: { "typescript/no-explicit-any": "off" },
    },
    {
      files: ["packages/payload-plugin-translator/src/__tests__/translation-quality/measure.ts"],
      rules: { "no-console": ["error", { allow: ["warn", "error", "table"] }] },
    },
    {
      files: ["**/src/testing/**"],
      rules: { "max-lines-per-function": "off" },
    },
    {
      files: [
        "apps/dev/src/seed/pages.ts",
        `${ANALYTICS}/src/components/AnalyticsView/tabs/ab/AbDrawer/index.tsx`,
        "packages/payload-plugin-json-form-builder/src/components/JsonBuilder.tsx",
        "packages/payload-plugin-netlify-deploy/src/components/DeployPanel.tsx",
        `${VISUAL_EDITING}/client/inlineEditing/editTransport.ts`,
        `${VISUAL_EDITING}/client/inlineEditing/richText/toolbar.ts`,
        `${VISUAL_EDITING}/client/inlineEditing/richTextEditing.ts`,
        `${VISUAL_EDITING}/client/overlay/fieldTracker.ts`,
        `${VISUAL_EDITING}/client/rows/foreseenRows.ts`,
        `${VISUAL_EDITING}/client/rows/rowEditing.ts`,
        `${VISUAL_EDITING}/client/rows/rowToolbar.ts`,
      ],
      rules: { "max-lines-per-function": "off" },
    },
    {
      files: ["packages/payload-plugin-html-preview/src/frame/click-to-edit.js"],
      rules: { "unicorn/consistent-function-scoping": "off" },
    },
    {
      files: ["packages/**", "apps/dev/**"],
      rules: { "nextjs/no-img-element": "off", "nextjs/no-assign-module-variable": "off" },
    },
    {
      files: [
        "packages/payload-plugin-json-form-builder/src/components/JsonArray.tsx",
        "packages/payload-plugin-json-form-builder/src/components/JsonHolder.tsx",
        "packages/payload-plugin-json-form-builder/src/components/JsonNode.tsx",
        "packages/payload-plugin-json-form-builder/src/components/JsonTabs.tsx",
      ],
      rules: { "import/no-cycle": "off" },
    },
    {
      files: [
        "**/tests/**",
        "**/__tests__/**",
        "**/*.test.ts",
        "**/*.test.tsx",
        "**/*.spec.ts",
        "**/*.spec.tsx",
      ],
      rules: {
        "typescript/no-non-null-assertion": "off",
        "typescript/no-explicit-any": "off",
        "unicorn/consistent-function-scoping": "off",
      },
    },
  ],
});
