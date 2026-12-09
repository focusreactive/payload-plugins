export interface OIDCUserClaims {
  sub: string;
  email: string | null;
  emailVerified: boolean;
  name: string | null;
  nonce: string | null;
}

const isVerified = (value: unknown) => value === true || value === "true";

export function claimsOf(body: Record<string, unknown>): OIDCUserClaims {
  const name = body.name ?? body.preferred_username;
  return {
    email: typeof body.email === "string" ? body.email.toLowerCase() : null,
    emailVerified: isVerified(body.email_verified),
    name: typeof name === "string" ? name : null,
    nonce: typeof body.nonce === "string" ? body.nonce : null,
    sub: typeof body.sub === "string" ? body.sub : "",
  };
}
