import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  filter,
  gate,
  type Gate,
  nobody,
  withAccessPolicy,
} from "@focus-reactive/payload-plugin-guard";
import { lexicalEditor } from "@payloadcms/richtext-lexical";
import {
  createTranslationProvider,
  createSyncRunner,
  documentLevel,
  fieldLevel,
  translatorPlugin,
  withAutoTranslate,
} from "@focus-reactive/payload-plugin-translator";
import type {
  TaskRunnerProvider,
  TranslationLifecycleCallbacks,
  TranslationProvider,
} from "@focus-reactive/payload-plugin-translator";
import { buildConfig } from "payload";
import type { Block, CollectionConfig, Payload, SanitizedConfig } from "payload";
import { getPayload } from "payload";

import { createTestDatabase } from "../../lib/database/resolveAdapter";
import { fakeComplete } from "../../lib/translator/fakeComplete";
import type { FakeTranslationOptions } from "../../lib/translator/fakeComplete";
import { buildTestCollections } from "./testCollections";

/** Payload's `autoRun.limit` default — these specs reproduce the cron's batching, not a run of one. */
export const CRON_BATCH_LIMIT = 50;

/**
 * A booted test Payload plus the throwaway resources to tear down after the suite.
 */
export type TestPayload = {
  payload: Payload;
  /** A seeded admin-panel user holding every translator capability; pass it as `user` on a save that should translate. */
  editor: HarnessUser;
  cleanup: () => Promise<void>;
  /**
   * Running count of translation-provider invocations since boot. Unlike provenance rows — which are
   * UPSERTed per (collection, doc, targetLocale) and so are pinned at "one row per configured target"
   * regardless of how many times translation actually runs — this counter increments on every real
   * `translate()` call. It moves when translation WORK happens, so a re-entry that spawns extra passes
   * is observable as a delta. Snapshot it before an action and diff after to attribute work to that
   * action (the loop-guard spec relies on this: one source publish must cause exactly one pass per
   * target, not more).
   */
  translateCount: () => number;
};

export type HarnessUser = Record<string, unknown> & { id: string; collection: "users" };

const harnessUsers = new WeakMap<Payload, HarnessUser>();

export const harnessUserOf = (payload: Payload): HarnessUser => {
  const user = harnessUsers.get(payload);
  if (!user) throw new Error("callEndpoint: this Payload was not booted by bootTestPayload");
  return user;
};

const PAYLOAD_INTERNAL = [
  "payload-jobs",
  "payload-kv",
  "payload-locked-documents",
  "payload-preferences",
];

const signedIn = gate(({ req }) => Boolean(req.user));
const harnessUser = gate(({ req }) => req.user?.collection === "users");
const TRANSLATOR_CAPABILITIES = {
  translate: harnessUser,
  translateInBulk: harnessUser,
  publish: harnessUser,
  manageJobs: harnessUser,
};

type Rule = (args: never) => unknown;
type RuleSet = Partial<Record<string, Rule>>;

type FieldNode = {
  name?: string;
  access?: RuleSet;
  fields?: FieldNode[];
  tabs?: { name?: string; fields: FieldNode[] }[];
  blocks?: { slug: string; fields: FieldNode[] }[];
};

const gates = (rules: RuleSet) =>
  Object.fromEntries(
    Object.entries(rules).map(([operation, rule]) => [operation, gate(rule as never)])
  );

// The guard refuses hand-written access, so a spec's field rules move into the policy under the guard's field paths.
const liftFields = (
  fields: FieldNode[],
  prefix: string,
  policy: Record<string, Record<string, Gate>>
): FieldNode[] =>
  fields.map(({ access, ...field }) => {
    const path = field.name ? `${prefix}${field.name}` : "";
    const inner = field.name ? `${path}.` : prefix;
    if (access) policy[path] = gates(access);
    return {
      ...field,
      ...(field.fields && { fields: liftFields(field.fields, inner, policy) }),
      ...(field.tabs && {
        tabs: field.tabs.map((tab) => ({
          ...tab,
          fields: liftFields(tab.fields, tab.name ? `${prefix}${tab.name}.` : prefix, policy),
        })),
      }),
      ...(field.blocks && {
        blocks: field.blocks.map((block) => ({
          ...block,
          fields: liftFields(block.fields, `${path}.${block.slug}.`, policy),
        })),
      }),
    };
  });

