import { type Caller, GuardError } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";
import { DEFAULT_LOCALES, PLUGIN_NAME } from "../../constants";
import {
  GENERATE_PATH,
  MAX_GENERATE_LENGTH,
  MAX_GENERATE_REQUEST_BYTES,
} from "../../constants/generation";
import { readDocId } from "../../keyphrases/docTarget";
import type { LengthUnit } from "../../measure/measure";
import type { SeoPluginOptions } from "../../types/config";
import { invalidRequest, readObject } from "../http";
import type { SeoGuard } from "../keyphrases/types";
import { generateForField } from "./generateForField";
import type { SeoFieldKind } from "./prompts";
import { takeGenerationSlot } from "./throttle";

const isKind = (value: unknown): value is SeoFieldKind =>
  value === "title" || value === "description";

const isUnit = (value: unknown): value is LengthUnit => value === "px" || value === "char";

const isLength = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_GENERATE_LENGTH;

function readRange(raw: unknown) {
  const { min, max, unit } = readObject(raw);
  if (!(isLength(min) && isLength(max) && min <= max && isUnit(unit))) {
    return invalidRequest();
  }

  return { min, max, unit };
}

function readOptionalId(value: unknown): string | undefined {
  return value === undefined || value === null ? undefined : (readDocId(value) ?? invalidRequest());
}

function readGenerateInput(raw: unknown, guard: SeoGuard) {
  const body = readObject(raw);
  const { kind, contentHtml, locale } = body;
  if (!(isKind(kind) && typeof contentHtml === "string")) return invalidRequest();
  if (!(locale === undefined || typeof locale === "string")) return invalidRequest();

  return {
    kind,
    contentHtml,
    locale,
    collection: guard.slug(body.collection),
    id: readOptionalId(body.id),
    range: readRange(body.range),
  };
}

function allowedLocales(req: PayloadRequest, options: SeoPluginOptions): readonly string[] {
  return req.payload.config.localization
    ? req.payload.config.localization.localeCodes
    : (options.supportedLocales ?? DEFAULT_LOCALES);
}

function mayWriteDoc(caller: Caller, { collection, id }: { collection: string; id?: string }) {
  return id === undefined
    ? caller.can("create", { collection })
    : caller.can("update", { collection, id });
}

export function registerGenerateEndpoint(
  guard: SeoGuard,
  options: SeoPluginOptions,
  apiKey: string
): void {
  guard.endpoint({
    kind: "panel",
    capability: "generate",
    method: "post",
    path: GENERATE_PATH,
    maxBodyBytes: MAX_GENERATE_REQUEST_BYTES,
    input: (raw) => readGenerateInput(raw, guard),
    handler: async ({ input, req, caller, principal }) => {
      if (input.locale !== undefined && !allowedLocales(req, options).includes(input.locale)) {
        return invalidRequest();
      }
      if (!(await mayWriteDoc(caller, input))) throw new GuardError(403, "Forbidden");
      if (!takeGenerationSlot(principal.user)) {
        throw new GuardError(429, "Too many generation requests; try again in a minute");
      }

      try {
        return {
          text: await generateForField({ ...input, config: options.generation ?? {}, apiKey }),
        };
      } catch (err) {
        req.payload.logger.error(`[${PLUGIN_NAME}] generation failed: ${(err as Error).message}`);
        throw new GuardError(502, "Generation failed");
      }
    },
  });
}
