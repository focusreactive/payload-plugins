import {
  createLocalReq,
  docAccessOperationGlobal,
  type CollectionSlug,
  type PayloadRequest,
  type TypedUser,
} from "payload";

import {
  caller,
  GuardError,
  principalOf,
  project,
  system,
} from "@focus-reactive/payload-plugin-guard";

type Reference = { relationTo: string; value: number | string };

export type ScheduleInput = {
  doc?: Reference;
  global?: string;
  user?: Reference;
};

const isReference = (value: unknown): value is Reference =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as Reference).relationTo === "string" &&
  ["number", "string"].includes(typeof (value as Reference).value);

export const scheduleInputOf = (input: unknown): ScheduleInput => {
  const { doc, global, user } = (input ?? {}) as Record<string, unknown>;
  return {
    ...(isReference(doc) && { doc }),
    ...(typeof global === "string" && { global }),
    ...(isReference(user) && { user }),
  };
};

const refused = (message: string): never => {
  throw new GuardError(403, message);
};

const idOf = (req: PayloadRequest, { relationTo, value }: Reference) => {
  const idType =
    req.payload.collections[relationTo as CollectionSlug]?.customIDType ??
    // security-allow payload-db: reads only the adapter's default id type to parse an id, no data
    req.payload.db.defaultIDType;
  return idType === "number" ? Number(value) : value;
};

export const mayPublish = async (req: PayloadRequest, { doc, global }: ScheduleInput) => {
  if (doc) {
    return caller(req).can("update", {
      collection: doc.relationTo as CollectionSlug,
      id: idOf(req, doc),
    });
  }
  const globalConfig = req.payload.config.globals.find(({ slug }) => slug === global);
  if (!globalConfig) {
    return false;
  }
  const { update } = await docAccessOperationGlobal({ globalConfig, req });
  return update === true;
};

const schedulingUserOf = async (req: PayloadRequest, { user }: ScheduleInput) => {
  const adminCollection = req.payload.config.admin.user as CollectionSlug;
  if (!user || user.relationTo !== adminCollection) {
    return refused("A scheduled publish needs the admin user who scheduled it");
  }
  const found = await system(
    req,
    "load the user who scheduled this publish, so it runs with that user's own rights",
    [adminCollection]
  )
    .findByID({ collection: adminCollection, id: idOf(req, user) })
    .catch(() => null);
  if (!found) {
    return refused("The user who scheduled this publish no longer exists");
  }
  return project(found, (doc) => ({ ...doc, collection: adminCollection }) as TypedUser);
};

export const refuseUnlessTheSchedulerMayPublish = async (
  req: PayloadRequest,
  input: ScheduleInput
) => {
  const user = await schedulingUserOf(req, input);
  const asUser = await createLocalReq({ user }, req.payload);
  const principal = await principalOf(asUser);
  if (principal.kind !== "panel") {
    refused("The user who scheduled this publish may no longer use the admin");
  }
  if (!(await mayPublish(asUser, input))) {
    refused("The user who scheduled this publish may not publish this document");
  }
};
