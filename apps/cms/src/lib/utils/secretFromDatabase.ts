import { scryptSync } from "node:crypto";

const NEON_HOST_SUFFIX = ".neon.tech";
const KEY_BYTES = 32;

const generatedPasswordOf = (databaseUrl: string) => {
  if (!URL.canParse(databaseUrl)) {
    return "";
  }
  const { hostname, password } = new URL(databaseUrl);
  return hostname.endsWith(NEON_HOST_SUFFIX) ? password : "";
};

export const secretFromDatabase = (databaseUrl = ""): string => {
  const password = generatedPasswordOf(databaseUrl);
  return password && scryptSync(password, "PAYLOAD_SECRET", KEY_BYTES).toString("hex");
};
