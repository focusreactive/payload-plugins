import type { Route } from "./Route.types.js";

export type OwnedRoute = Route & {
  readonly owner: { readonly module: string; readonly builtIn: boolean };
};

export type DispatchClash = {
  readonly firstSegment: string;
  readonly routes: readonly Route[];
  readonly modules: readonly string[];
  readonly fix: { readonly kind: "module"; readonly name: string } | { readonly kind: "basePath" };
};
