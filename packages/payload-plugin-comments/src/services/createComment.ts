import { GuardError, project } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";
import {
  DEFAULT_COLLECTION_SLUG,
  FALLBACK_USERNAME,
  MAX_COMMENT_LENGTH,
  MAX_FIELD_PATH_LENGTH,
  MAX_MENTIONS,
} from "../constants";
import type { Comment, User } from "../types";
import { parseMentionIds } from "../utils/mention/parseMentionIds";
import { resolvePublicName } from "../utils/user/publicUser";
import { toClientComments } from "./comments";
import type { CommentsServer, PanelCall } from "./context";
import { optionalString, recordOf } from "./input";
import { sendMentionEmails } from "./sendMentionEmails";
import { parseTarget, readTarget, type Target } from "./target";
import { inScope, scopeOf } from "./tenancy";
import { commentThrottle, mentionEmailThrottle } from "./throttle";
import { mentionRecipients, recipientsWhoCanRead } from "./users";

export interface CreateCommentArgs {
  documentId?: number | null;
  collectionSlug?: string | null;
  globalSlug?: string | null;
  text: string;
  fieldPath?: string | null;
  locale?: string | null;
}

export interface CreateInput {
  target: Target;
  text: string;
  fieldPath: string | null;
  locale: string | null;
  mentionIds: number[];
}

const FIELD_PATH = /^[\w-]+(\.[\w-]+)*$/u;

const localesOf = (req: PayloadRequest) => {
  const { localization } = req.payload.config;
  return localization ? localization.localeCodes : [];
};

export const parseCreateInput =
  (server: CommentsServer, slug: (input: unknown) => string) =>
  (raw: unknown): CreateInput => {
    const input = recordOf(raw);
    const text = typeof input.text === "string" ? input.text.trim() : "";
    if (text === "" || text.length > MAX_COMMENT_LENGTH) {
      throw new GuardError(400, `text must have 1 to ${MAX_COMMENT_LENGTH} characters`);
    }
    const fieldPath = optionalString(input.fieldPath, MAX_FIELD_PATH_LENGTH, "fieldPath");
    if (fieldPath !== null && !FIELD_PATH.test(fieldPath)) {
      throw new GuardError(400, "Invalid fieldPath");
    }
    const mentionIds = parseMentionIds(text);
    if (mentionIds.length > MAX_MENTIONS) {
      throw new GuardError(400, `Mention at most ${MAX_MENTIONS} users`);
    }
    return {
      target: parseTarget(server, slug, input),
      text,
      fieldPath,
      locale: optionalString(input.locale, 64, "locale"),
      mentionIds,
    };
  };

const targetFields = (target: Target) =>
  target.kind === "global"
    ? { globalSlug: target.global, collectionSlug: null, documentId: null }
    : { globalSlug: null, collectionSlug: target.collection, documentId: target.id };

export const createComment =
  (server: CommentsServer) =>
  async ({ input, caller, system, req, principal }: PanelCall<CreateInput>) => {
    const { user } = principal;
    if (input.locale !== null && !localesOf(req).includes(input.locale)) {
      throw new GuardError(400, "Unknown locale");
    }
    const tenant = await readTarget(server, caller, input.target);
    if (server.tenancy && !inScope(scopeOf(server, user), tenant)) {
      throw new GuardError(403, "Forbidden");
    }
    const userKey = `${user.collection}:${user.id}`;
    if (commentThrottle.take(userKey) === 0) {
      throw new GuardError(429, "Too many comments; try again in a minute");
    }
    const recipients = await mentionRecipients(
      req,
      server,
      input.mentionIds.filter((id) => String(id) !== String(user.id)),
      tenant
    );
    const created = await system("store a comment the caller wrote on a document they can read")
      .create({
        collection: DEFAULT_COLLECTION_SLUG,
        depth: 0,
        data: {
          ...targetFields(input.target),
          fieldPath: input.fieldPath,
          locale: input.locale,
          text: input.text,
          author: user.id,
          isResolved: false,
          resolvedBy: null,
          resolvedAt: null,
          mentions: recipients.map(({ id, name }) => ({
            user: id,
            userIdSnapshot: id,
            displayNameSnapshot: name,
          })),
          ...(server.tenancy && { tenant }),
        },
      })
      .then((doc) => project(doc, (value) => value as unknown as Comment));

    if (server.mentionEmails) {
      const readers = await recipientsWhoCanRead(req, server, recipients, input.target);
      const mailed = readers.slice(0, mentionEmailThrottle.take(userKey, readers.length));
      await sendMentionEmails(req, {
        recipients: mailed,
        authorName:
          resolvePublicName(user as unknown as User, server.usernameFieldPath) ?? FALLBACK_USERNAME,
        text: input.text,
        target: input.target,
      });
    }

    const [comment] = await toClientComments(server, { system, req }, [created]);
    return comment;
  };
