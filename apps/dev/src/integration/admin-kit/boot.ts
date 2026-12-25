import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { adminKitPlugin, type AdminKitOptions } from "@focus-reactive/payload-plugin-admin-kit";
import { gate, withAccessPolicy } from "@focus-reactive/payload-plugin-guard";
import {
  buildConfig,
  type CollectionConfig,
  type Config,
  createLocalReq,
  getPayload,
  type Payload,
  type PayloadRequest,
  type Plugin,
  type TypedUser,
} from "payload";

import { createTestDatabase } from "../../lib/database/resolveAdapter";
import { keptAccessPolicy } from "../keptAccessPolicy";

export type AdminKitBoot = {
  payload: Payload;
  users: { admin: TypedUser; editor: TypedUser };
  asUser: (
    user: TypedUser,
    searchParams?: ConstructorParameters<typeof URLSearchParams>[0]
  ) => Promise<PayloadRequest>;
  teardown: () => Promise<void>;
};

type Policy = Parameters<typeof keptAccessPolicy>[1];

const isUser = gate(({ req }) => req.user?.collection === "users");
const everyUser = { search: isUser, customizeDashboard: isUser, personalizeSidebar: isUser };

export const withBody = (req: PayloadRequest, text: string): PayloadRequest =>
  Object.assign(req, {
    method: "POST",
    headers: new Headers({ "content-type": "application/json" }),
    body: new Blob([text]).stream(),
  });

export const bootAdminKit = async ({
  collections = [],
  plugins = [],
  adminKit = {},
  policy = { plugins: {} },
  localization,
  capabilities = {},
}: {
  collections?: CollectionConfig[];
  plugins?: Plugin[];
  adminKit?: AdminKitOptions;
  policy?: Policy;
  localization?: Config["localization"];
  capabilities?: Partial<typeof everyUser>;
} = {}): Promise<AdminKitBoot> => {
  const access = { ...everyUser, ...capabilities };
  const dir = mkdtempSync(join(tmpdir(), "admin-kit-int-"));
  const { db, drop } = createTestDatabase(join(dir, "test.db"));
  const built = buildConfig({
    secret: "admin-kit-integration-secret",
    db,
    admin: { user: "users" },
    queryPresets: { access: {}, constraints: {}, filterConstraints: ({ options }) => options },
    ...(localization ? { localization } : {}),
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
        access,
      }),
      ...plugins,
    ],
  });
  const config = await withAccessPolicy(
    keptAccessPolicy(await built, {
      ...policy,
      plugins: { ...policy.plugins, "admin-kit": access },
    }),
    built
  );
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
