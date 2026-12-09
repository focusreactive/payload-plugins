import { system } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";

import type { ProvisionedRole } from "@/lib/auth/oidc/config";
import type { User } from "@/payload-types";

export interface SSOUserInput {
  email: string;
  displayName: string;
  subject: string;
}

export class SsoSubjectMismatchError extends Error {}

export async function findOrCreateSsoUser(
  req: PayloadRequest,
  { email, displayName, subject }: SSOUserInput,
  role: ProvisionedRole
): Promise<User> {
  const users = system(
    req,
    "SSO sign-in of a verified, allow-listed identity, which has no user to act as yet",
    ["users"]
  );
  const bySubject = await users.find({
    collection: "users",
    limit: 1,
    where: { ssoSubject: { equals: subject } },
  });
  if (bySubject.docs[0]) {
    return bySubject.docs[0];
  }

  const byEmail = await users.find({
    collection: "users",
    limit: 1,
    where: { email: { equals: email } },
  });
  const existing = byEmail.docs[0];
  if (existing?.ssoSubject) {
    throw new SsoSubjectMismatchError(`Account ${email} is linked to another identity`);
  }
  if (existing) {
    return await users.update({
      collection: "users",
      data: { ssoSubject: subject },
      id: existing.id,
    });
  }

  const user = await users.create({
    collection: "users",
    data: {
      email,
      name: displayName,
      password: crypto.randomUUID() + crypto.randomUUID(),
      role,
      ssoSubject: subject,
    },
  });
  req.payload.logger.info(`New ${role} account created via SSO: ${email}`);
  return user;
}
