import type { Locale, Payload, PayloadRequest, TypedUser } from "payload";

import { defaultBuildAdminEditUrl } from "../shared/buildAdminEditUrl.js";
import type { VeDocument } from "../shared/protocol.js";
import type { StoredDocument } from "../server/storedDocument.js";

type LivePreviewUrl = NonNullable<
  NonNullable<NonNullable<Payload["config"]["admin"]>["livePreview"]>["url"]
>;

const livePreviewUrlOf = (payload: Payload, { kind, collectionSlug }: VeDocument) => {
  const entity =
    kind === "global"
      ? payload.config.globals.find(({ slug }) => slug === collectionSlug)
      : payload.collections[collectionSlug as keyof typeof payload.collections]?.config;
  const root = payload.config.admin?.livePreview;
  const slugs = kind === "global" ? root?.globals : root?.collections;
  const url =
    entity?.admin?.livePreview?.url ?? (slugs?.includes(collectionSlug) ? root?.url : undefined);
  return url as LivePreviewUrl | undefined;
};

export const editUrlOf = (
  req: PayloadRequest,
  document: VeDocument & { locale?: string },
  adminBasePath: string
) =>
  `${req.payload.config.serverURL}${defaultBuildAdminEditUrl({ ...document, adminBasePath, path: "" })}`;

export const previewUrlOf = async (
  req: PayloadRequest,
  document: VeDocument & { locale?: string },
  stored: StoredDocument,
  user: TypedUser
): Promise<string | null> => {
  const { payload } = req;
  const url = livePreviewUrlOf(payload, document);
  if (typeof url !== "function") return url ?? null;
  const data = await stored.readAsTheEditor({ depth: 0, locale: document.locale, user });
  const locale = payload.config.localization
    ? payload.config.localization.locales.find(({ code }) => code === document.locale)
    : undefined;
  const entity =
    document.kind === "global"
      ? {
          globalConfig: payload.globals.config.find(({ slug }) => slug === document.collectionSlug),
        }
      : { collectionConfig: payload.collections[document.collectionSlug as never]?.config };
  return (
    (await url({
      ...entity,
      data: (data ?? {}) as Record<string, unknown>,
      locale: locale as Locale,
      payload,
      req,
    })) ?? null
  );
};
