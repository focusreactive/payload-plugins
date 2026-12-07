import type { LocaleCode } from "../../../../types/wire/primitives.js";
import {
  type DocumentAddress,
  documentEnqueue,
  useDismissStaleness,
  useQueueDocumentTranslation,
} from "../../../entities/translation/index.js";
import { useActionError } from "../../../shared/lib/utils/react/useActionError.js";

export function useLocaleCommands(document: DocumentAddress, locale: LocaleCode) {
  const queue = useQueueDocumentTranslation();
  const dismiss = useDismissStaleness();
  const { error, run } = useActionError();

  return {
    error,
    pending: queue.isPending || dismiss.isPending,
    rebuild: () =>
      run(() =>
        queue.mutateAsync(documentEnqueue({ document, targets: [locale], scope: { kind: "anew" } }))
      ),
    keep: () => run(() => dismiss.mutateAsync({ ...document, target_lng: locale })),
  };
}
