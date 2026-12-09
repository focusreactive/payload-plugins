import type { Payload } from "payload";

import type { LiveRichTextField, VeEditorState } from "../../shared/protocol.js";
import type { StoredDocument } from "../storedDocument.js";

import { schemaPathOfRichText } from "../../shared/editableSchema/editableSchema.js";
import { isPlainObject } from "../../shared/plainObject.js";
import { isRichTextNodeKey } from "../../shared/richText/nodeKey.js";
import { isVeDocument, veDocumentOf } from "../../shared/veDocument.js";
import { projectLocaleOf } from "../localeCodesKeyingValues.js";
import { mayPreview } from "../previewers.js";
import { schemaCacheOf } from "../schemaCache.js";
import { storedDocumentOf } from "../storedDocument.js";
import { readJsonBody } from "./jsonBody.js";
import { readPostedEditorState } from "../../shared/richText/postedEditorState.js";

const MAX_BYTES_PER_CHARACTER = 3;
const MAX_REQUEST_ENVELOPE_BYTES = 4096;
const MISSING_SCHEMA_CACHE_MESSAGE =
  "readUnsavedRichText found no schema cache of the visual editing plugin in config.custom, so it reads no unsaved rich text. Turn on instantPreview of the plugin and keep its config.custom of the plugin when a later plugin replaces custom.";

export type PostedRequest =
  | { headers: Headers; request: unknown }
  | { headers?: never; request: Request };

export type Unsaved = {
  document: StoredDocument;
  field: LiveRichTextField;
  fieldPath: string;
  locale: string | undefined;
  state: VeEditorState | null;
};

export type User = Awaited<ReturnType<Payload["auth"]>>["user"];

export type SignedIn = { unsaved: Unsaved; user: NonNullable<User> };

export type PostedReadLimits = { maxStateLength: number; signal: AbortSignal };

const readField = (field: unknown): LiveRichTextField | null => {
  if (!isPlainObject(field) || !isVeDocument(field) || typeof field.key !== "string") return null;
  if (isRichTextNodeKey(field.key)) return null;
  return { ...veDocumentOf(field as LiveRichTextField), key: field.key };
};

const warnedOfMissingSchemaCache = new WeakSet<Payload>();

const warnOnceOfMissingSchemaCache = (payload: Payload): void => {
  if (warnedOfMissingSchemaCache.has(payload)) return;
  warnedOfMissingSchemaCache.add(payload);
  payload.logger.warn(MISSING_SCHEMA_CACHE_MESSAGE);
};

const fieldPathOf = (payload: Payload, { collectionSlug, key }: LiveRichTextField) => {
  const schemaCache = schemaCacheOf(payload);
  if (!schemaCache) {
    warnOnceOfMissingSchemaCache(payload);
    return null;
  }
  const schema = schemaCache.get(collectionSlug, payload);
  return schema && schemaPathOfRichText(schema, key);
};

const SAVED_VALUE = { state: null };

const postedStateOf = (
  posted: unknown,
  maxStateLength: number
): { state: VeEditorState | null } | null => {
  if (posted === undefined) return SAVED_VALUE;
  const state = readPostedEditorState(posted, maxStateLength);
  return state && { state };
};

export const readUnsaved = (
  payload: Payload,
  body: unknown,
  maxStateLength: number
): Unsaved | null => {
  if (!isPlainObject(body)) return null;
  const field = readField(body.field);
  const document = field && storedDocumentOf(payload, field);
  const fieldPath = document && fieldPathOf(payload, field);
  const posted = fieldPath && postedStateOf(body.state, maxStateLength);
  const inProject = projectLocaleOf(payload, body.locale);
  if (!field || !document || !fieldPath || !posted || !inProject) return null;
  return { document, field, fieldPath, locale: inProject.locale, state: posted.state };
};

const userOf = async (payload: Payload, headers: Headers): Promise<User> => {
  const { user } = await payload.auth({ headers });
  return (await mayPreview(payload, user)) ? user : null;
};

export const signInAndReadBody = async (
  payload: Payload,
  request: Request,
  { maxStateLength, signal }: PostedReadLimits
): Promise<SignedIn | null> => {
  const user = await userOf(payload, request.headers);
  if (!user || signal.aborted) return null;
  const maxBodyBytes = maxStateLength * MAX_BYTES_PER_CHARACTER + MAX_REQUEST_ENVELOPE_BYTES;
  const body = await readJsonBody(request, maxBodyBytes, signal);
  const unsaved = readUnsaved(payload, body, maxStateLength);
  return unsaved && { unsaved, user };
};

export const checkAndSignIn = async (
  payload: Payload,
  request: unknown,
  headers: Headers | undefined,
  { maxStateLength }: PostedReadLimits
): Promise<SignedIn | null> => {
  const unsaved = readUnsaved(payload, request, maxStateLength);
  const user = unsaved && headers ? await userOf(payload, headers) : null;
  return unsaved && user ? { unsaved, user } : null;
};
