import { timingSafeEqual } from "node:crypto";

import { safeFetch } from "@focus-reactive/payload-plugin-guard";
import { after } from "next/server";

import { loopbackHostOf } from "./loopbackHost";

export const WEBSITE_REVALIDATE_PATH = "/next/revalidate";
export const MAX_REVALIDATED_TAGS = 200;
const MAX_TAG_LENGTH = 300;

export interface RevalidatedTag {
  expireNow: boolean;
  tag: string;
}

export const parseRevalidatedTags = (raw: unknown): RevalidatedTag[] | null => {
  const tags = (raw as { tags?: unknown } | null)?.tags;
  if (!Array.isArray(tags) || tags.length === 0 || tags.length > MAX_REVALIDATED_TAGS) {
    return null;
  }
  const parsed = tags.map((entry: unknown) => {
    const { expireNow, tag } = (entry ?? {}) as Partial<RevalidatedTag>;
    return typeof tag === "string" && tag.length > 0 && tag.length <= MAX_TAG_LENGTH
      ? { expireNow: expireNow === true, tag }
      : null;
  });
  return parsed.every((entry) => entry !== null) ? parsed : null;
};

export const presentsRevalidateSecret = (authorization: string | null): boolean => {
  const secret = process.env.WEBSITE_REVALIDATE_SECRET ?? "";
  const presented = new TextEncoder().encode(authorization ?? "");
  const expected = new TextEncoder().encode(`Bearer ${secret}`);
  return (
    secret !== "" && presented.length === expected.length && timingSafeEqual(presented, expected)
  );
};

const pending = new Map<string, RevalidatedTag>();

const send = async () => {
  const tags = [...pending.values()];
  pending.clear();
  try {
    const website = new URL(process.env.WEBSITE_URL ?? "");
    for (let start = 0; start < tags.length; start += MAX_REVALIDATED_TAGS) {
      const response = await safeFetch(new URL(WEBSITE_REVALIDATE_PATH, website.origin).href, {
        allowedHosts: [website.hostname],
        body: JSON.stringify({ tags: tags.slice(start, start + MAX_REVALIDATED_TAGS) }),
        headers: {
          authorization: `Bearer ${process.env.WEBSITE_REVALIDATE_SECRET ?? ""}`,
          "content-type": "application/json",
        },
        method: "POST",
        ...loopbackHostOf(
          website.hostname,
          "Local development and tests: the Website runs on this machine"
        ),
      });
      if (!response.ok) {
        throw new Error(`the Website answered ${response.status}`);
      }
    }
  } catch (error) {
    console.error(
      JSON.stringify({
        alert: "website-cache-not-revalidated",
        error: error instanceof Error ? error.message : String(error),
        tags: tags.map(({ tag }) => tag),
      })
    );
  }
};

// The Website is another deployment with a cache of its own, so the CMS tells it which tags a change made stale.
export const revalidateWebsiteTag = (entry: RevalidatedTag): void => {
  if (!process.env.WEBSITE_URL) {
    return;
  }
  const first = pending.size === 0;
  const queued = pending.get(entry.tag);
  pending.set(entry.tag, {
    expireNow: entry.expireNow || queued?.expireNow === true,
    tag: entry.tag,
  });
  if (!first) {
    return;
  }
  try {
    // One request for every tag of a change, sent after the response so a save does not wait for the Website.
    after(send);
  } catch {
    // Outside a request, such as a script run with `payload run`, there is no response to wait for.
    void send();
  }
};
