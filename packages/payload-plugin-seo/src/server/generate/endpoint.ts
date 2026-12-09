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

export function readGenerateTarget(body: Record<string, unknown>, guard: SeoGuard) {
  const { kind, locale } = body;
  if (!isKind(kind)) return invalidRequest();
  if (!(locale === undefined || typeof locale === "string")) return invalidRequest();

  return {
    kind,
    locale,
    collection: guard.slug(body.collection),
    id: readOptionalId(body.id),
  };
}

export type GenerateTarget = ReturnType<typeof readGenerateTarget>;

function readGenerateInput(raw: unknown, guard: SeoGuard) {
  const body = readObject(raw);
  if (typeof body.contentHtml !== "string") return invalidRequest();

  return {
    ...readGenerateTarget(body, guard),
    contentHtml: body.contentHtml,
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

export interface GenerationContext {
  req: PayloadRequest;
  caller: Caller;
  options: SeoPluginOptions;
  apiKey: string;
}

export async function authorizeGeneration(
  { req, caller, options }: GenerationContext,
  target: GenerateTarget
): Promise<void> {
  if (target.locale !== undefined && !allowedLocales(req, options).includes(target.locale)) {
    return invalidRequest();
  }
  if (!(await mayWriteDoc(caller, target))) throw new GuardError(403, "Forbidden");
}

export async function generateText(
  { req, options, apiKey }: GenerationContext,
  input: GenerateTarget & { contentHtml: string; range: ReturnType<typeof readRange> }
): Promise<{ text: string }> {
  if (!(req.user && takeGenerationSlot(req.user))) {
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
    handler: async ({ input, req, caller }) => {
      const context = { req, caller, options, apiKey };
      await authorizeGeneration(context, input);

      return generateText(context, input);
    },
  });
}
