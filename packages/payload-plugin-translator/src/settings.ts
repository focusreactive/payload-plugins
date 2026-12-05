import { TranslatorConfigError } from "./core/errors/index.js";
import { normalizePath } from "./server/shared/index.js";

/**
 * The plugin options that resolve to a value rather than wire a dependency. They are declared here,
 * beside the resolved shape and the defaults, so one setting is one place to edit.
 * {@link TranslatorPluginConfig} composes them into the public option type.
 */
export type TranslatorSettingsOptions = {
  /**
   * Base path for all translation API endpoints.
   * Useful to avoid conflicts with existing routes.
   * @example '/my-translate' results in '/my-translate/enqueue', '/my-translate/cancel', etc.
   * @default '/translator'
   */
  basePath?: string;
  /**
   * How far back (ms) the collection panel counts failures. Work still in flight is listed however
   * old.
   * @default 259200000 (3 days)
   * @since 0.17.0
   */
  failedWindowMs?: number;
  /**
   * How much translatable text `POST {basePath}/field` takes in one request, counted in characters
   * of extracted text — not the size of the stored value, which rich-text markup inflates.
   *
   * This route translates inside the HTTP request, so the ceiling is whatever your platform will
   * wait for. Over the limit the route answers with a message instead of translating.
   * @default 24000
   * @since 1.0.0
   */
  fieldTextLimit?: number;
  /**
   * How many documents one request may queue, counted after "select all" has been resolved to ids.
   * Over the limit the route refuses the whole request and queues nothing, naming both numbers.
   * @default 500
   * @since 1.0.0
   */
  maxDocumentsPerRequest?: number;
  /**
   * How many provider calls one document run may have in flight at once, when the provider declares
   * a call budget small enough to need more than one.
   *
   * The cap is per run, so concurrent runs multiply the burst on your provider's rate limit.
   * @default 4
   * @since 1.0.0
   */
  providerCallConcurrency?: number;
};

/**
 * {@link TranslatorSettingsOptions} after defaults and normalisation, as every layer below
 * `plugin.ts` sees them. The modules, the route bundle and the admin panel read these; the layers
 * between relay the whole value without naming a field.
 */
export type TranslatorSettings = {
  basePath: string;
  failedWindowMs: number;
  fieldTextLimit: number;
  maxDocumentsPerRequest: number;
  providerCallConcurrency: number;
};

export const DEFAULT_BASE_PATH = "/translator";
export const DEFAULT_FAILED_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;
export const DEFAULT_FIELD_TEXT_LIMIT = 24_000;
export const DEFAULT_MAX_DOCUMENTS_PER_REQUEST = 500;
export const DEFAULT_PROVIDER_CALL_CONCURRENCY = 4;

const failedWindowOf = (failedWindowMs: number | undefined): number => {
  const resolved = failedWindowMs ?? DEFAULT_FAILED_WINDOW_MS;
  if (!Number.isFinite(resolved) || resolved < 0) {
    throw new TranslatorConfigError(
      `[payload-plugin-translator] failedWindowMs must be a non-negative finite number (got ${resolved})`
    );
  }
  return resolved;
};

const fieldTextLimitOf = (fieldTextLimit: number | undefined): number => {
  const resolved = fieldTextLimit ?? DEFAULT_FIELD_TEXT_LIMIT;
  if (!Number.isFinite(resolved) || resolved <= 0) {
    throw new TranslatorConfigError(
      `[payload-plugin-translator] fieldTextLimit must be a positive finite number (got ${resolved})`
    );
  }
  return resolved;
};

const maxDocumentsPerRequestOf = (maxDocumentsPerRequest: number | undefined): number => {
  const resolved = maxDocumentsPerRequest ?? DEFAULT_MAX_DOCUMENTS_PER_REQUEST;
  if (!Number.isInteger(resolved) || resolved <= 0) {
    throw new TranslatorConfigError(
      `[payload-plugin-translator] maxDocumentsPerRequest must be a positive whole number (got ${resolved})`
    );
  }
  return resolved;
};

const providerCallConcurrencyOf = (providerCallConcurrency: number | undefined): number => {
  const resolved = providerCallConcurrency ?? DEFAULT_PROVIDER_CALL_CONCURRENCY;
  if (!Number.isInteger(resolved) || resolved <= 0) {
    throw new TranslatorConfigError(
      `[payload-plugin-translator] providerCallConcurrency must be a positive whole number (got ${resolved})`
    );
  }
  return resolved;
};

export const resolveSettings = (options: TranslatorSettingsOptions): TranslatorSettings => ({
  basePath: normalizePath(options.basePath ?? DEFAULT_BASE_PATH),
  failedWindowMs: failedWindowOf(options.failedWindowMs),
  fieldTextLimit: fieldTextLimitOf(options.fieldTextLimit),
  maxDocumentsPerRequest: maxDocumentsPerRequestOf(options.maxDocumentsPerRequest),
  providerCallConcurrency: providerCallConcurrencyOf(options.providerCallConcurrency),
});
