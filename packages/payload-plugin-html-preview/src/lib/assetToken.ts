import { createHmac } from "node:crypto";

import { safeEqual } from "@focus-reactive/payload-plugin-guard";

import { ASSET_TOKEN_TTL_MS } from "./constants.js";

const sign = (secret: string, body: string) =>
  createHmac("sha256", createHmac("sha256", secret).update("html-preview asset token").digest())
    .update(body)
    .digest("base64url");

// The frame has an opaque origin, so its file requests carry no session: a render hands it this
// short-lived token, which names the one site origin its files may come from.
export const signAssetToken = (secret: string, origin: string, now = Date.now()) => {
  const body = `${(now + ASSET_TOKEN_TTL_MS).toString(36)}.${Buffer.from(origin).toString("base64url")}`;
  return `${body}.${sign(secret, body)}`;
};

export const readAssetToken = (secret: string, token: unknown, now = Date.now()) => {
  const parts = typeof token === "string" ? token.split(".") : [];
  const [expires, origin, signature] = parts;
  if (!(parts.length === 3 && expires && origin && signature)) {
    return null;
  }
  if (!safeEqual(signature, sign(secret, `${expires}.${origin}`))) {
    return null;
  }
  return Number.parseInt(expires, 36) > now ? Buffer.from(origin, "base64url").toString() : null;
};
