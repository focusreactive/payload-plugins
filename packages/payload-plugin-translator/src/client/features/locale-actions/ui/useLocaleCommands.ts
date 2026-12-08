import type { LocaleCode } from "../../../../types/wire/primitives.js";
import { type DocumentAddress, useDismissStaleness } from "../../../entities/translation/index.js";
import { useActionError } from "../../../shared/lib/utils/react/useActionError.js";

export function useLocaleCommands(document: DocumentAddress, locale: LocaleCode) {
  const dismiss = useDismissStaleness();
  const { error, run } = useActionError();

  return {
    error,
    pending: dismiss.isPending,
    keep: () => run(() => dismiss.mutateAsync({ ...document, target_lng: locale })),
  };
}
