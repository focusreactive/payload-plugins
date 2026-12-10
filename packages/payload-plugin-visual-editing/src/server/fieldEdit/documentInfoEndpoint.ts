import type { SelectType } from "payload";

import type {
  VeDocument,
  VeDocumentInfo,
  VeDocumentsRequest,
  VeOpensInAdminBecause,
} from "../../shared/protocol.js";
import type { StoredDocument } from "../storedDocument.js";
import type { SignedInRequest } from "./draftField.js";

import { isPlainObject } from "../../shared/plainObject.js";
import { VE_DOCUMENTS_LIMIT, VE_DOCUMENTS_PATH } from "../../shared/protocol.js";
import { isVeDocument, veDocumentOf } from "../../shared/veDocument.js";
import { projectLocaleOf } from "../localeCodesKeyingValues.js";
import { storedDocumentOf } from "../storedDocument.js";
import { BODY_UNREADABLE, signedInEndpoint } from "./draftField.js";

type ReadDocument = Record<string, unknown>;

const ID_FIELD = "id";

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

const selectOf = (titleField: string | null): SelectType => ({
  [titleField ?? ID_FIELD]: true,
});

const readAsTheEditor = async (
  { user }: SignedInRequest,
  document: StoredDocument,
  titleField: string | null,
  locale: string | undefined
): Promise<ReadDocument | null> => {
  try {
    const read = await document.readAsTheEditor({
      depth: 0,
      locale,
      select: selectOf(titleField),
      user,
    });
    return isPlainObject(read) ? read : null;
  } catch {
    return null;
  }
};

const opensInAdminBecause = async (
  req: SignedInRequest,
  document: StoredDocument,
  locale: string | undefined
): Promise<VeOpensInAdminBecause | null> => {
  if (!document.drafts()) return "no-drafts";
  return (await document.mayUpdate(req, locale)) ? null : "read-only";
};

const infoOf = async (
  req: SignedInRequest,
  asked: VeDocument,
  locale: string | undefined
): Promise<VeDocumentInfo | null> => {
  const document = storedDocumentOf(req.payload, asked);
  if (!document) return null;
  const titleField = document.titleField();
  const read = await readAsTheEditor(req, document, titleField, locale);
  if (!read) return null;
  const title = titleField ? read[titleField] : undefined;
  const reason = await opensInAdminBecause(req, document, locale);
  return {
    ...veDocumentOf(asked),
    inline: reason ? "admin" : "inline",
    label: document.label(req),
    ...(reason && { reason }),
    ...(typeof title === "string" && title !== "" && { title }),
  };
};

export const documentInfoEndpoint = signedInEndpoint({
  answer: async (req, asked: VeDocumentsRequest) => {
    const inProject = projectLocaleOf(req.payload, asked.locale);
    if (!inProject) return BODY_UNREADABLE;
    const infos = await Promise.all(
      asked.documents.map((document) => infoOf(req, document, inProject.locale))
    );
    return { documents: infos.filter((info): info is VeDocumentInfo => info !== null) };
  },
  path: VE_DOCUMENTS_PATH,
  readAsked: readDocumentsRequest,
  refusedAnswer: { documents: [] },
});
