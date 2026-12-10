import type { z } from "zod";
import { describe, expect, expectTypeOf, it } from "vitest";

import type { CancelInputSchema } from "../../../server/features/cancel/model.js";
import type {
  EnqueueAssignmentOutput,
  EnqueueDocumentInputSchema,
  EnqueueGlobalInputSchema,
  EnqueueListInputSchema,
} from "../../../server/features/enqueue-translation/model.js";
import type {
  DismissGlobalStalenessInputSchema,
  DismissStalenessInputSchema,
} from "../../../server/features/staleness/model.js";
import type {
  FieldTranslationGlobalInputSchema,
  FieldTranslationInputSchema,
} from "../../../server/features/translate-field/model.js";
import type { UnlinkedListsAnswerSchema } from "../../../core/domain/row-pairing/listPolicy.js";
import type { UnlinkedListsAnswer } from "../../../core/domain/row-pairing/ListPolicy.types.js";
import type { DocumentId } from "../primitives.js";
import { ENDPOINTS } from "../endpoints.js";
import type {
  CancelGlobalResponse,
  CancelRequest,
  CancelResponse,
  DismissGlobalStalenessRequest,
  DismissStalenessRequest,
  EnqueueGlobalRequest,
  EnqueueGlobalResponse,
  EnqueueResponse,
  EnqueueAssignmentBody,
  EnqueueDocumentRequest,
  EnqueueListRequest,
  RuleFilterBody,
  TranslationFilterBody,
  FieldToTranslate,
  FieldTranslationRequest,
} from "../ActionBodies.js";

describe("the action bodies the admin sends are the ones the routes accept", () => {
  it("enqueue", () => {
    expectTypeOf<EnqueueDocumentRequest>().toExtend<z.input<typeof EnqueueDocumentInputSchema>>();
  });

  it("enqueue-list", () => {
    expectTypeOf<EnqueueListRequest>().toExtend<z.input<typeof EnqueueListInputSchema>>();
  });

  it("cancel", () => {
    expectTypeOf<CancelRequest>().toExtend<z.input<typeof CancelInputSchema>>();
  });

  it("dismiss", () => {
    expectTypeOf<DismissStalenessRequest>().toExtend<z.input<typeof DismissStalenessInputSchema>>();
  });

  it("field", () => {
    expectTypeOf<FieldTranslationRequest>().toExtend<z.input<typeof FieldTranslationInputSchema>>();
  });

  it("a global's field request is the collection's without the document it names", () => {
    expectTypeOf<FieldToTranslate>().toEqualTypeOf<
      Omit<FieldTranslationRequest, "collection_slug" | "doc_id">
    >();
    expectTypeOf<FieldToTranslate>().toExtend<z.input<typeof FieldTranslationGlobalInputSchema>>();
    expectTypeOf<FieldToTranslate>().not.toHaveProperty("collection_slug");
    expectTypeOf<FieldToTranslate>().not.toHaveProperty("doc_id");
  });

  it("a leaf address is not something a list of documents can be narrowed by", () => {
    expectTypeOf<TranslationFilterBody>().not.toExtend<RuleFilterBody>();
    expectTypeOf<NonNullable<EnqueueListRequest["filters"]>[number]>().toExtend<RuleFilterBody>();
    expectTypeOf<
      NonNullable<EnqueueDocumentRequest["filters"]>[number]
    >().toExtend<TranslationFilterBody>();
  });

  it("the single-document route takes one document, and the list route takes one or more", () => {
    expectTypeOf<EnqueueDocumentRequest["collection_id"]>().toEqualTypeOf<[DocumentId]>();
    expectTypeOf<[DocumentId, DocumentId]>().not.toExtend<
      EnqueueDocumentRequest["collection_id"]
    >();
    expectTypeOf<[DocumentId, DocumentId]>().toExtend<EnqueueListRequest["collection_id"]>();
  });

  it("an enqueue assignment reads back as the route writes it", () => {
    expectTypeOf<EnqueueAssignmentOutput>().toExtend<EnqueueAssignmentBody>();
  });

  it("the answers for lists that don't match are spelled the same in the wire, the schema and the policy", () => {
    type OnTheWire = NonNullable<EnqueueListRequest["unlinked_lists"]>;

    expectTypeOf<OnTheWire>().toEqualTypeOf<z.infer<typeof UnlinkedListsAnswerSchema>>();
    expectTypeOf<OnTheWire>().toEqualTypeOf<UnlinkedListsAnswer>();
    expectTypeOf<"replace">().toExtend<OnTheWire>();
  });

  it("enqueue on a global", () => {
    expectTypeOf<EnqueueGlobalRequest>().toExtend<z.input<typeof EnqueueGlobalInputSchema>>();
  });

  it("dismiss on a global", () => {
    expectTypeOf<DismissGlobalStalenessRequest>().toExtend<
      z.input<typeof DismissGlobalStalenessInputSchema>
    >();
  });

  it("a global body is the collection body without the collection's address, with no field written twice", () => {
    expectTypeOf<EnqueueGlobalRequest>().toEqualTypeOf<
      Omit<EnqueueDocumentRequest, "collection_slug" | "collection_id">
    >();
    expectTypeOf<DismissGlobalStalenessRequest>().toEqualTypeOf<
      Omit<DismissStalenessRequest, "collection_slug" | "collection_id">
    >();
    expectTypeOf<EnqueueGlobalRequest>().not.toHaveProperty("collection_slug");
    expectTypeOf<EnqueueGlobalRequest>().not.toHaveProperty("collection_id");
  });

  it("a global's answers say whether, where a collection's name which", () => {
    expectTypeOf<EnqueueGlobalResponse["refused"]>().toEqualTypeOf<true | undefined>();
    expectTypeOf<EnqueueGlobalResponse["busy"]>().toEqualTypeOf<true | undefined>();
    expectTypeOf<EnqueueResponse["refused"]>().toEqualTypeOf<readonly DocumentId[] | undefined>();
    expectTypeOf<CancelGlobalResponse>().toEqualTypeOf<{ refused: boolean }>();
    expectTypeOf<CancelResponse>().toEqualTypeOf<{ refused: readonly DocumentId[] }>();
  });
});

describe("the paths of the global endpoints", () => {
  const GLOBAL = [
    ["globalTranslateField", "post", "/global/:global_slug/field"],
    ["globalDocumentState", "get", "/global/:global_slug/document-state"],
    ["globalRunNow", "post", "/global/:global_slug/run"],
    ["globalEnqueue", "post", "/global/:global_slug/enqueue"],
    ["globalCancel", "delete", "/global/:global_slug/cancel"],
    ["globalDismissStaleness", "post", "/global/:global_slug/stale/dismiss"],
  ] as const;

  it.each(GLOBAL)("%s is %s %s", (name, method, path) => {
    expect(ENDPOINTS[name]).toEqual({ method, path });
  });
});
