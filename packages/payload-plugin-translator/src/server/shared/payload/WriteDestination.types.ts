type LayerWrite =
  | { readonly draft: true; readonly autosave: boolean }
  | { readonly autosave: false };

export type WriteDestination =
  | ({
      readonly locale: string;
      readonly fallbackLocale: string;
      readonly publishSpecificLocale?: never;
    } & LayerWrite)
  | {
      readonly locale: string;
      readonly publishSpecificLocale: string;
      readonly fallbackLocale?: never;
      readonly draft?: never;
      readonly autosave?: never;
    };
