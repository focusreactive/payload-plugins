import type { CollectionSlug, DocumentId } from "../../../../types/wire/primitives.js";

export type CollectionAddress = { kind: "collection"; collection: CollectionSlug; id: DocumentId };

export type GlobalAddress = { kind: "global"; global: string };

export type DocumentAddress = CollectionAddress | GlobalAddress;
