import type { ManagedDocument } from "../../shared/payload/ManagedDocuments.types.js";
import type { AutoTranslateManagedEntry } from "./AutoTranslate.shapes.js";

type Marked = { __translatorAutoTranslate?: boolean; __translatorAutoTranslateKind?: string };

export function markAsAutoTranslate<Hook extends object>(
  hook: Hook,
  kind: ManagedDocument["kind"]
): Hook {
  Object.assign(hook, { __translatorAutoTranslate: true, __translatorAutoTranslateKind: kind });
  return hook;
}

export function injectOnce<Hook extends (args: never) => unknown>(
  documents: readonly { readonly config: AutoTranslateManagedEntry }[],
  hook: Hook
): void {
  const { __translatorAutoTranslateKind: kind } = hook as Marked;
  for (const { config } of documents) {
    const existing = config.hooks?.afterChange ?? [];
    const alreadyInjected = existing.some((one) => {
      const marked = one as Marked;
      return (
        marked.__translatorAutoTranslate === true && marked.__translatorAutoTranslateKind === kind
      );
    });
    if (alreadyInjected) continue;
    config.hooks = { ...config.hooks, afterChange: [...existing, hook] };
  }
}
