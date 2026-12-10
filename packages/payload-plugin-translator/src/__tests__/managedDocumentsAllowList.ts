import type { Hit } from "./scanManagedDocumentReads.js";

export type Allowed = {
  readonly file: string;
  readonly rule: Hit["rule"];
  readonly hits: number;
  readonly reason: string;
  readonly item?: 6 | 7 | 8;
};

const ENUMERATES_BOTH = "the enumerator itself: it is where a source's two lists are read";
const LOOKUP = "looks one registered document up by its slug; it enumerates nothing";
const ADDS_OWN =
  "the plugin adds its own collection to the host's list; it is not a managed document";
const CLASH =
  "checks a slug of every host collection against the plugin's own slug, managed or not";
const CLEANUP =
  "a delete cleanup: Payload has no delete on a global, so it takes the managed collection slugs only";
const COLLECTION_SLUGS =
  "ModuleContext.collections stays the collection slugs only (design open question 1)";
const COLLECTIONS_ONLY_UNTIL =
  "serves collections only for now; the global arm comes with the build item named here";

export const ALLOWED: readonly Allowed[] = [
  {
    file: "server/shared/payload/managedDocuments.ts",
    rule: "read",
    hits: 6,
    reason: ENUMERATES_BOTH,
  },
  {
    file: "server/shared/payload/managedCollections.ts",
    rule: "skips-globals",
    hits: 1,
    reason: "the one helper that drops globals, so each caller below names why it may",
    item: 6,
  },
  { file: "server/shared/payload/registeredConfigOf.ts", rule: "read", hits: 2, reason: LOOKUP },
  { file: "server/shared/access/docAccess.ts", rule: "read", hits: 1, reason: LOOKUP },
  { file: "server/shared/access/permission.ts", rule: "read", hits: 1, reason: LOOKUP },
  {
    file: "server/shared/payload/identityOf.ts",
    rule: "read",
    hits: 1,
    reason: "lists the auth collections of the host to find which one signs a user in",
  },
  { file: "server/features/get-document-state/handler.ts", rule: "read", hits: 1, reason: LOOKUP },
  { file: "server/features/get-view-documents/handler.ts", rule: "read", hits: 1, reason: LOOKUP },
  {
    file: "server/modules/plugin-config/RouterDispatch.ts",
    rule: "read",
    hits: 1,
    reason: "the router clash is checked against every collection slug, managed or not",
  },
  {
    file: "server/modules/plugin-config/PluginConfigBuilder.ts",
    rule: "read",
    hits: 1,
    reason: CLASH,
  },
  { file: "server/modules/runs/RunRecord.wiring.ts", rule: "read", hits: 1, reason: CLASH },
  { file: "server/modules/provenance/Provenance.wiring.ts", rule: "read", hits: 1, reason: CLASH },
  { file: "server/modules/runs/RunRecord.collection.ts", rule: "read", hits: 3, reason: ADDS_OWN },
  {
    file: "server/modules/provenance/Provenance.collection.ts",
    rule: "read",
    hits: 3,
    reason: ADDS_OWN,
  },
  { file: "server/modules/runs/RunRecordCleanup.hook.ts", rule: "read", hits: 1, reason: CLEANUP },
  {
    file: "server/modules/provenance/ProvenanceCleanup.hook.ts",
    rule: "read",
    hits: 1,
    reason: CLEANUP,
  },
  {
    file: "server/modules/plugin-config/setUpModule.ts",
    rule: "read",
    hits: 1,
    reason: COLLECTION_SLUGS,
  },
  {
    file: "server/modules/plugin-config/moduleContextFor.ts",
    rule: "read",
    hits: 1,
    reason: COLLECTION_SLUGS,
  },
  {
    file: "composition/modules/documentTranslation.ts",
    rule: "read",
    hits: 1,
    reason:
      "hands the collection slugs to routes that are collection-only until the global routes exist",
  },
  {
    file: "server/modules/provenance/Provenance.module.ts",
    rule: "read",
    hits: 1,
    reason: "hands the collection slugs to the staleness routes and to the delete cleanup",
  },
  {
    file: "plugin.ts",
    rule: "read",
    hits: 1,
    reason: "passes the collection slugs to the run record's delete cleanup",
  },
  {
    file: "server/modules/auto-translate/AutoTranslate.wiring.ts",
    rule: "read",
    hits: 1,
    reason:
      "keeps the policies of managed collections; the global injector replaces this in item 8",
  },
  { file: "plugin.ts", rule: "skips-globals", hits: 2, reason: COLLECTIONS_ONLY_UNTIL, item: 6 },
  {
    file: "server/modules/plugin-config/applyComponents.ts",
    rule: "skips-globals",
    hits: 1,
    reason:
      "slots and list columns are placed on collections; the slot opt-in for globals is item 7",
    item: 7,
  },
  {
    file: "server/modules/auto-translate/AutoTranslateEnqueue.hook.ts",
    rule: "skips-globals",
    hits: 1,
    reason: "injects the collection afterChange hook; the global hook and injector are item 8",
    item: 8,
  },
];
