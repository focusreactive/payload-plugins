import type { LocaleCode } from "../../../../types/wire/primitives";
import { type DocumentAddress, useDismissStaleness } from "../../../entities/translation/index";
import { useActionError } from "../../../shared/lib/utils/react/useActionError";

export function useLocaleCommands(document: DocumentAddress, locale: LocaleCode) {
  const dismiss = useDismissStaleness();
  const { error, run } = useActionError();

  return {
    error,
    pending: dismiss.isPending,
    keep: () => run(() => dismiss.mutateAsync({ document, target_lng: locale })),
  };
}
