import type { ReadableDocument } from "../ReadableDocument.types.js";

declare function handlerTakingAReadableDocument(readable: ReadableDocument): void;

handlerTakingAReadableDocument(
  // @ts-expect-error a literal is not a proof that the caller's read passed
  { address: { kind: "global", global: "header" }, content: {} }
);

declare const status: import("../../get-document-status/handler.js").GetDocumentStatusHandler;
declare const stale: import("../../staleness/getDocumentStaleness.handler.js").GetDocumentStalenessHandler;
declare const run: import("../../run-translation/handler.js").RunTranslationHandler;
declare const request: import("payload").PayloadRequest;

const literal = { address: { kind: "global", global: "header" }, content: {} } as const;

// @ts-expect-error the status answer takes the proof of a read, not a literal
void status["statusOf"](request, literal);

// @ts-expect-error the staleness answer takes the proof of a read, not a literal
void stale["stalenessOf"](request, literal, "en");

// @ts-expect-error the run answer takes the proof of a read, not a literal
void run["startNewestRun"](request, literal);
