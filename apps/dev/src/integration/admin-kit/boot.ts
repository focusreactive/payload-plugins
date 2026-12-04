import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { adminKitPlugin, type AdminKitOptions } from "@focus-reactive/payload-plugin-admin-kit";
import {
  buildConfig,
  type CollectionConfig,
  createLocalReq,
  getPayload,
  type Payload,
  type PayloadRequest,
  type Plugin,
  type TypedUser,
} from "payload";

import { createTestDatabase } from "../../lib/database/resolveAdapter";

export type AdminKitBoot = {
  payload: Payload;
  users: { admin: TypedUser; editor: TypedUser };
  asUser: (
    user: TypedUser,
    searchParams?: ConstructorParameters<typeof URLSearchParams>[0]
  ) => Promise<PayloadRequest>;
  teardown: () => Promise<void>;
};

export const bootAdminKit = async ({
  collections = [],
  plugins = [],
  adminKit = {},
}: {
  collections?: CollectionConfig[];
  plugins?: Plugin[];
  adminKit?: AdminKitOptions;
} = {}): Promise<AdminKitBoot> => {
  const dir = mkdtempSync(join(tmpdir(), "admin-kit-int-"));
  const { db, drop } = createTestDatabase(join(dir, "test.db"));
  const config = await buildConfig({
    secret: "admin-kit-integration-secret",
    db,
    admin: { user: "users" },
    collections: [
      {
        slug: "users",
        auth: true,
        fields: [{ name: "role", type: "select", options: ["admin", "editor"] }],
      },
      ...collections,
    ],
    plugins: [
      adminKitPlugin({
        roles: (user) => [String((user as { role?: string } | null)?.role ?? "")],
        ...adminKit,
      }),
      ...plugins,
    ],
  });
  const payload = await getPayload({
    config,
    key: `admin-kit-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  });

  const createUser = async (email: string, role: string) =>
    ({
      ...(await payload.create({
        collection: "users",
        data: { email, role, password: "password123" } as never,
      })),
      collection: "users",
    }) as TypedUser;
  const users = {
    admin: await createUser("admin@kit.test", "admin"),
    editor: await createUser("editor@kit.test", "editor"),
  };

  const asUser: AdminKitBoot["asUser"] = async (user, init) => {
    const req = await createLocalReq({ user }, payload);
    const searchParams = new URLSearchParams(init);
    return Object.assign(req, {
      searchParams,
      query: Object.fromEntries(searchParams),
    }) as PayloadRequest;
  };

  const teardown = async () => {
    await drop?.(payload);
    await payload.destroy?.();
    rmSync(dir, { recursive: true, force: true });
  };

  return { payload, users, asUser, teardown };
};
