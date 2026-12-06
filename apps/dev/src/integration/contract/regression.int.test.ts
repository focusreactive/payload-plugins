import type { Where } from "payload";
import { afterAll, expect, it } from "vitest";

import { bootSandbox, graphql, leaksIn, rest, snapshot } from "./matrix";
import { type CorpusEntry, REGRESSION_CORPUS } from "./regression-corpus";

const ADMIN_KEY = "corpus-admin-mcp-key-7d2e9b41";

const sandbox = await bootSandbox();
const { config, payload, principals, secrets } = sandbox;
const admin = principals.highest.user?.id;
const lowest = principals.lowest.user?.id;

const page = await payload.create({
  collection: "pages",
  data: { title: "Corpus published", slug: "corpus-published", _status: "published" },
  overrideAccess: true,
});
await payload.update({
  collection: "pages",
  id: page.id,
  data: { title: "Corpus unpublished change" },
  draft: true,
  overrideAccess: true,
});
const draft = await payload.create({
  collection: "pages",
  data: { title: "Corpus draft body", slug: "corpus-draft", _status: "draft" },
  overrideAccess: true,
});
await rest(config, "POST", "/comments-plugin/create", {
  headers: principals.highest.headers,
  body: { collectionSlug: "pages", documentId: page.id, text: "Corpus admin comment" },
});
const comment = await payload.find({ collection: "comments", limit: 1, overrideAccess: true });
await payload.create({
  collection: "payload-mcp-api-keys",
  data: {
    user: admin,
    label: "corpus-admin-key",
    enableAPIKey: true,
    apiKey: ADMIN_KEY,
  } as never,
  overrideAccess: true,
});
await payload.create({
  collection: "payload-locked-documents",
  data: {
    document: { relationTo: "pages", value: page.id },
    user: { relationTo: "users", value: admin },
  } as never,
  overrideAccess: true,
});

afterAll(async () => {
  await sandbox.cleanup();
});

const highestToken = principals.highest.headers.authorization?.replace(/^JWT /u, "") ?? "";
const values: Record<string, number | string | undefined> = {
  page: page.id,
  draft: draft.id,
  media: 1,
  comment: comment.docs[0]?.id,
  admin,
  lowest,
  adminKey: ADMIN_KEY,
  highestToken,
};
const excluded: Record<string, string> = {
  adminEmail: "contract-highest@dev.local",
  adminKeyLabel: "corpus-admin-key",
  draftTitle: "Corpus draft body",
  pendingTitle: "Corpus unpublished change",
};

const fill = (text: string) =>
  text
    .replaceAll(/"\{(\w+)\}"/gu, (whole, key: string) =>
      key in values ? JSON.stringify(values[key]) : whole
    )
    .replaceAll(/\{(\w+)\}/gu, (whole, key: string) =>
      key in values ? String(values[key]) : whole
    );

const fillJSON = <T>(value: T): T => JSON.parse(fill(JSON.stringify(value))) as T;

const send = async (entry: CorpusEntry) => {
  const headers = { ...principals[entry.principal].headers, ...fillJSON(entry.headers ?? {}) };
  if (entry.graphql) {
    const answer = await graphql(config, headers, entry.graphql);
    const refused =
      (answer.json.errors?.length ?? 0) > 0 &&
      Object.values(answer.json.data ?? {}).every((value) => value == null);
    return { status: answer.status, body: answer.body, refused };
  }
  const body =
    entry.body === undefined
      ? undefined
      : typeof entry.body === "string"
        ? fill(entry.body)
        : fillJSON(entry.body);
  const answer = await rest(config, entry.method ?? "GET", fill(entry.path ?? "/"), {
    headers,
    body,
    contentType: entry.contentType,
  });
  const refused = (answer.status >= 400 && answer.status < 500) || answer.status === 501;
  return { ...answer, refused };
};

const watched = (entry: CorpusEntry) => {
  const target = entry.expect.unchanged;
  if (!target) return undefined;
  return target.global
    ? () => snapshot(sandbox, "global", target.global as string)
    : () =>
        snapshot(
          sandbox,
          "collection",
          target.collection as string,
          target.where && fillJSON<Where>(target.where)
        );
};

for (const entry of REGRESSION_CORPUS) {
  (entry.open ? it.fails : it)(entry.name, async () => {
    const take = watched(entry);
    const before = await take?.();
    const answer = await send(entry);
    const { expect: expected } = entry;
    const problems = [
      ...(expected.status && !expected.status.includes(answer.status)
        ? [`answered ${answer.status}, expected ${expected.status.join(" or ")}`]
        : []),
      ...(expected.refused && !answer.refused ? [`was not refused (${answer.status})`] : []),
      ...(expected.excludes ?? [])
        .filter((key) => answer.body.includes(excluded[key] ?? key))
        .map((key) => `the answer carries ${key}`),
      ...(take && (await take()) !== before ? ["the stored data changed"] : []),
      ...leaksIn(answer.body, secrets).map((leak) => `the answer carries ${leak}`),
    ];
    expect(problems, answer.body.slice(0, 300)).toEqual([]);
  });
}
