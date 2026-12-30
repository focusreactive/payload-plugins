import { randomUUID } from "node:crypto";

export const variantSlugOf = (originalSlug: unknown) =>
  `${String(originalSlug)}--${randomUUID().slice(0, 6)}`;
