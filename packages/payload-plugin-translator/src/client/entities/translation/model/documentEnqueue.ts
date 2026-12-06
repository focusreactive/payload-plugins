import type { EnqueueDocumentRequest } from "../../../../types/wire/ActionBodies.js";
import type { LocaleCode } from "../../../../types/wire/primitives.js";
import type { DocumentAddress } from "./TranslationRepository.js";
import type { TranslationScope } from "./DocumentEnqueue.types.js";

type DocumentEnqueue = {
  document: DocumentAddress;
  targets: readonly LocaleCode[];
  scope: TranslationScope;
};

function scopeMembers(
  scope: TranslationScope
): Pick<EnqueueDocumentRequest, "filters" | "rebuild" | "unlinked_list_answers"> {
  if (scope.kind === "leaves") {
    const filters = [{ kind: "leaves" as const, addresses: [...scope.addresses] }];
    if (Object.keys(scope.answers).length === 0) return { filters };
    return { filters, unlinked_list_answers: { ...scope.answers } };
  }
  if (scope.kind === "behind") return { filters: [{ kind: "rule", name: "stale" }] };
  if (scope.kind === "anew") return { rebuild: true };
  return {};
}

export function documentEnqueue({
  document,
  targets,
  scope,
}: DocumentEnqueue): Omit<EnqueueDocumentRequest, "publish_on_translation"> {
  return {
    target_lng: [...targets],
    collection_slug: document.collection,
    collection_id: [document.id],
    ...scopeMembers(scope),
  };
}
