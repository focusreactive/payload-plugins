import type { ManagedSlice } from "./ManagedDocument.shapes.js";

export type ManagedDocuments = {
  readonly collections: ReadonlySet<string>;
  readonly globals: ReadonlySet<string>;
};

export type ManagedDocument<
  Collection extends ManagedSlice = ManagedSlice,
  Global extends ManagedSlice = ManagedSlice,
> =
  | { readonly kind: "collection"; readonly slug: string; readonly config: Collection }
  | { readonly kind: "global"; readonly slug: string; readonly config: Global };

export type ManagedSource<
  Collection extends ManagedSlice = ManagedSlice,
  Global extends ManagedSlice = ManagedSlice,
> = {
  readonly collections?: readonly Collection[];
  readonly globals?: readonly Global[];
};
