// @vitest-environment node
import { getPayload } from "payload";
import type { Pool, PoolClient } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import config from "@/payload.config";
import { runSearch } from "@/lib/search/runSearch";
import { vectorPool } from "@/lib/search/vectorPool";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/cache")>()),
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: <T>(load: T) => load,
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ delete: vi.fn(), get: () => undefined }),
  draftMode: async () => ({ disable: vi.fn(), enable: vi.fn(), isEnabled: false }),
  headers: async () => new Headers(),
}));

let client: PoolClient;
let postId: string;

const findPost = async (query: string) => {
  const { hits } = await runSearch({
    collections: ["post"],
    embedding: null,
    limit: 50,
    locale: "en",
    pool: client as unknown as Pool,
    query,
  });
  return hits.map((hit) => hit.documentId);
};

describe("runSearch text match", () => {
  beforeAll(async () => {
    const payload = await getPayload({ config: await config });
    client = await vectorPool(payload).connect();
    await client.query("BEGIN");
    const { rows } = await client.query<{ id: number }>(
      "INSERT INTO posts (_status) VALUES ('published') RETURNING id"
    );
    postId = String(rows[0].id);
    await client.query(
      "INSERT INTO posts_locales (_parent_id, _locale, title, excerpt) VALUES ($1, 'en', $2, $3)",
      [
        postId,
        "How Halden got forecast accuracy within 8%",
        "Halden Labs replaced a forecast built on memory and feel.",
      ]
    );
  });

  afterAll(async () => {
    await client?.query("ROLLBACK");
    client?.release();
  });

  it("finds a title by a stop word it starts with", async () => {
    expect(await findPost("how")).toContain(postId);
    expect(await findPost("How")).toContain(postId);
  });

  it("finds a title by a word still being typed", async () => {
    expect(await findPost("Hald")).toContain(postId);
    expect(await findPost("how hal")).toContain(postId);
  });

  it("keeps the stemmed match", async () => {
    expect(await findPost("forecasting")).toContain(postId);
  });

  it("does not find a title the words do not start", async () => {
    expect(await findPost("why")).not.toContain(postId);
    expect(await findPost("alden")).not.toContain(postId);
  });
});
