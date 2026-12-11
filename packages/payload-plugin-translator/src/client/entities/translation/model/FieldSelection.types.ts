import type { LeafAddress } from "../../../../types/wire/primitives.js";

export type FieldSelection = ReadonlySet<LeafAddress>;

export type CheckState = "checked" | "unchecked" | "mixed";
