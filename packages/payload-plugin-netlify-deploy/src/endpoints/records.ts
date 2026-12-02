import { project, publicUser, type PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";
import type { CollectionSlug, PayloadRequest } from "payload";

import { BUILDS_SLUG, LOCKS_SLUG, START_LOCK_MS } from "../lib/constants.js";
import type { BuildRecord } from "../lib/status.js";

type System = PanelHandlerArgs<unknown>["system"];
type Caller = PanelHandlerArgs<unknown>["caller"];
type Id = number | string;

const LOCKS = LOCKS_SLUG as CollectionSlug;
const BUILDS = BUILDS_SLUG as CollectionSlug;

const createLock = async (system: System, site: string) => {
  try {
    const lock = await system("take the per-site start lock; only the plugin writes it").create({
      collection: LOCKS,
      data: { site } as never,
      depth: 0,
    });
    return project(lock, ({ id }) => id as Id);
  } catch {
    return null;
  }
};

export const releaseLock = async (system: System, id: Id) => {
  await system("remove a start lock the plugin took")
    .delete({ collection: LOCKS, id })
    .catch(() => undefined);
};

// The unique `site` column makes taking the lock one atomic insert. A lock older than
// START_LOCK_MS is left over from a start that never finished; it is removed by its id, so two
// requests that both find it stale cannot remove a fresh lock, and only one of them inserts again.
export const acquireLock = async (system: System, site: string): Promise<Id | null> => {
  const taken = await createLock(system, site);
  if (taken !== null) {
    return taken;
  }
  const held = await system("read the per-site start lock to see if it is stale").find({
    collection: LOCKS,
    where: { site: { equals: site } },
    limit: 1,
    depth: 0,
  });
  const stale = project(held, ({ docs }) =>
    docs
      .map((doc) => doc as { id: Id; createdAt: string })
      .find((doc) => Date.now() - Date.parse(doc.createdAt) >= START_LOCK_MS)
  );
  if (!stale) {
    return null;
  }
  await releaseLock(system, stale.id);
  return await createLock(system, site);
};

export const recordBuild = async (system: System, deployId: string, startedBy: Id) => {
  await system("record which user started a build, so the panel can tell its own builds").create({
    collection: BUILDS,
    data: { deployId, startedBy } as never,
    depth: 0,
  });
};

export const forgetBuild = async (system: System, deployId: string) => {
  const found = await system("find the record of a discarded build").find({
    collection: BUILDS,
    where: { deployId: { equals: deployId } },
    limit: 1,
    depth: 0,
  });
  const id = project(found, ({ docs }) => (docs[0] as { id: Id } | undefined)?.id);
  if (id !== undefined) {
    await system("remove the record of a discarded build")
      .delete({ collection: BUILDS, id })
      .catch(() => undefined);
  }
};

// The collection's title field, unless it is the id or an email: a name is shown to other users.
const nameFieldOf = (req: PayloadRequest) => {
  const users = req.payload.collections[req.payload.config.admin.user as CollectionSlug]?.config;
  const title = users?.admin?.useAsTitle;
  const field = users?.flattenedFields.find((entry) => entry.name === title);
  return title && title !== "id" && field && field.type !== "email" ? title : null;
};

// Who started each build, read as the caller: a user the caller may not read stays unnamed.
export const recordsOf = async (
  { req, caller, system }: { req: PayloadRequest; caller: Caller; system: System },
  deployIds: string[]
): Promise<BuildRecord[]> => {
  if (deployIds.length === 0) {
    return [];
  }
  const found = await system("read which of the listed builds were started here").find({
    collection: BUILDS,
    where: { deployId: { in: deployIds } },
    limit: deployIds.length,
    depth: 0,
  });
  const starters = project(found, ({ docs }) =>
    Object.fromEntries(
      docs.map((doc) => {
        const { deployId, startedBy } = doc as unknown as { deployId: string; startedBy: Id };
        return [deployId, startedBy];
      })
    )
  );
  const nameField = nameFieldOf(req);
  const users = req.payload.config.admin.user as CollectionSlug;
  const nameOf = async (id: Id) => {
    if (!nameField) {
      return null;
    }
    const user = await caller.findByID({ collection: users, id, depth: 0 }).catch(() => null);
    return publicUser(user as { id: Id } | null, nameField)?.name ?? null;
  };
  return await Promise.all(
    deployIds.map(async (deployId) => {
      const startedBy = Object.hasOwn(starters, deployId) ? starters[deployId] : undefined;
      return startedBy === undefined ? null : { by: await nameOf(startedBy) };
    })
  );
};
