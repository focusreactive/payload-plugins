import type {
  CollectionSlug,
  GlobalSlug,
  Payload,
  PayloadRequest,
  SanitizedCollectionConfig,
  SanitizedGlobalConfig,
  SelectType,
} from "payload";

import {
  type Caller,
  caller,
  project,
  type System,
  system,
} from "@focus-reactive/payload-plugin-guard";
import { createLocalReq, docAccessOperation, docAccessOperationGlobal } from "payload";

import type { VeDocument } from "../shared/protocol.js";

import { topLevelNameOf } from "../shared/fieldKey.js";
import { isPlainObject } from "../shared/plainObject.js";
import { fieldEditContextOf } from "./hooks/storedValuesHook.js";

type User = PayloadRequest["user"];

export type DraftRead = {
  user: User;
  fallbackLocale?: false;
  locale: string | undefined;
  depth: number | undefined;
  select?: SelectType;
  context?: Record<string, unknown>;
};

export type DraftSave = {
  user: User;
  locale: string | undefined;
  autosave: boolean;
  data: Record<string, unknown>;
  key: string;
};

export interface StoredDocument {
  label(req: PayloadRequest): string;
  titleField(): string | null;
  drafts(): { autosave: boolean } | null;
  fields(): unknown[];
  schemaFields(): unknown[];
  mayUpdate(req: PayloadRequest, locale: string | undefined): Promise<boolean>;
  readAsTheEditor(read: DraftRead): Promise<unknown>;
  readAsStored(read: DraftRead): Promise<unknown>;
  anyLatestVersionHolds(
    user: User,
    locale: string | undefined,
    topLevelName: string,
    holds: (version: unknown) => boolean
  ): Promise<boolean>;
  saveDraft(save: DraftSave): Promise<unknown>;
  saveDraftAsStored(save: DraftSave): Promise<unknown>;
}

type ReadOptions = {
  context: Record<string, unknown>;
  depth: number | undefined;
  draft: true;
  fallbackLocale?: false;
  locale: string | undefined;
  select?: SelectType;
};

type StoredReader = System<CollectionSlug | GlobalSlug>;

type SaveOptions = {
  autosave: boolean;
  context: Record<string, unknown>;
  data: Record<string, unknown>;
  depth: number;
  draft: true;
  fallbackLocale: false;
  locale: string | undefined;
  overrideLock: false;
};

type VersionsOptions = {
  depth: number;
  fallbackLocale: false;
  limit: number;
  locale: string | undefined;
  pagination: false;
  select: SelectType;
  sort: string;
};

type Entity = SanitizedCollectionConfig | SanitizedGlobalConfig;

type Kind = {
  entity(): Entity | undefined;
  slug: CollectionSlug | GlobalSlug;
  find(reader: Caller, options: ReadOptions): Promise<unknown>;
  findStored(reader: StoredReader, options: ReadOptions): Promise<unknown>;
  update(writer: Caller | StoredReader, options: SaveOptions): Promise<unknown>;
  findVersions(reader: Caller, options: VersionsOptions): Promise<{ docs: { version: unknown }[] }>;
  mayUpdate(req: PayloadRequest): Promise<{ update?: unknown }>;
};

const NUMBER_ID_TYPE = "number";
const ID_FIELD = "id";
const LATEST_VERSIONS_TO_READ = 20;
const UNMARKED = { visualEditing: false };
const NOT_UPDATABLE = {};

const localReqOf = (payload: Payload, user: User) =>
  createLocalReq({ user: user ?? undefined }, payload);

export const callerOf = async (payload: Payload, user: User): Promise<Caller> =>
  caller(await localReqOf(payload, user));

const storedReaderOf = async (payload: Payload, user: User, slug: Kind["slug"]) =>
  system(
    await localReqOf(payload, user),
    "read the stored draft an edit is written into, so the fields the editor cannot read stay as they are",
    [slug]
  );

const storedWriterOf = async (payload: Payload, user: User, slug: Kind["slug"]) =>
  system(
    await localReqOf(payload, user),
    "write back a row the editor removed, as it was stored, once every check of the editor passed",
    [slug]
  );

export const idOfCollection = (payload: Payload, collection: string, docId: string) => {
  const idType =
    payload.collections[collection as CollectionSlug]?.customIDType ??
    // security-allow payload-db: reads only the adapter's default id type to parse an id, no data
    payload.db.defaultIDType;
  if (idType !== NUMBER_ID_TYPE) return docId === "" ? null : docId;
  const id = Number(docId);
  return Number.isSafeInteger(id) && String(id) === docId ? id : null;
};

const globalOf = (payload: Payload, slug: string): Kind => {
  const entity = () => payload.config.globals.find((global) => global.slug === slug);
  const typed = slug as GlobalSlug;
  return {
    entity,
    find: (reader, options) => reader.findGlobalOrNull({ ...options, slug: typed }),
    findStored: (reader, options) =>
      reader.findGlobal({ ...options, showHiddenFields: true, slug: typed }),
    slug: typed,
    findVersions: (reader, { select: _select, ...options }) =>
      reader.findGlobalVersions({ ...options, slug: typed }),
    mayUpdate(req) {
      const globalConfig = entity();
      return globalConfig
        ? docAccessOperationGlobal({ globalConfig, req })
        : Promise.resolve(NOT_UPDATABLE);
    },
    update: (writer, options) => writer.updateGlobal({ ...options, slug: typed }),
  };
};