const liftAccess = (collections: CollectionConfig[]) =>
  collections.map(({ access, ...collection }) => {
    const rules = (access ?? {}) as RuleSet;
    const fields: Record<string, Record<string, Gate>> = {};
    const stripped = {
      ...collection,
      fields: liftFields(collection.fields as FieldNode[], "", fields),
    } as CollectionConfig;
    const rule = (operation: string) =>
      rules[operation] ? filter(rules[operation] as never) : signedIn;
    return {
      collection: stripped,
      entry: {
        create: rules.create ? gate(rules.create as never) : signedIn,
        read: rule("read"),
        update: rule("update"),
        delete: rule("delete"),
        ...(collection.versions && { readVersions: rule("readVersions") }),
        ...(collection.auth && { admin: rules.admin ? gate(rules.admin as never) : harnessUser }),
        ...(Object.keys(fields).length > 0 && { fields }),
      },
    };
  });

const policyFor = (lifted: ReturnType<typeof liftAccess>, built: SanitizedConfig) => {
  const present = new Set(built.collections.map((collection) => collection.slug as string));
  return {
    collections: {
      ...Object.fromEntries(lifted.map(({ collection, entry }) => [collection.slug, entry])),
      ...Object.fromEntries(
        PAYLOAD_INTERNAL.filter((slug) => present.has(slug)).map((slug) => [
          slug,
          "payload-default",
        ])
      ),
      "payload-migrations": { create: nobody, read: signedIn, update: nobody, delete: nobody },
      "translator-provenance": { create: nobody, read: nobody, update: nobody, delete: nobody },
    },
    globals: {},
    jobs: { run: harnessUser, queue: harnessUser, cancel: harnessUser },
    plugins: { translator: TRANSLATOR_CAPABILITIES },
  };
};

/**
 * Boot a real Payload for integration tests — translator-scoped (one caller today; the headless boot
 * mechanics are structured to lift into a shared helper if a second plugin ever needs them).
 *
 * Design decisions that make the boot deterministic and headless (the load-bearing part):
 * - **Fresh namespace per boot** — a temp SQLite file, a Postgres schema or a Mongo database keyed by
 *   `runId` (see `resolveTestDbAdapter`), so schema `push` is a clean CREATE with no data-loss branch
 *   — Payload never drops to the interactive "accept data loss?" prompt that would hang an
 *   unattended/headless run. `cleanup()` drops the namespace and removes the temp dir even on failure.
 * - **One boot per process:** `getPayload` caches, so a second `bootTestPayload` in the same spec
 *   file returns the first — a case that needs its own boot needs its own file.
 * - **Sync runner:** a translation runs INLINE inside the triggering `afterChange`, so it is complete
 *   when the awaited `payload.update`/`create` resolves — no job autorun, no polling, no async race
 *   in the specs.
 * - **Two in-process triggers:** the `/translator/enqueue` route via `callEndpoint`, and — when
 *   `opts.autoTranslate` is set — a source-locale publish firing the plugin's `afterChange` hook.
 *   Both run the real pipeline through the local API, with no HTTP layer.
 *
 * @param opts.autoTranslate - stamped onto the `docs` collection. Omit it and nothing translates on
 *   publish; the enqueue route still works.
 * @param opts.collections - replaces the shared fixture set entirely (not merged). The set must
 *   still contain a `docs` collection when `autoTranslate` is passed.
 * @param opts.blocks - the config-level blocks a `blockReferences` slug points into.
 * @param opts.failFor - target locales the fake provider should throw for, so a spec can exercise a
 *   partial failure. Every other locale translates normally.
 * @param opts.runner - defaults to the sync runner. `createPayloadJobsRunner({ autoRun: false })`
 *   leaves queued jobs unprocessed in `payload-jobs`, so a spec can read the rows.
 * @param opts.onTranslate - awaited before each provider call, so a spec can hold a locale mid-run.
 * @param opts.exclusiveQueue - Payload's `enableConcurrencyControl` for this boot; defaults to
 *   `EXCLUSIVE_QUEUE=1`.
 * @param opts.fallback - localization fallback, off by default: an unwritten locale reads as
 *   empty, not as the default locale's text. Localization-level, so it applies to the whole boot.
 */
