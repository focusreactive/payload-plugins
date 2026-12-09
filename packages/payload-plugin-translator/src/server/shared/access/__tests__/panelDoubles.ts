import { vi } from "vitest";
import type { Payload, PayloadRequest } from "payload";

import type { PanelCollaborators } from "../PanelCollaborators.types.js";

export const newRequestScope = (): PanelCollaborators["scope"] => {
  const holder = new Map<unknown, unknown>();
  return () => holder;
};

export const USER = { id: "u1", collection: "users", _strategy: "local-jwt" };

export const payloadWith = (localization: unknown = false): Payload =>
  ({ config: { localization }, auth: vi.fn() }) as unknown as Payload;

type Doubles = {
  user?: unknown;
  scope?: PanelCollaborators["scope"];
  localization?: unknown;
};

export const collaboratorsWith = ({ user = USER, scope }: Doubles = {}) => {
  const authenticate = vi.fn().mockResolvedValue({ user });
  const built: { options: Record<string, unknown>; req: PayloadRequest }[] = [];
  const buildRequest = vi.fn(async (options: Record<string, unknown>) => {
    const req = {
      user: options.user,
      locale: "en",
      fallbackLocale: "en",
      payloadAPI: "local",
      context: {},
      ...(options.req as object),
    } as unknown as PayloadRequest;
    built.push({ options, req });
    return req;
  });
  const collaborators = {
    scope: scope ?? newRequestScope(),
    authenticate,
    buildRequest,
  } as unknown as PanelCollaborators;
  return { collaborators, authenticate, buildRequest, built };
};
