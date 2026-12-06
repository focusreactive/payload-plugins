import type { PayloadRequest } from "payload";

import { caller, system } from "../../src";

declare const req: PayloadRequest;

export async function readsAndWritesTheLargeConfig() {
  const users = system(req, "find or create a user", ["users"]);
  const found = await users.find({ collection: "users", where: { email: { equals: "a" } } });
  const created = await users.create({
    collection: "users",
    data: { email: "a", password: "b", role: "editor" },
  });
  const own = await caller(req).findByID({ collection: "collection-0", id: 1 });
  const titles = await caller(req).find({ collection: "collection-1", select: { title: true } });
  // @ts-expect-error only the selected fields are typed
  const unselected: unknown = titles.docs[0]?.slug;
  const email: string | undefined = found.docs[0]?.email;
  return [email, created.email, own.title, titles.docs[0]?.title, unselected];
}
