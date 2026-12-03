"use server";

import config from "@payload-config";
import { action } from "@focus-reactive/payload-plugin-guard";
import { headers } from "next/headers";
import type { ComponentProps, ReactElement } from "react";

import { accessPolicy } from "@/access.policy";
import { isProseVariant } from "@/components/richText/proseVariants";
import { getUnsavedRichText } from "@/dal";
import { ALL_LOCALES } from "@/lib/config/i18n";
import type { Locale } from "@/lib/types";

import { RichTextBody, type RichTextRenderOptions } from "./Body";

const MAX_CLASS_NAME_LENGTH = 500;
// Next refuses a Server Action body over 1 MB (serverActions.bodySizeLimit), so nothing larger arrives.
const MAX_INPUT_BYTES = 1024 * 1024;

const isLocale = (value: unknown): value is Locale =>
  typeof value === "string" && ALL_LOCALES.includes(value as Locale);

const optionsOf = (raw: unknown): RichTextRenderOptions => {
  const { className, locale, variant } = (raw ?? {}) as Record<string, unknown>;
  if (!isLocale(locale)) throw new TypeError("Unknown locale");
  if (variant !== undefined && !isProseVariant(variant)) throw new TypeError("Unknown variant");
  if (
    className !== undefined &&
    (typeof className !== "string" || className.length > MAX_CLASS_NAME_LENGTH)
  ) {
    throw new TypeError("Invalid class name");
  }
  return { className, locale, variant };
};

export const renderUnsavedRichText = action({
  config,
  headers,
  name: "renderUnsavedRichText",
  kind: "panel",
  gate: accessPolicy.plugins["visual-editing"].preview,
  maxInputBytes: MAX_INPUT_BYTES,
  input: (raw) => {
    const { options, request } = (raw ?? {}) as Record<string, unknown>;
    return { options: optionsOf(options), request };
  },
  // JSX.Element carries `any` props, which the guard's return-type check reads as possibly branded.
  handler: async ({ input }): Promise<ReactElement<ComponentProps<typeof RichTextBody>> | null> => {
    const content = await getUnsavedRichText(input.request);
    return content && <RichTextBody content={content} {...input.options} />;
  },
});
