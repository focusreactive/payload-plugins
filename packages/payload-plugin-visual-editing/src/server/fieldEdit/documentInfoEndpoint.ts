import type { Endpoint, Payload, PayloadRequest, SelectType } from "payload";

import { docAccessOperation, docAccessOperationGlobal, headersWithCors } from "payload";

import type {
  VeDocument,
  VeDocumentInfo,
  VeDocumentsRequest,
  VeOpensInAdminBecause,
} from "../../shared/protocol.js";
import type { DocumentToRead } from "../unsavedRichText/postedRequest.js";
import type { SignedInRequest } from "./draftField.js";

import { isPlainObject } from "../../shared/plainObject.js";
import { VE_DOCUMENTS_LIMIT, VE_DOCUMENTS_PATH } from "../../shared/protocol.js";
import { isVeDocument, veDocumentOf } from "../../shared/veDocument.js";
import { jsonBodyOf } from "../endpointJson.js";
import { isLocaleOf } from "../localeCodesKeyingValues.js";
import { documentOf } from "../unsavedRichText/postedRequest.js";
import { draftsOf, entityOf } from "./draftField.js";

type Label = unknown;

type ReadDocument = Record<string, unknown>;

const ANSWERED = 200;
const UNREADABLE = 400;
const SIGNED_OUT = 401;
const ID_FIELD = "id";

const respond = (body: object, status: number, req: PayloadRequest): Response =>
  Response.json(body, {
    headers: headersWithCors({ headers: new Headers({ "Cache-Control": "no-store" }), req }),
    status,
  });

export const readDocumentsRequest = (body: unknown): VeDocumentsRequest | null => {
  if (!isPlainObject(body) || !Array.isArray(body.documents)) return null;
  if (body.documents.length > VE_DOCUMENTS_LIMIT) return null;
  if (body.locale !== undefined && typeof body.locale !== "string") return null;
  const documents: VeDocument[] = [];
  for (const document of body.documents) {
    if (!isPlainObject(document) || !isVeDocument(document)) return null;
    documents.push(veDocumentOf(document));
  }
  return { documents, ...(body.locale !== undefined && { locale: body.locale }) };
};

const textOfLabel = (label: Label, req: PayloadRequest): string | null => {
  if (typeof label === "string") return label;
  if (typeof label === "function") {
    const named: unknown = label({ i18n: req.i18n, t: req.t });
    return typeof named === "string" ? named : null;
  }
  if (!isPlainObject(label)) return null;
  const language = req.i18n?.language;
  const fallbackLanguage = req.i18n?.fallbackLanguage;
  const named =
    (language && label[language]) ??
    (typeof fallbackLanguage === "string" && label[fallbackLanguage]) ??
    Object.values(label)[0];
  return typeof named === "string" ? named : null;
};

const labelOf = (payload: Payload, document: DocumentToRead, req: PayloadRequest): string => {
  const entity = entityOf(payload, document);
  const slug = document.kind === "global" ? document.slug : document.collection;
  if (!entity) return slug;
  const label = "labels" in entity ? entity.labels?.singular : entity.label;
  return textOfLabel(label, req) ?? slug;
};

const titleFieldOf = (payload: Payload, document: DocumentToRead): string | null => {
  if (document.kind === "global") return null;
  const useAsTitle = payload.collections[document.collection]?.config.admin?.useAsTitle;
  return useAsTitle && useAsTitle !== ID_FIELD ? useAsTitle : null;
};

const selectOf = (titleField: string | null): SelectType => ({
  [titleField ?? ID_FIELD]: true,
});

const readAsTheEditor = async (
  { payload, user }: SignedInRequest,
  document: DocumentToRead,
  titleField: string | null,
  locale: string | undefined
): Promise<ReadDocument | null> => {
  const options = {
    context: { visualEditing: false },
    depth: 0,
    draft: true,
    locale,
    overrideAccess: false,
    select: selectOf(titleField),
    user,
  };
  try {
    const read =
      document.kind === "global"
        ? await payload.findGlobal({ ...options, slug: document.slug })
        : await payload.findByID({
            ...options,
            collection: document.collection,
            disableErrors: true,
            id: document.id,
          });
    return isPlainObject(read) ? read : null;
  } catch {
    return null;
  }
};

const mayUpdate = async (
  req: SignedInRequest,
  document: DocumentToRead,
  data: ReadDocument
): Promise<boolean> => {
  try {
    if (document.kind === "global") {
      const globalConfig = req.payload.globals.config.find(({ slug }) => slug === document.slug);
      if (!globalConfig) return false;
      const permissions = await docAccessOperationGlobal({ data, globalConfig, req });
      return permissions.update === true;
    }
    const collection = req.payload.collections[document.collection];
    if (!collection) return false;
    const permissions = await docAccessOperation({ collection, id: document.id, req });
    return permissions.update === true;
  } catch {
    return false;
  }
};

const opensInAdminBecause = async (
  req: SignedInRequest,
  document: DocumentToRead,
  read: ReadDocument
): Promise<VeOpensInAdminBecause | null> => {
  if (!draftsOf(req.payload, document)) return "no-drafts";
  return (await mayUpdate(req, document, read)) ? null : "read-only";
};

const infoOf = async (
  req: SignedInRequest,
  asked: VeDocument,
  locale: string | undefined
): Promise<VeDocumentInfo | null> => {
  const document = documentOf(req.payload, asked);
  if (!document) return null;
  const titleField = titleFieldOf(req.payload, document);
  const read = await readAsTheEditor(req, document, titleField, locale);
  if (!read) return null;
  const title = titleField ? read[titleField] : undefined;
  const reason = await opensInAdminBecause(req, document, read);
  return {
    ...veDocumentOf(asked),
    inline: reason ? "admin" : "inline",
    label: labelOf(req.payload, document, req),
    ...(reason && { reason }),
    ...(typeof title === "string" && title !== "" && { title }),
  };
};

const isSignedIn = (req: PayloadRequest): req is SignedInRequest => Boolean(req.user);

export const documentInfoEndpoint: Endpoint = {
  handler: async (req) => {
    if (!isSignedIn(req)) return respond({ documents: [] }, SIGNED_OUT, req);
    const asked = readDocumentsRequest(await jsonBodyOf(req));
    if (!asked || !isLocaleOf(req.payload, asked.locale)) {
      return respond({ documents: [] }, UNREADABLE, req);
    }
    const infos = await Promise.all(
      asked.documents.map((document) => infoOf(req, document, asked.locale))
    );
    const documents = infos.filter((info): info is VeDocumentInfo => info !== null);
    return respond({ documents }, ANSWERED, req);
  },
  method: "post",
  path: VE_DOCUMENTS_PATH,
};
