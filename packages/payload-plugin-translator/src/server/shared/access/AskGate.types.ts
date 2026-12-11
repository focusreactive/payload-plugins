export type GateVerdict =
  | { readonly kind: "granted" }
  | { readonly kind: "refused" }
  | { readonly kind: "threw"; readonly cause: unknown }
  | { readonly kind: "navigationSignal"; readonly cause: unknown };
