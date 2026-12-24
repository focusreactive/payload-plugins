/**
 * PKCE: code_verifier and code_challenge for the Authorization Code flow
 */
function base64UrlEncode(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64url");
}

export async function generatePKCE(): Promise<{
  codeVerifier: string;
  codeChallenge: string;
}> {
  const verifier = crypto.getRandomValues(new Uint8Array(32));
  const codeVerifier = base64UrlEncode(verifier);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(codeVerifier));
  const codeChallenge = base64UrlEncode(new Uint8Array(digest));
  return { codeChallenge, codeVerifier };
}
