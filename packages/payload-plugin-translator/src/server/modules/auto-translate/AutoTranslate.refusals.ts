import { Locales } from "../../../core/domain/locales/index.js";
import { TranslatorConfigError } from "../../../core/errors/index.js";

import type { AutoTranslateDocument } from "./AutoTranslate.shapes.js";
import {
  filterPolicyToKnownLocales,
  type NormalizedAutoTranslatePolicy,
} from "./AutoTranslate.policy.js";

type Filtered = ReturnType<typeof filterPolicyToKnownLocales>;

const labelOf = ({ kind, slug }: AutoTranslateDocument): string => {
  return kind === "global" ? `global "${slug}"` : `"${slug}"`;
};

const asList = (locales: readonly string[]): string => {
  return locales.length > 0 ? locales.join(", ") : "none";
};

function warnAboutDroppedLocales(
  document: AutoTranslateDocument,
  filtered: Filtered,
  knownLocales: Set<string>,
  original: string
): void {
  const label = labelOf(document);
  if (filtered.droppedTargets.length > 0) {
    console.warn(
      `[payload-plugin-translator] auto-translate on ${label}: ignoring unknown target locale(s) ${filtered.droppedTargets.join(", ")} (configured locales: ${[...knownLocales].join(", ")}).`
    );
  }
  if (filtered.droppedOriginal) {
    console.warn(
      `[payload-plugin-translator] auto-translate on ${label}: "${original}" is listed as a target but is the original locale (localization.defaultLocale), so it is skipped. If this list was written for a former original, check that it no longer names a locale whose text was written by hand.`
    );
  }
}

/**
 * Refused, not ignored: a translation is measured against the text it was made from, so a second
 * source makes two locales read each other as behind forever, and ignoring it would translate
 * from a locale the host did not name.
 * See docs/DEPRECATIONS.md#auto-translate-source-locale-removed
 */
export function refuseAnotherSource(
  documents: readonly AutoTranslateDocument[],
  original: string | undefined
): void {
  if (original === undefined) return;
  for (const document of documents) {
    if (!document.rule || !("sourceLocale" in document.rule)) continue;
    const written = document.rule.sourceLocale;
    if (written === undefined) continue;
    const label = labelOf(document);
    if (written === original) {
      console.warn(
        `[payload-plugin-translator] auto-translate on ${label}: \`sourceLocale\` is no longer needed — auto-translate always translates from the original locale (localization.defaultLocale). Remove it.`
      );
      continue;
    }
    throw new TranslatorConfigError(
      `[payload-plugin-translator] auto-translate on ${label} names \`sourceLocale: "${String(written)}"\`, but translations are made from the original locale "${original}" (localization.defaultLocale) only. Remove \`sourceLocale\`, or make "${String(written)}" the project's default locale.`
    );
  }
}

function refuseALeftWithNoTarget(
  document: AutoTranslateDocument,
  written: NormalizedAutoTranslatePolicy,
  filtered: Filtered,
  known: { locales: Set<string>; original: string }
): void {
  const theFilterEmptiedTheList =
    written.targets.length > 0 && filtered.policy.targets.length === 0;
  if (!theFilterEmptiedTheList) return;

  const reasons = [
    filtered.droppedTargets.length > 0 &&
      `not declared by this project: ${asList(filtered.droppedTargets)} (declared: ${asList([...known.locales])})`,
    filtered.droppedOriginal &&
      `"${known.original}" is the original locale (localization.defaultLocale), which is never a target`,
  ].filter((reason): reason is string => typeof reason === "string");

  throw new TranslatorConfigError(
    `[payload-plugin-translator] auto-translate on ${labelOf(document)} has no target locale left to ` +
      `translate into — ${reasons.join("; ")}. Give it a target the project declares other than ` +
      `the original, or drop \`withAutoTranslate\` from the ${document.kind}.`
  );
}

/**
 * A target the project does not declare would cost a paid provider call on every save, for text
 * the database then refuses to store.
 */
export function dropLocalesTheProjectDoesNotHave(
  config: { localization?: Locales.LocalizationLike },
  original: string | undefined,
  documents: readonly AutoTranslateDocument[],
  policies: Map<string, NormalizedAutoTranslatePolicy>
): void {
  const knownLocales = Locales.knownCodes(config.localization);
  if (!knownLocales || original === undefined) {
    if (documents.length > 0) {
      console.warn(
        "[payload-plugin-translator] auto-translate is configured but localization is disabled; no translations will be enqueued."
      );
    }
    return;
  }
  for (const document of documents) {
    const policy = policies.get(document.key);
    if (!policy) continue;
    const filtered = filterPolicyToKnownLocales(policy, knownLocales, original);
    refuseALeftWithNoTarget(document, policy, filtered, { locales: knownLocales, original });
    warnAboutDroppedLocales(document, filtered, knownLocales, original);
    policies.set(document.key, filtered.policy);
  }
}

/**
 * A removed option must not become a silent no-op: `strategy: "skip_existing"` kept an automatic run
 * to the drifted leaves, and a run now covers the whole document — so a host that believes the
 * option still holds overwrites reviewed text on every source save.
 * See docs/DEPRECATIONS.md#the-strategy-leaves-the-run
 */
export function warnAboutTheRemovedStrategy(documents: readonly AutoTranslateDocument[]): void {
  for (const document of documents) {
    if (!document.rule || !("strategy" in document.rule)) continue;

    console.warn(
      `[payload-plugin-translator] auto-translate on ${labelOf(document)}: \`strategy\` was removed and is ignored. An automatic run now translates the whole document — see docs/DEPRECATIONS.md#the-strategy-leaves-the-run.`
    );
  }
}
