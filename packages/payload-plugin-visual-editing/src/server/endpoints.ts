import type { CollectionSlug, PayloadRequest, TypedUser } from "payload";

import type { LiveRichTextField } from "../shared/protocol.js";
import type { RegisterEndpoint, VisualEditingGuard } from "./guarded.js";
import type { UnsavedRichTextDepth } from "./unsavedRichText/readAsUser.js";

import { project } from "@focus-reactive/payload-plugin-guard";

import {
  DEFAULT_MAX_UNSAVED_STATE_LENGTH,
  readUnsavedRichTextFor,
} from "../readUnsavedRichText.js";
import { json } from "./endpointJson.js";
import { documentInfoEndpoint } from "./fieldEdit/documentInfoEndpoint.js";
import { fieldEditEndpoint } from "./fieldEdit/fieldEditEndpoint.js";
import { mediaOptionsEndpoint } from "./fieldEdit/mediaOptionsEndpoint.js";
import { richTextValueEndpoint } from "./fieldEdit/richTextValueEndpoint.js";
import { pathInPlugin } from "./guarded.js";
import { readUnsaved } from "./unsavedRichText/postedRequest.js";
import { isPlainObject } from "../shared/plainObject.js";
import { VE_PREVIEW_GRANT_PATH, VE_UNSAVED_RICH_TEXT_PATH } from "../shared/protocol.js";
import { documentAddressOf, isVeDocument, veDocumentOf } from "../shared/veDocument.js";
import { mayPreview } from "./previewers.js";
import { PREVIEW_GRANT_TTL_MS, readPreviewGrant, signPreviewGrant } from "./previewGrant.js";
import { rowOperationEndpoint } from "./rowOperation/rowOperationEndpoint.js";
import { rowOptionsEndpoint } from "./rowOperation/rowOptionsEndpoint.js";
import type { BlockTemplates } from "./rowTemplates/blockTemplates.js";
import {
  blockTemplateEndpoint,
  blockTemplatesEndpoint,
} from "./rowTemplates/blockTemplatesEndpoint.js";
import { registerEditingTools } from "../mcp/tools.js";
import { idOfCollection, storedDocumentOf } from "./storedDocument.js";

export type RenderHtml = (args: {
  value: unknown;
  field: LiveRichTextField;
  locale: string | undefined;
  req: PayloadRequest;
}) => string | Promise<string>;

export type UnsavedRichTextEndpointOptions = {
  depth?: UnsavedRichTextDepth;
  inlineEditing?: boolean;
  readWholeDocument?: boolean;
  renderHtml?: RenderHtml;
};

export const ENDPOINT_READ_TIME_LIMIT_MS = 8000;
const HTML_FORMAT = "html";
const MAX_UNSAVED_REQUEST_BYTES = 4 * 1024 * 1024;

const documentOf = (raw: unknown) => {
  if (!isPlainObject(raw) || !isVeDocument(raw)) throw new TypeError("not a document");
  return veDocumentOf(raw);
};

const grantEndpoint: RegisterEndpoint = (guard) =>
  guard.endpoint({
    capability: "preview",
    handler: async ({ input, req }) => {
      const user = req.user as TypedUser;
      const document = storedDocumentOf(req.payload, input);
      const readable =
        document && (await document.readAsTheEditor({ depth: 0, locale: undefined, user }));
      if (!readable) return json({ grant: null }, 404);

      const expiresAt = Date.now() + PREVIEW_GRANT_TTL_MS;
      const sid = (user as { _sid?: unknown })._sid;
      const grant = signPreviewGrant(
        {
          document: documentAddressOf(input),
          expiresAt,
          userCollection: user.collection,
          userId: user.id,
          ...(typeof sid === "string" && { sid }),
        },
        req.payload.secret
      );
      return json({ expiresAt, grant }, 200);
    },
    input: documentOf,
    kind: "panel",
    method: "post",
    path: pathInPlugin(VE_PREVIEW_GRANT_PATH),
  });

const holdsTheSession = (user: Record<string, unknown>, sid: string | undefined): boolean =>
  sid !== undefined &&
  Array.isArray(user.sessions) &&
  user.sessions.some((session) => isPlainObject(session) && session.id === sid);

