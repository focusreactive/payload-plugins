import type { Payload } from "payload";

import { slugOf } from "../../../core/domain/document-address/index.js";
import type { RunTarget } from "../../modules/translation-run/index.js";
import type { ActingScope } from "../../shared/payload/RequestScope.shapes.js";
import type { ApprovedWrite } from "../../shared/payload/ApprovedWrite.js";
import { fetchDocumentLocale } from "../../shared/payload/documentLocale.js";
import { sendToPayload } from "../../shared/payload/sendToPayload.js";
import type { WriteDestination } from "../../shared/payload/WriteDestination.types.js";
import { SourceUnreadable } from "./SourceUnreadable.js";
import { TranslationRefused } from "./TranslationRefused.js";
import {
  checkTranslationPermission,
  mayWrite,
  rebuildRequester,
} from "../../shared/access/permission.js";
import type { PublishScope, WriteLayer } from "./targetLayer.js";

export type { ApprovedWrite };

const approvedSource: unique symbol = Symbol("approvedSource");

/**
 * Both locales, past the gate: the collection's `update` rule was asked with this `sourceData`, or
 * nothing was asked when there is no requester. Only `readSourceIfAllowed` mints one.
 */
export type ApprovedSource = {
  readonly sourceData: Record<string, unknown>;
  readonly currentTarget: Record<string, unknown>;
  readonly [approvedSource]: true;
};

/**
 * The run's target document, read and written under the requester's access — and under none at
 * all, when the request named nobody.
 */
export type TargetDocument = {
  readSourceIfAllowed(): Promise<ApprovedSource>;
  saveTranslation(data: Record<string, unknown>, write: WriteLayer): Promise<void>;
  publish(scope: PublishScope): Promise<void>;
};

export async function openTargetDocument(args: {
  payload: Payload;
  target: RunTarget;
  scope: ActingScope;
}): Promise<TargetDocument> {
  const { payload, target, scope } = args;
  const { sourceLocale, targetLocale } = target;
  const { document } = target;
  const documentSlug = slugOf(document);
  const requester = await rebuildRequester(payload, scope);

  const permissionQuery = (data: Record<string, unknown>) => ({
    payload,
    document,
    targetLocale,
    scope,
    user: requester,
    data,
  });

  /**
   * Asked with exactly the payload about to be sent: the same rule refusing at the write
   * (`updateByID`) is a `Forbidden` inside the caller's transaction — on the inline path, the
   * editor's own save.
   */
  const approveWrite = async (data: Record<string, unknown>): Promise<ApprovedWrite> => {
    if (requester) {
      const allowed = await mayWrite({ ...permissionQuery(data), user: requester });
      if (!allowed) throw new TranslationRefused(documentSlug, targetLocale);
    }
    return data as ApprovedWrite;
  };

  const send = (data: ApprovedWrite, where: WriteDestination) =>
    sendToPayload({ payload, document, scope, requester, data, where });

  return {
    async readSourceIfAllowed(): Promise<ApprovedSource> {
      const [sourceData, currentTarget] = await Promise.all([
        fetchDocumentLocale({
          payload,
          document,
          locale: sourceLocale,
          user: requester,
          scope,
        }),
        fetchDocumentLocale({
          payload,
          document,
          locale: targetLocale,
          user: requester,
          scope,
        }),
      ]);
      if (!sourceData) throw new SourceUnreadable(documentSlug, sourceLocale);
      if (!currentTarget) throw new SourceUnreadable(documentSlug, targetLocale);

      const allowed = await checkTranslationPermission(permissionQuery(sourceData));
      if (!allowed) throw new TranslationRefused(documentSlug, targetLocale);

      return { sourceData, currentTarget, [approvedSource]: true };
    },

    async saveTranslation(data, write) {
      await send(await approveWrite(data), {
        ...write,
        locale: targetLocale,
        fallbackLocale: sourceLocale,
      });
    },

    async publish({ status, publishSpecificLocale }) {
      await send(await approveWrite({ _status: status }), {
        publishSpecificLocale,
        locale: publishSpecificLocale,
      });
    },
  };
}
