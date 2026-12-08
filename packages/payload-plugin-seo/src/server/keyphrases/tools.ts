import { fenceUntrusted, GuardError, UNTRUSTED_NOTICE } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";
import { z } from "zod";
import { MAX_KEYPHRASE_LENGTH } from "../../constants";
import type { SeoPluginOptions } from "../../types/config";
import { readObject } from "../http";
import {
  collectionParameter,
  docIdParameter,
  keyphrasesParameter,
  localeParameter,
} from "../mcp/parameters";
import {
  findKeyphraseUsage,
  type KeyphraseContext,
  readKeyphraseWrite,
  readKeyphrases,
  storeKeyphrases,
} from "./endpoints";
import type { KeyphraseScope, SeoGuard } from "./types";
import type { Caller } from "@focus-reactive/payload-plugin-guard";

export function registerKeyphraseTools(
  guard: SeoGuard,
  scope: KeyphraseScope,
  access: SeoPluginOptions["access"]
): void {
  const docParameters = {
    collection: collectionParameter(scope.collections),
    docId: docIdParameter,
    locale: localeParameter,
  };
  const contextOf = (req: PayloadRequest, caller: Caller): KeyphraseContext => ({
    req,
    caller,
    guard,
    scope,
    system: (reason) => guard.system(req, reason),
  });

  guard.tool({
    name: "getKeyphrases",
    capability: "viewKeyphrases",
    description:
      "Reads the focus keyphrases stored for a document, and whether the caller may change them. Read the seo skill first.",
    parameters: docParameters,
    input: readObject,
    handler: async ({ input, caller, req }) => {
      const answer = await readKeyphrases(contextOf(req, caller), input, access);

      return {
        ...answer,
        keyphrases: answer.keyphrases.map(({ text, synonyms }) => ({
          text: fenceUntrusted(text),
          synonyms: synonyms.map((synonym) => fenceUntrusted(synonym)),
        })),
        untrustedText: UNTRUSTED_NOTICE,
      };
    },
  });

  guard.tool({
    name: "setKeyphrases",
    capability: "editKeyphrases",
    description:
      "Replaces the focus keyphrases of a document: the first is the main one, the others are related. An empty list clears them. Read the seo skill first.",
    parameters: { ...docParameters, keyphrases: keyphrasesParameter },
    input: readKeyphraseWrite,
    handler: async ({ input, caller, req }) => {
      const result = await storeKeyphrases(contextOf(req, caller), input);
      if ("conflict" in result) {
        throw new GuardError(409, "Keyphrases are already stored for this document");
      }

      return result;
    },
  });

  guard.tool({
    name: "getKeyphraseUsage",
    capability: "viewKeyphrases",
    description:
      "Lists the other documents, in the same locale, that already use a keyphrase. Read the seo skill first.",
    parameters: { ...docParameters, phrase: z.string().min(1).max(MAX_KEYPHRASE_LENGTH) },
    input: readObject,
    handler: async ({ input, caller, req }) => {
      const { docs } = await findKeyphraseUsage(contextOf(req, caller), input);

      return {
        docs: docs.map((doc) => ({ ...doc, title: fenceUntrusted(doc.title) })),
        untrustedText: UNTRUSTED_NOTICE,
      };
    },
  });
}
