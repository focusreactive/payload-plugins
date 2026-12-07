import type { LocaleCode } from "../../../../types/wire/primitives.js";
import {
  type DocumentAddress,
  type TranslationScope,
  documentEnqueue,
  useCancelDocumentTranslation,
  useDismissStaleness,
  useQueueDocumentTranslation,
  useRunDocumentTranslation,
} from "../../../entities/translation/index.js";
import { useActionError } from "../../../shared/lib/utils/react/useActionError.js";

export function useLocaleCommands(document: DocumentAddress, locale: LocaleCode) {
  const queue = useQueueDocumentTranslation();
  const runNow = useRunDocumentTranslation();
  const cancel = useCancelDocumentTranslation();
  const dismiss = useDismissStaleness();
  const { error, run } = useActionError();

  return {
    error,
    pending: queue.isPending || runNow.isPending || cancel.isPending || dismiss.isPending,
    translate: (scope: TranslationScope) =>
      run(() => queue.mutateAsync(documentEnqueue({ document, targets: [locale], scope }))),
    runNow: () => run(() => runNow.mutateAsync({ document })),
    cancel: () => run(() => cancel.mutateAsync({ document })),
    keep: () => run(() => dismiss.mutateAsync({ ...document, target_lng: locale })),
  };
}
