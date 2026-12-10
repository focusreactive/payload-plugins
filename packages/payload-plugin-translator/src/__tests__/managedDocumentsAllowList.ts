import type { Hit } from "./scanManagedDocumentReads.js";

export type Allowed = {
  readonly file: string;
  readonly rule: Hit["rule"];
  readonly hits: number;
  readonly reason: string;
  readonly item?: 8;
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

const MEMBERSHIP = "asks whether one slug is a managed document of its kind; it enumerates nothing";
const COLLECTION_ONLY_ROUTES =
  "the bulk, list and cancel-many routes serve collections only, so they take the collection slugs";

export const ALLOWED: readonly Allowed[] = [
  {
    file: "server/features/_lib/isDocumentAvailable.ts",
    rule: "read",
    hits: 2,
    reason: MEMBERSHIP,
  },
  {
    file: "server/features/_lib/routesFor.ts",
    rule: "read",
    hits: 1,
    reason:
      "registers the global routes only when the project lists a global; it enumerates nothing",
  },
  {
    file: "server/features/cancel/handler.ts",
    rule: "read",
    hits: 1,
    reason: COLLECTION_ONLY_ROUTES,
  },
  {
    file: "server/features/createTranslationRoutes.ts",
    rule: "read",
    hits: 1,
    reason: COLLECTION_ONLY_ROUTES,
  },
  {
    file: "server/features/enqueue-translation/subject.ts",
    rule: "read",
    hits: 1,
    reason: COLLECTION_ONLY_ROUTES,
  },
  {
    file: "server/shared/payload/managedDocuments.ts",
    rule: "read",
    hits: 6,
    reason: ENUMERATES_BOTH,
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
    file: "server/modules/provenance/Provenance.module.ts",
    rule: "read",
    hits: 1,
    reason: "hands the collection slugs to the staleness routes and to the delete cleanup",
  },
  {
    file: "plugin.ts",
    rule: "read",
    hits: 3,
    reason:
      "the collection slugs go to the run record's delete cleanup, the reserved-slug refusal, which checks every listed collection, and auto-translate, which serves collections until item 8",
    item: 8,
  },
  {
    file: "server/modules/auto-translate/AutoTranslate.wiring.ts",
    rule: "read",
    hits: 1,
    reason:
      "keeps the policies of managed collections; the global injector replaces this in item 8",
  },
  {
    file: "server/modules/auto-translate/AutoTranslateEnqueue.hook.ts",
    rule: "skips-globals",
    hits: 1,
    reason: "injects the collection afterChange hook; the global hook and injector are item 8",
    item: 8,
  },
];
