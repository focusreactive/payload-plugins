import type { ReadableDocument } from "../ReadableDocument.types.js";

declare function handlerTakingAReadableDocument(readable: ReadableDocument): void;

handlerTakingAReadableDocument(
  // @ts-expect-error a literal is not a proof that the caller's read passed
  { address: { kind: "global", global: "header" }, content: {} }
);
