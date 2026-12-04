import {
  type TranslationScope,
  documentEnqueue,
  useQueueDocumentTranslation,
} from "../../../entities/translation/index.js";
import { useActionError } from "../../../shared/lib/utils/react/useActionError.js";
import type { Common } from "./TranslateFields.types.js";

export function useTranslate({ document, locale }: Common) {
  const queue = useQueueDocumentTranslation();
  const { error, run } = useActionError();
  const translate = (scope: TranslationScope) => {
    return run(() => queue.mutateAsync(documentEnqueue({ document, targets: [locale], scope })));
  };
  return { translate, error, pending: queue.isPending };
}
