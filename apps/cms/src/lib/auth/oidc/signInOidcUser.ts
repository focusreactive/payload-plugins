import { withAuditActor, type AuditActorInput } from "@focus-reactive/payload-plugin-audit-log";
import { createLocalReq, type Payload } from "payload";

import { logOidcLogin } from "@/lib/auth/oidc/logOidcLogin";
import type { ProvisionedRole } from "@/lib/auth/oidc/config";
import { findOrCreateSsoUser, type SSOUserInput } from "@/lib/auth/utils/user";
import type { User } from "@/payload-types";

export const OIDC_PROVISIONING_ACTOR: AuditActorInput = { label: "oidc", type: "system" };

export async function signInOidcUser<Session>({
  payload,
  identity,
  role,
  startSession,
  headers,
}: {
  payload: Payload;
  identity: SSOUserInput;
  role: ProvisionedRole;
  startSession: (user: User) => Promise<Session>;
  headers: Headers;
}): Promise<{ user: User; session: Session }> {
  const signedIn = await withAuditActor(OIDC_PROVISIONING_ACTOR, async () => {
    const user = await findOrCreateSsoUser(await createLocalReq({}, payload), identity, role);
    return { user, session: await startSession(user) };
  });
  await logOidcLogin(payload, signedIn.user, headers);
  return signedIn;
}
