import type {
  EnqueueDocumentRequest,
  LocaleScopeBody,
} from "../../../../types/wire/ActionBodies.js";
import type { LocaleCode } from "../../../../types/wire/primitives.js";
import type { DocumentAddress } from "./TranslationRepository.js";
import type { TranslationScope } from "./DocumentEnqueue.types.js";
import type { RunScope } from "./RunPlan.types.js";

type EnqueueBody = Omit<EnqueueDocumentRequest, "publish_on_translation">;

type DocumentEnqueue = {
  document: DocumentAddress;
  targets: readonly LocaleCode[];
  scope: TranslationScope;
};

type DocumentRunEnqueue = {
  document: DocumentAddress;
  scopes: readonly (readonly [LocaleCode, RunScope])[];
};

function filtersOf(scope: RunScope): LocaleScopeBody["filters"] {
  if (scope.kind === "leaves") return [{ kind: "leaves", addresses: [...scope.addresses] }];
  if (scope.kind === "behind") return [{ kind: "rule", name: "stale" }];
  return undefined;
}

function localeScopeOf(scope: RunScope): LocaleScopeBody {
  const filters = filtersOf(scope);
  const answers = Object.keys(scope.answers).length > 0 ? { ...scope.answers } : undefined;
  return {
    ...(filters && { filters }),
    ...(answers && { unlinked_list_answers: answers }),
  };
}

function addressOf(document: DocumentAddress, targets: readonly LocaleCode[]): EnqueueBody {
  return {
    target_lng: [...targets],
    collection_slug: document.collection,
    collection_id: [document.id],
  };
}

export function documentEnqueue({ document, targets, scope }: DocumentEnqueue): EnqueueBody {
  const members = scope.kind === "anew" ? { rebuild: true } : localeScopeOf(scope);
  return { ...addressOf(document, targets), ...members };
}

export function documentRunEnqueue({ document, scopes }: DocumentRunEnqueue): EnqueueBody {
  return {
    ...addressOf(
      document,
      scopes.map(([locale]) => locale)
    ),
    locale_scopes: Object.fromEntries(
      scopes.map(([locale, scope]) => [locale, localeScopeOf(scope)])
    ),
  };
}