const collectionOf = (payload: Payload, collection: string, id: number | string): Kind => {
  const typed = collection as CollectionSlug;
  return {
    entity: () => payload.collections[typed]?.config,
    find: (reader, options) => reader.findByIDOrNull({ ...options, collection: typed, id }),
    findStored: (reader, options) =>
      reader.findByIDOrNull({ ...options, collection: typed, id, showHiddenFields: true }),
    findVersions: (reader, options) =>
      reader.findVersions({ ...options, collection: typed, where: { parent: { equals: id } } }),
    slug: typed,
    mayUpdate(req) {
      const configured = payload.collections[typed];
      return configured
        ? docAccessOperation({ collection: configured, id, req })
        : Promise.resolve(NOT_UPDATABLE);
    },
    update: (writer, options) => writer.update({ ...options, collection: typed, id }),
  };
};

const kindOf = (payload: Payload, { collectionSlug, docId, kind }: VeDocument): Kind | null => {
  if (kind === "global") {
    const isGlobal = payload.config.globals.some(({ slug }) => slug === collectionSlug);
    return isGlobal && docId === undefined ? globalOf(payload, collectionSlug) : null;
  }
  if (docId === undefined || !Object.hasOwn(payload.collections, collectionSlug)) return null;
  const id = idOfCollection(payload, collectionSlug, docId);
  return id === null ? null : collectionOf(payload, collectionSlug, id);
};

const textOfLabel = (label: unknown, req: PayloadRequest): string | null => {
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

const draftsOf = (entity: Entity | undefined): { autosave: boolean } | null => {
  if (!entity || ("auth" in entity && entity.auth)) return null;
  const drafts = isPlainObject(entity.versions) ? entity.versions.drafts : undefined;
  if (!drafts) return null;
  return { autosave: isPlainObject(drafts) && Boolean(drafts.autosave) };
};

const readOptionsOf = ({
  context = UNMARKED,
  depth,
  fallbackLocale,
  locale,
  select,
}: DraftRead): ReadOptions => ({
  context,
  depth,
  draft: true,
  locale,
  ...(fallbackLocale === false && { fallbackLocale }),
  ...(select && { select }),
});

const requestInEditLocale = (req: PayloadRequest, editLocale: string | undefined) => {
  const { headers, method, url } = req;
  const { localization } = req.payload.config;
  const locale = localization ? (editLocale ?? localization.defaultLocale) : undefined;
  return { ...req, headers, locale, method, query: { ...req.query, locale }, url };
};

export const storedDocumentOf = (payload: Payload, document: VeDocument): StoredDocument | null => {
  const kind = kindOf(payload, document);
  if (!kind) return null;
  const { entity } = kind;
  const saveOptionsOf = ({ autosave, data, key, locale }: DraftSave): SaveOptions => ({
    autosave,
    context: { ...UNMARKED, ...fieldEditContextOf(document, key, data[topLevelNameOf(key)]) },
    data,
    depth: 0,
    draft: true,
    fallbackLocale: false,
    locale,
    overrideLock: false,
  });
  return {
    async anyLatestVersionHolds(user, locale, topLevelName, holds) {
      const { docs } = await kind.findVersions(await callerOf(payload, user), {
        depth: 0,
        fallbackLocale: false,
        limit: LATEST_VERSIONS_TO_READ,
        locale,
        pagination: false,
        select: { version: { [topLevelName]: true } },
        sort: "-updatedAt",
      });
      return docs.some(({ version }) => holds(version));
    },
    drafts: () => draftsOf(entity()),
    fields: () => {
      const fields = entity()?.flattenedFields;
      return Array.isArray(fields) ? fields : [];
    },
    schemaFields: () => {
      const fields = entity()?.fields;
      return Array.isArray(fields) ? fields : [];
    },
    label(req) {
      const configured = entity();
      const label =
        configured && ("labels" in configured ? configured.labels?.singular : configured.label);
      return textOfLabel(label, req) ?? document.collectionSlug;
    },
    async mayUpdate(req, locale) {
      try {
        const { update } = await kind.mayUpdate(requestInEditLocale(req, locale));
        return update === true || (isPlainObject(update) && update.permission === true);
      } catch {
        return false;
      }
    },
    readAsStored: async (read) => {
      const stored = await kind.findStored(
        await storedReaderOf(payload, read.user, kind.slug),
        readOptionsOf({ ...read, fallbackLocale: false })
      );
      return project(stored, (doc) => doc);
    },
    readAsTheEditor: async (read) =>
      kind.find(await callerOf(payload, read.user), readOptionsOf(read)),
    saveDraft: async (save) => kind.update(await callerOf(payload, save.user), saveOptionsOf(save)),
    saveDraftAsStored: async (save) => {
      const writer = await storedWriterOf(payload, save.user, kind.slug);
      return project(await kind.update(writer, saveOptionsOf(save)), (doc) => doc);
    },
    titleField() {
      const admin = entity()?.admin;
      const useAsTitle = admin && "useAsTitle" in admin ? admin.useAsTitle : undefined;
      return useAsTitle && useAsTitle !== ID_FIELD ? useAsTitle : null;
    },
  };
};
