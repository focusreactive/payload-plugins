import type { CollectionSlug, Payload, Where } from "payload";

import type { VeMediaOptions, VeMediaOptionsRequest } from "../../shared/protocol.js";
import type { SignedInRequest } from "./draftField.js";

import { readEditedField } from "../../shared/fieldEdit.js";
import { descriptionFieldOf, mediaOptionOf } from "../../shared/mediaOption.js";
import { isPlainObject } from "../../shared/plainObject.js";
import { VE_MEDIA_OPTIONS_PATH } from "../../shared/protocol.js";
import { DOCUMENT_NOT_UPDATABLE, draftFieldEndpoint, FIELD_NOT_EDITABLE } from "./draftField.js";
import { callerOf } from "../storedDocument.js";
import { shownUploadCollectionOf } from "./editedField.js";

export const MEDIA_PAGE_SIZE = 24;

const MAX_SEARCH_LENGTH = 200;
const FIRST_PAGE = 1;
const LATEST_ID_FIRST = "-id";
const NEWEST_FIRST = ["-createdAt", LATEST_ID_FIRST];

const NOTHING_LISTED: VeMediaOptions = {
  collection: null,
  descriptionField: null,
  documents: [],
  hasNextPage: false,
};

const isPageNumber = (page: unknown): page is number =>
  typeof page === "number" && Number.isSafeInteger(page) && page >= FIRST_PAGE;

const isSearch = (search: unknown): search is string =>
  typeof search === "string" && search.length <= MAX_SEARCH_LENGTH;

const readRequest = (body: unknown): VeMediaOptionsRequest | null => {
  const field = readEditedField(body);
  if (!field || !isPlainObject(body)) return null;
  const { page, search } = body;
  return isPageNumber(page) && isSearch(search) ? { ...field, page, search } : null;
};

const orderOf = (payload: Payload, collection: string): string[] =>
  payload.collections[collection]?.config.timestamps === false ? [LATEST_ID_FIRST] : NEWEST_FIRST;

const IMAGE_TYPES = "image/";

const IMAGES: Where = { mimeType: { contains: IMAGE_TYPES } };

const imagesNamedLike = (search: string): Where =>
  search === "" ? IMAGES : { and: [IMAGES, { filename: { contains: search } }] };

const listMedia = async (
  { payload, user }: SignedInRequest,
  collection: string,
  { locale, page, search }: VeMediaOptionsRequest,
  descriptionField: string
): Promise<VeMediaOptions> => {
  const reader = await callerOf(payload, user);
  const found = await reader.find({
    collection: collection as CollectionSlug,
    context: { visualEditing: false },
    depth: 0,
    limit: MEDIA_PAGE_SIZE,
    locale,
    page,
    sort: orderOf(payload, collection),
    where: imagesNamedLike(search),
  });
  const shownDescription = descriptionFieldOf(
    payload.collections[collection]?.config.flattenedFields ?? [],
    descriptionField
  );
  return {
    collection,
    descriptionField: shownDescription,
    documents: found.docs.flatMap((media: unknown) => mediaOptionOf(media, shownDescription) ?? []),
    hasNextPage: found.hasNextPage,
  };
};

export const mediaOptionsEndpoint = (imageDescriptionField: string) =>
  draftFieldEndpoint({
    answer: async ({ document, schema, shown }, request, req) => {
      if (!(await document.mayUpdate(req, request.locale))) return DOCUMENT_NOT_UPDATABLE;
      const collection = shownUploadCollectionOf(shown, schema, request.key);
      if (collection === null) return FIELD_NOT_EDITABLE;
      return listMedia(req, collection, request, imageDescriptionField);
    },
    path: VE_MEDIA_OPTIONS_PATH,
    readAsked: readRequest,
    refusedAnswer: NOTHING_LISTED,
  });
