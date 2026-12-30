import type { InheritableFieldPath } from "../../src/types/config";

interface Product {
  id: number;
  title: string;
  price?: number | null;
  category?: (number | null) | Category;
  target?: { relationTo: "categories"; value: number | Category } | null;
  meta?: { canonical?: string | null; image?: { alt?: string | null } };
  tiers?: { name?: string | null; id?: string | null }[] | null;
  data?: { [k: string]: unknown } | unknown[] | string | number | boolean | null;
  body?: { root: { type: string }; [k: string]: unknown } | null;
  _abVariantOf?: (number | null) | Product;
  _status?: ("draft" | "published") | null;
  updatedAt: string;
  createdAt: string;
}

interface Category {
  id: number;
  name: string;
  parent?: (number | null) | Category;
}

type Equal<A, B> =
  (<X>() => X extends A ? 1 : 2) extends <X>() => X extends B ? 1 : 2 ? true : false;

export const paths: Equal<
  InheritableFieldPath<Product>,
  | "title"
  | "price"
  | "category"
  | "target"
  | "meta"
  | "meta.canonical"
  | "meta.image"
  | "meta.image.alt"
  | "tiers"
  | "data"
  | "body"
> = true;

export const withoutGeneratedTypes: Equal<
  InheritableFieldPath<{ [key: string]: unknown; id: number }>,
  string
> = true;
