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
  // security-allow local-api: sign-in has no user yet; the caller has verified an allow-listed identity
  const { docs } = await req.payload.find({
    collection: "users",
    depth: 0,
    limit: 1,
    overrideAccess: true,
    req,
    where: { email: { equals: email } },
  });
  if (docs[0]) {
    return docs[0];
  }

  // security-allow local-api: first sign-in of a verified, allow-listed identity, never with the admin role
  const user = await req.payload.create({
    collection: "users",
    data: { email, name: displayName, password: crypto.randomUUID() + crypto.randomUUID(), role },
    depth: 0,
    overrideAccess: true,
    req,
  });
  req.payload.logger.info(`New ${role} account created via SSO: ${email}`);
  return user;
}
