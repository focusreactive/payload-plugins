import { createLocalReq, executeAuthStrategies, handleEndpoints, type Payload } from "payload";
import type { PayloadRequest } from "payload";

import type { TranslatorGate } from "@focus-reactive/payload-plugin-translator";

import { buildTestCollections } from "./testCollections";

type GuardedTarget = (props: Record<string, unknown>, collaborators: unknown) => Promise<unknown>;

export const PROBE_TARGET = "/components/Probe";

export const usersWithHiddenField = () =>
  buildTestCollections().map((collection) =>
    collection.slug === "users"
      ? {
          ...collection,
          fields: [
            { name: "roles", type: "select" as const, hasMany: true, options: ["admin", "staff"] },
            {
              name: "internalFlag",
              type: "text" as const,
              access: {
                read: ({ req }: { req: PayloadRequest }) =>
                  ((req.user as { roles?: string[] } | null)?.roles ?? []).includes("admin"),
              },
            },
          ],
        }
      : collection
  );

export const newScope = () => {
  const holder = new Map<unknown, unknown>();
  return () => holder;
};

export const livePanelCollaborators = (scope = newScope()) => ({
  scope,
  authenticate: executeAuthStrategies,
  buildRequest: createLocalReq,
});

export async function renderGuardedProbe(
  payload: Payload,
  guardedTarget: GuardedTarget,
  gate: TranslatorGate,
  collaborators: unknown = livePanelCollaborators(),
  extra: Record<string, unknown> = {}
): Promise<unknown> {
  (payload as unknown as { importMap: unknown }).importMap = {
    [`${PROBE_TARGET}#default`]: async () => null,
  };
  return await guardedTarget(
    { target: { path: PROBE_TARGET }, gate, props: {}, payload, ...extra },
    collaborators
  );
}

export const tokenOf = async (
  payload: Payload,
  email: string,
  data: Record<string, unknown> = {}
): Promise<{ id: string | number; token: string }> => {
  const user = await payload.create({
    collection: "users" as const,
    data: { email, password: "pw123456", ...data } as never,
    overrideAccess: true,
  });
  const { token } = await payload.login({
    collection: "users" as const,
    data: { email, password: "pw123456" },
  });
  return { id: user.id, token: token as string };
};

export const callRoute = async (payload: Payload, path: string, token: string): Promise<Response> =>
  await handleEndpoints({
    config: payload.config,
    request: new Request(`http://localhost/api${path}`, {
      headers: { authorization: `JWT ${token}` },
    }),
  });

export const usersLoggingOneRowPerRequest = () =>
  buildTestCollections().map((collection) =>
    collection.slug === "users"
      ? {
          ...collection,
          hooks: {
            afterRead: [
              async ({ doc, req }: { doc: unknown; req: PayloadRequest }) => {
                if (req.context.loggedARead) return doc;
                req.context.loggedARead = true;
                await req.payload.create({
                  collection: "gate-log" as "users",
                  data: { gate: (req.context.who as string | undefined) ?? "elsewhere" } as never,
                  req,
                });
                return doc;
              },
            ],
          },
        }
      : collection
  );
