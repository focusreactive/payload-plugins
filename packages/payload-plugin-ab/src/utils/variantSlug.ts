import { createHash, randomUUID } from "node:crypto";

/** The same page and variant always give the same slug, so visitors keep their variant when an old version is restored; a variant that is not saved yet gets a random one. */
export const variantSlugOf = (originalSlug: unknown, variantId?: number | string) => {
  const suffix =
    variantId === undefined
      ? randomUUID().slice(0, 6)
      : createHash("sha256").update(String(variantId)).digest("hex").slice(0, 6);
  return `${String(originalSlug)}--${suffix}`;
};

/** Payload names a copy "<slug> - Copy" when the field is unique or required. */
export const isSlugOfOriginal = (slug: unknown, originalSlug: unknown) =>
  slug === originalSlug || slug === `${String(originalSlug)} - Copy`;
