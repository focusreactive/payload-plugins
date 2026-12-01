import type {
  Payload,
  PayloadRequest,
  SanitizedCollectionConfig,
  SanitizedGlobalConfig,
  SelectType,
} from "payload";

import { docAccessOperation, docAccessOperationGlobal } from "payload";

import type { VeDocument } from "../shared/protocol.js";

import { isPlainObject } from "../shared/plainObject.js";

type User = PayloadRequest["user"];

export type DraftRead = {
  user: User;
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
};

export interface StoredDocument {
  label(req: PayloadRequest): string;
  titleField(): string | null;
  drafts(): { autosave: boolean } | null;
  fields(): unknown[];
  schemaFields(): unknown[];
  mayUpdate(req: PayloadRequest): Promise<boolean>;
  readAsTheEditor(read: DraftRead): Promise<unknown>;
  readAsStored(read: DraftRead): Promise<unknown>;
  anyLatestVersionHolds(
    locale: string | undefined,
    topLevelName: string,
    holds: (version: unknown) => boolean
  ): Promise<boolean>;
  saveDraft(save: DraftSave): Promise<unknown>;
}

type ReadOptions = {
  context: Record<string, unknown>;
  depth: number | undefined;
  disableErrors: true;
  draft: true;
  locale: string | undefined;
  select?: SelectType;
  user: User;
  overrideAccess: boolean;
  showHiddenFields: boolean;
  fallbackLocale?: false;
};

type SaveOptions = {
  autosave: boolean;
  context: Record<string, unknown>;
  data: Record<string, unknown>;
  depth: number;
  draft: true;
  fallbackLocale: false;
  locale: string | undefined;
  overrideAccess: false;
  overrideLock: false;
  user: User;
};

type VersionsOptions = {
  depth: number;
  fallbackLocale: false;
  limit: number;
  locale: string | undefined;
  overrideAccess: true;
  pagination: false;
  select: SelectType;
  sort: string;
};

type Entity = SanitizedCollectionConfig | SanitizedGlobalConfig;

type Kind = {
  entity(): Entity | undefined;
  find(options: ReadOptions): Promise<unknown>;
  update(options: SaveOptions): Promise<unknown>;
  findVersions(options: VersionsOptions): Promise<{ docs: { version: unknown }[] }>;
  mayUpdate(req: PayloadRequest): Promise<{ update?: unknown }>;
};

const NUMBER_ID_TYPE = "number";
const ID_FIELD = "id";
const LATEST_VERSIONS_TO_READ = 20;
const UNMARKED = { visualEditing: false };
const NOT_UPDATABLE = {};

const AS_THE_EDITOR_SEES_IT = { overrideAccess: false, showHiddenFields: false };

const AS_IT_IS_STORED = {
  fallbackLocale: false,
  overrideAccess: true,
  showHiddenFields: true,
} as const;

export const idOfCollection = (payload: Payload, collection: string, docId: string) => {
  const idType = payload.collections[collection]?.customIDType ?? payload.db.defaultIDType;
  if (idType !== NUMBER_ID_TYPE) return docId === "" ? null : docId;
  const id = Number(docId);
  return Number.isSafeInteger(id) && String(id) === docId ? id : null;
};

const globalOf = (payload: Payload, slug: string): Kind => {
  const entity = () => payload.config.globals.find((global) => global.slug === slug);
  return {
    entity,
    find: (options) => payload.findGlobal({ ...options, slug }),
    findVersions: ({ select: _select, ...options }) =>
      payload.findGlobalVersions({ ...options, slug }),
    mayUpdate(req) {
      const globalConfig = entity();
      return globalConfig
        ? docAccessOperationGlobal({ globalConfig, req })
        : Promise.resolve(NOT_UPDATABLE);
    },
    update: (options) => payload.updateGlobal({ ...options, slug }),
  };
};

const collectionOf = (payload: Payload, collection: string, id: number | string): Kind => ({
  entity: () => payload.collections[collection]?.config,
  find: (options) => payload.findByID({ ...options, collection, id }),
  findVersions: (options) =>
    payload.findVersions({ ...options, collection, where: { parent: { equals: id } } }),
  mayUpdate(req) {
    const configured = payload.collections[collection];
    return configured
      ? docAccessOperation({ collection: configured, id, req })
      : Promise.resolve(NOT_UPDATABLE);
  },
  update: (options) => payload.update({ ...options, collection, id }),
});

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

const readOptionsOf = ({ context = UNMARKED, depth, locale, select, user }: DraftRead) => ({
  context,
  depth,
  disableErrors: true as const,
  draft: true as const,
  locale,
  ...(select && { select }),
  user,
});

export const storedDocumentOf = (payload: Payload, document: VeDocument): StoredDocument | null => {
  const kind = kindOf(payload, document);
  if (!kind) return null;
  const { entity } = kind;
  return {
    async anyLatestVersionHolds(locale, topLevelName, holds) {
      const { docs } = await kind.findVersions({
        depth: 0,
        fallbackLocale: false,
        limit: LATEST_VERSIONS_TO_READ,
        locale,
        overrideAccess: true,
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
    async mayUpdate(req) {
      try {
        return (await kind.mayUpdate(req)).update === true;
      } catch {
        return false;
      }
    },
    readAsStored: (read) => kind.find({ ...readOptionsOf(read), ...AS_IT_IS_STORED }),
    readAsTheEditor: (read) => kind.find({ ...readOptionsOf(read), ...AS_THE_EDITOR_SEES_IT }),
    saveDraft: ({ autosave, data, locale, user }) =>
      kind.update({
        autosave,
        context: UNMARKED,
        data,
        depth: 0,
        draft: true,
        fallbackLocale: false,
        locale,
        overrideAccess: false,
        overrideLock: false,
        user,
      }),
    titleField() {
      const admin = entity()?.admin;
      const useAsTitle = admin && "useAsTitle" in admin ? admin.useAsTitle : undefined;
      return useAsTitle && useAsTitle !== ID_FIELD ? useAsTitle : null;
    },
  };
};