const grantedUserOf = async (guard: VisualEditingGuard, req: PayloadRequest, token: unknown) => {
  const grant = readPreviewGrant(token, req.payload.secret, Date.now());
  const adminCollection = req.payload.config.admin.user as CollectionSlug;
  if (!grant || grant.userCollection !== adminCollection) return null;
  const auth = req.payload.collections[adminCollection]?.config.auth;
  const id = idOfCollection(req.payload, adminCollection, String(grant.userId));
  if (!auth || id === null) return null;
  const found = await guard
    .system(
      req,
      "load the admin user a signed preview grant names, to check their session and rights again"
    )
    .findByID({ collection: adminCollection, depth: auth.depth, id })
    .catch(() => null);
  if (!found) return null;
  const stored = project(found, (doc) => doc as Record<string, unknown>);
  if (auth.verify && !stored._verified) return null;
  if (auth.useSessions && !holdsTheSession(stored, grant.sid)) return null;
  const { sessions: _sessions, ...user } = stored;
  const granted = { ...user, collection: adminCollection } as unknown as TypedUser;
  return (await mayPreview(req.payload, granted))
    ? { document: grant.document, user: granted }
    : null;
};

const unsavedRichTextEndpoint =
  ({
    depth,
    readWholeDocument,
    renderHtml,
  }: Omit<UnsavedRichTextEndpointOptions, "inlineEditing">): RegisterEndpoint =>
  (guard) =>
    guard.endpoint({
      handler: async ({ input, req }) => {
        if (!isPlainObject(input)) return json({ value: null }, 400);

        const granted = await grantedUserOf(guard, req, input.grant);
        if (!granted) return json({ value: null }, 401);

        const value = await readUnsavedRichTextFor({
          allows: ({ field }) => documentAddressOf(field) === granted.document,
          depth,
          payload: req.payload,
          readWholeDocument,
          request: input.request,
          timeLimitMs: ENDPOINT_READ_TIME_LIMIT_MS,
          user: granted.user as Parameters<typeof readUnsavedRichTextFor>[0]["user"],
        });
        if (input.format !== HTML_FORMAT) return json({ value }, 200);
        const unsaved = readUnsaved(req.payload, input.request, DEFAULT_MAX_UNSAVED_STATE_LENGTH);
        if (value === null || !renderHtml || !unsaved) return json({ html: null }, 200);

        req.user = granted.user;
        const html = await renderHtml({
          field: unsaved.field,
          locale: unsaved.locale,
          req,
          value,
        });
        return json({ html }, 200);
      },
      input: (raw) => raw,
      kind: "public",
      maxBodyBytes: MAX_UNSAVED_REQUEST_BYTES,
      method: "post",
      path: pathInPlugin(VE_UNSAVED_RICH_TEXT_PATH),
    });

export const registerVisualEditingEndpoints = (
  guard: VisualEditingGuard,
  {
    blockTemplates,
    imageDescriptionField,
    inlineEditing,
    rowOperations,
    rowVisibilityField,
    ...options
  }: UnsavedRichTextEndpointOptions & {
    imageDescriptionField: string;
    blockTemplates?: BlockTemplates;
    rowOperations: boolean;
    rowVisibilityField?: string;
  }
): void => {
  const rowOptionsOf = { blockTemplates, rowVisibilityField };
  const rowOperation = rowOperationEndpoint(rowOptionsOf);
  const rowOptions = rowOptionsEndpoint(rowOptionsOf);
  const endpoints: RegisterEndpoint[] = [
    grantEndpoint,
    unsavedRichTextEndpoint(options),
    ...(inlineEditing
      ? [
          fieldEditEndpoint,
          mediaOptionsEndpoint(imageDescriptionField),
          richTextValueEndpoint,
          documentInfoEndpoint,
          blockTemplatesEndpoint(blockTemplates),
          blockTemplateEndpoint(blockTemplates),
          ...(rowOperations ? [rowOperation, rowOptions] : []),
        ]
      : []),
  ];
  for (const register of endpoints) register(guard);
  if (inlineEditing) {
    registerEditingTools(guard, {
      fieldEdit: fieldEditEndpoint,
      ...(rowOperations && { rowOperation, rowOptions }),
    });
  }
};
