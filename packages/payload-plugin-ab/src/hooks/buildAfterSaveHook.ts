import type { HookArgs } from "@focus-reactive/payload-plugin-guard";
import type { CollectionAfterOperationHook } from "payload";
import { hasDraftsEnabled } from "payload/shared";

import { AB_VARIANT_OF_FIELD } from "../constants";
import { type ExperimentContext, inheritedWriteContext, isInCascade } from "../experiment/context";
import { syncExperiment, unpublishWithOriginal } from "../experiment/syncExperiment";
import { separateSlugs } from "../inheritance/separateSlugs";
import { syncInheritedFields } from "../inheritance/syncInheritedFields";
import { applyVariantPercentage } from "../utils/applyVariantPercentage";
import { type BulkResult, runForDocuments } from "../utils/bulkResult";
import { type DocumentId, pendingEntries, previousParents } from "../utils/requestNotes";
import { resolveId } from "../utils/resolveId";
import { runEach } from "../utils/runEach";

type Args = HookArgs<CollectionAfterOperationHook>;

interface Effects {
  /** Writes to the variants. */
  writes: (() => Promise<unknown>)[];
  /** The pages whose test changes. Their manifest entries come last: the manifest shows only finished writes, and it stays locked for other saves until this one ends. A write to a variant after that could wait for a save that waits for the manifest. */
  tests: DocumentId[];
}

const SINGLE_SAVES: ReadonlySet<string> = new Set(["create", "updateByID", "restoreVersion"]);

// An operation hook, not `afterChange`: a bulk update writes its documents at the same time in one transaction, and a page and its variant can both be among them.
export function buildAfterSaveHook(context: Omit<ExperimentContext, "req" | "system">) {
  const { collection } = context;

  const effectsOf = async ({ req, caller, system }: Args, id: DocumentId): Promise<Effects> => {
    const ctx: ExperimentContext = { ...context, req, system };
    // Read again, because the result leaves out what the request did not select or may not read.
    const saved = (await system("read whose variant a saved page is").findByIDOrNull({
      collection,
      id,
      depth: 0,
      draft: hasDraftsEnabled(req.payload.collections[collection]?.config ?? {}),
      trash: true,
    })) as Record<string, unknown> | null;
    if (!saved) return { writes: [], tests: [] };

    const parentId = resolveId(saved[AB_VARIANT_OF_FIELD]);
    const previousIds = previousParents.take(req, collection, id);
    const left = (previousIds ?? []).filter((previousId) => previousId !== parentId);

    // A variant that is new to a page and a save of that page do not see each other before the commit, so one of them waits.
    const lockTest = (pageId: DocumentId) => () =>
      system("wait for a save of the same test").lockUntilCommit(`${collection}:${String(pageId)}`);

    if (parentId) {
      const isKnown = previousIds?.includes(parentId);
      const isNewlyLinked = previousIds !== undefined && !previousIds.includes(parentId);
      return {
        writes: [
          ...(isKnown ? [] : [lockTest(parentId)]),
          () => separateSlugs(ctx, parentId, id),
          () => syncInheritedFields({ ...ctx, caller }, parentId, id),
          () => unpublishWithOriginal(ctx, parentId),
        ],
        // A page that had a test of its own before it became a variant gives up the paths of that test.
        tests: [...left, parentId, ...(isNewlyLinked ? [id] : [])],
      };
    }

    const { localization } = req.payload.config;
    const writer = system("apply the traffic split the caller saved on the original page");
    const entries = pendingEntries.take(req, collection, id) ?? [];
    return {
      writes: [
        lockTest(id),
        ...entries.map(
          (entry) => () =>
            applyVariantPercentage({
              collectionSlug: collection,
              entry,
              isPublish: saved._status !== "draft",
              system: writer,
              context: inheritedWriteContext(ctx, { parentId: id, variantId: entry.variantId }),
              locale: localization ? localization.defaultLocale : undefined,
            })
        ),
        () => separateSlugs(ctx, id),
        () => syncInheritedFields({ ...ctx, caller }, id),
        () => unpublishWithOriginal(ctx, id),
      ],
      tests: [...left, id],
    };
  };

  const rebuildTest = ({ req, system }: Args, pageId: DocumentId) =>
    syncExperiment({ ...context, req, system }, pageId);

  const afterBulkSave = async (args: Args, result: BulkResult): Promise<BulkResult> => {
    const { req } = args;
    const savedBy = new Map<DocumentId, DocumentId>();
    // A page whose own hook failed after the write is reported as an error, but its new values are stored.
    const saves = [...result.docs, ...result.errors]
      .filter(({ id }) => !isInCascade(req, collection, id))
      .map(({ id }) => ({
        id,
        run: async () => {
          // The same error stands for a page that was refused before the write, and its split must not go live.
          if (result.errors.some((refused) => refused.id === id)) {
            pendingEntries.take(req, collection, id);
          }
          const { writes, tests } = await effectsOf(args, id);
          for (const pageId of tests) savedBy.set(pageId, savedBy.get(pageId) ?? id);
          await runEach(req, writes);
        },
      }));
    const written = await runForDocuments(req, result, saves);
    return await runForDocuments(
      req,
      written,
      [...savedBy].map(([pageId, id]) => ({ id, run: () => rebuildTest(args, pageId) }))
    );
  };

  return async (args: Args): Promise<Args["result"]> => {
    const { operation, req, result } = args;
    if (operation === "update") {
      return (await afterBulkSave(args, result as BulkResult)) as Args["result"];
    }
    if (SINGLE_SAVES.has(operation)) {
      const { id } = result as { id: DocumentId };
      if (!isInCascade(req, collection, id)) {
        const { writes, tests } = await effectsOf(args, id);
        await runEach(req, [...writes, ...tests.map((pageId) => () => rebuildTest(args, pageId))]);
      }
    }
    return result;
  };
}