export async function bootTestPayload(opts?: {
  autoTranslate?: { targets: string[]; strategy?: "overwrite" | "skip_existing" };
  collections?: CollectionConfig[];
  blocks?: Block[];
  fallback?: boolean;
  exclusiveQueue?: boolean;
  failFor?: string[];
  onTranslate?: (targetLng: string) => Promise<void> | void;
  /** Sees the fourth argument the plugin hands the provider, request by request. */
  onRequest?: (options?: { document?: { collection: string; id: string } }) => void;
  runner?: TaskRunnerProvider;
  lifecycle?: TranslationLifecycleCallbacks;
  failedWindowMs?: number;
  /** Turn on container-granular rich-text translation, and declare the provider able to keep marks. */
  inlineMarks?: boolean;
  /**
   * Whether the provider declares `capabilities.inlineMarks`. Defaults to `inlineMarks`; set it to
   * `false` with the flag on to stand in for a third-party provider that cannot keep marks.
   */
  declareCapability?: boolean;
  /** How the fake answers a marked value — reorder by default, keep order, or corrupt it. */
  fake?: FakeTranslationOptions;
  /** Also register the synchronous per-field surface, `POST /translator/field`. */
  fieldSurface?: boolean;
}): Promise<TestPayload> {
  const dir = mkdtempSync(join(tmpdir(), "translator-int-"));
  const { db, drop } = createTestDatabase(join(dir, "test.db"));

  const lifted = liftAccess(opts?.collections ?? buildTestCollections());
  const collections = lifted.map(({ collection }) => collection);
  const autoTranslate = opts?.autoTranslate;
  if (autoTranslate && !collections.some((c) => c.slug === "docs")) {
    throw new Error("bootTestPayload: autoTranslate needs a `docs` collection in the set");
  }
  const managed: CollectionConfig[] = autoTranslate
    ? collections.map((c) => (c.slug === "docs" ? withAutoTranslate(c, autoTranslate) : c))
    : collections;

  const declaresMarks = opts?.declareCapability ?? opts?.inlineMarks ?? false;
  const baseProvider = createTranslationProvider({
    complete: fakeComplete(opts?.fake),
    ...(declaresMarks ? { capabilities: { inlineMarks: true } } : {}),
  });
  const failFor = new Set(opts?.failFor);
  let translateCalls = 0;
  const countingProvider: TranslationProvider = {
    ...(declaresMarks ? { capabilities: { inlineMarks: true } } : {}),
    translate: async (input, sourceLng, targetLng, options) => {
      translateCalls += 1;
      opts?.onRequest?.(options);
      await opts?.onTranslate?.(targetLng);
      if (failFor.has(targetLng)) throw new Error(`provider unavailable for ${targetLng}`);
      return await baseProvider.translate(input, sourceLng, targetLng, options);
    },
  };

  const built = await buildConfig({
    secret: "integration-test-secret",
    db,
    admin: { user: "users" },
    editor: lexicalEditor(),
    // Quiet the boot: no telemetry, no admin bundle needed for local-API tests.
    telemetry: false,
    // A Mongo boot regenerates the committed `src/payload-types.ts` with string ids, dirtying the tree.
    typescript: { autoGenerate: false },
    localization: {
      defaultLocale: "en",
      fallback: opts?.fallback ?? false,
      locales: [
        { code: "en", label: "English" },
        { code: "de", label: "Deutsch" },
        { code: "fr", label: "Français" },
        // Three targets, not two: with two, the failing locale is always the last and "stopped at
        // the failure" is unobservable.
        { code: "es", label: "Español" },
      ],
    },
    collections,
    ...(opts?.blocks ? { blocks: opts.blocks } : {}),
    jobs: {
      // Payload deletes completed jobs by default, leaving the status panels nothing to read.
      deleteJobOnComplete: false,
      enableConcurrencyControl: opts?.exclusiveQueue ?? process.env.EXCLUSIVE_QUEUE === "1",
    },
    plugins: [
      translatorPlugin({
        collections: managed,
        access: TRANSLATOR_CAPABILITIES,
        translationProvider: countingProvider,
        runner: opts?.runner ?? createSyncRunner(),
        levels: opts?.fieldSurface ? [documentLevel(), fieldLevel()] : [documentLevel()],
        provenance: true,
        ...(opts?.lifecycle ? { lifecycle: opts.lifecycle } : {}),
        ...(opts?.failedWindowMs === undefined ? {} : { failedWindowMs: opts.failedWindowMs }),
        ...(opts?.inlineMarks ? { experimental: { inlineMarks: true } } : {}),
      }),
    ],
  });
  const config = await withAccessPolicy(policyFor(lifted, built), built);

  const payload = await getPayload({ config });
  const seeded = await payload.create({
    collection: "users" as "pages",
    data: { email: "harness-editor@test.dev", password: "pw123456" } as never,
  });
  const editor: HarnessUser = { ...seeded, id: String(seeded.id), collection: "users" };
  harnessUsers.set(payload, editor);

  const cleanup = async () => {
    // Before `payload.db.destroy()` below: dropping the namespace needs the connection destroy closes.
    try {
      await drop(payload);
    } catch (error) {
      // Loud on purpose. A silent failure here leaks a schema or database per boot, and with one
      // boot per spec file that is invisible until the server is full of them.
      console.warn(
        `[bootTestPayload] could not drop the test namespace: ${(error as Error).message}`
      );
    }
    try {
      await payload.db.destroy?.();
    } catch {
      /* best-effort */
    }
    rmSync(dir, { recursive: true, force: true });
  };

  return { payload, editor, cleanup, translateCount: () => translateCalls };
}
