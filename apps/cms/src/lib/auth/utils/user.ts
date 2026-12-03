import { system } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";

import type { ProvisionedRole } from "@/lib/auth/oidc/config";
import type { User } from "@/payload-types";

export interface SSOUserInput {
  email: string;
  displayName: string;
}

/** Returns the account with this email, creating it with the given non-admin role on first sign-in. */
export async function findOrCreateSsoUser(
  req: PayloadRequest,
  { email, displayName }: SSOUserInput,
  role: ProvisionedRole
): Promise<User> {
  const users = system(
    req,
    "SSO sign-in of a verified, allow-listed identity, which has no user to act as yet",
    ["users"]
  );
  const { docs } = await users.find({
    collection: "users",
    limit: 1,
    where: { email: { equals: email } },
  });
  if (docs[0]) {
    return docs[0];
  }

  const user = await users.create({
    collection: "users",
    data: { email, name: displayName, password: crypto.randomUUID() + crypto.randomUUID(), role },
  });
  req.payload.logger.info(`New ${role} account created via SSO: ${email}`);
  return user;
}
