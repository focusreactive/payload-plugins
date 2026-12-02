import { escapeHtml } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";
import { formatAdminURL } from "payload/shared";
import { Resend } from "resend";
import { FALLBACK_USERNAME, PLUGIN_NAME } from "../constants";
import { getServerSideURL } from "../utils/general/getURL";
import type { Target } from "./target";
import type { Recipient } from "./users";

interface MentionEmail {
  recipients: Recipient[];
  authorName: string;
  text: string;
  target: Target;
}

const MENTION_TOKEN = /@\((\d+)\)/gu;
const CONTROL_CHARACTERS = /\p{Cc}/gu;

const documentLink = (req: PayloadRequest, target: Target) => {
  const { routes, serverURL } = req.payload.config;
  const path =
    target.kind === "global"
      ? `/globals/${encodeURIComponent(target.global)}`
      : `/collections/${encodeURIComponent(target.collection)}/${target.id}`;
  return formatAdminURL({
    adminRoute: routes.admin,
    path: path as `/${string}`,
    serverURL: serverURL || getServerSideURL(),
  });
};

export async function sendMentionEmails(
  req: PayloadRequest,
  { recipients, authorName, text, target }: MentionEmail
) {
  const sendable = recipients.filter((recipient) => recipient.email !== "");
  if (sendable.length === 0) {
    return;
  }
  const apiKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.RESEND_FROM_EMAIL;
  if (!(apiKey && fromEmail)) {
    req.payload.logger.warn(
      `[${PLUGIN_NAME}] Mention emails disabled: ${apiKey ? "RESEND_FROM_EMAIL" : "RESEND_API_KEY"} is not set.`
    );
    return;
  }

  const names = new Map(recipients.map(({ id, name }) => [String(id), name ?? FALLBACK_USERNAME]));
  const nameOf = (id: string) => names.get(id) ?? FALLBACK_USERNAME;
  const plainText = text.replace(MENTION_TOKEN, (_token, id: string) => `@${nameOf(id)}`);
  const htmlText = text
    .split(MENTION_TOKEN)
    .map((part, index) =>
      index % 2 === 1 ? `@<strong>${escapeHtml(nameOf(part))}</strong>` : escapeHtml(part)
    )
    .join("");
  const link = documentLink(req, target);
  const subject = `${authorName} mentioned you in a comment`.replace(CONTROL_CHARACTERS, " ");

  const resend = new Resend(apiKey);
  const results = await Promise.allSettled(
    sendable.map((recipient) =>
      resend.emails.send({
        from: fromEmail,
        to: recipient.email,
        subject,
        text: `${authorName} mentioned you in a comment:\n\n"${plainText}"\n\nView document: ${link}`,
        html: `<p>${escapeHtml(authorName)} mentioned you in a comment:</p><blockquote style="white-space:pre-wrap">${htmlText}</blockquote><p>View document: <a href="${escapeHtml(link)}">${escapeHtml(link)}</a></p>`,
      })
    )
  );
  for (const [index, result] of results.entries()) {
    const err = result.status === "rejected" ? result.reason : result.value.error;
    if (err) {
      req.payload.logger.error(
        { err },
        `[${PLUGIN_NAME}] failed to send a mention email to user ${sendable[index]?.id}`
      );
    }
  }
}
