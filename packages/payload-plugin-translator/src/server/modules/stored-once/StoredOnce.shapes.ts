import type { BlockLike, FieldLike } from "../../../core/kernel/field-traversal/index.js";

export type SanitizedPayload = {
  config: {
    collections: readonly { slug: string; fields: FieldLike[] }[];
    globals?: readonly { slug: string; fields: FieldLike[] }[];
    blocks?: readonly BlockLike[];
  };
  logger: {
    warn(message: string): void;
    error(details: Record<string, unknown>): void;
  };
};
