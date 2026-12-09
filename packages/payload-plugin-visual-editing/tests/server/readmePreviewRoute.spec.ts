// @vitest-environment node
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

import { transformWithEsbuild } from "vite";
import { describe, expect, it, vi } from "vitest";

type Route = (req: Request) => Promise<Response | undefined>;

const README = fileURLToPath(new URL("../../README.md", import.meta.url));
const ROUTE_BLOCK = /```ts\n\/\/ app\/\(frontend\)\/next\/preview\/route\.ts\n([\s\S]*?)```/u;

const documentedRoute = async (user: { collection: string } | null) => {
  const source = ROUTE_BLOCK.exec(readFileSync(README, "utf-8"))?.[1] ?? "";
  const script = source
    .replaceAll(/^import .*$/gmu, "")
    .replace("export async function", "async function");
  const { code } = await transformWithEsbuild(`${script}\nGET;`, "route.ts", { loader: "ts" });
  const enable = vi.fn();
  const redirect = vi.fn();
  const GET = runInNewContext(code, {
    config: {},
    draftMode: async () => ({ enable }),
    redirect,
    getPayload: async () => ({
      auth: async () => ({ user }),
      config: { admin: { user: "users" } },
    }),
    Response,
    URL,
  }) as Route;
  return { GET, enable, redirect };
};

const request = (path: string) =>
  new Request(`http://localhost/next/preview?path=${encodeURIComponent(path)}`);

describe("the preview route the README documents", () => {
  it("does not turn on draft mode for a caller who is not signed in to the admin", async () => {
    for (const user of [null, { collection: "members" }]) {
      const { GET, enable, redirect } = await documentedRoute(user);
      expect((await GET(request("/about")))?.status).toBe(401);
      expect(enable).not.toHaveBeenCalled();
      expect(redirect).not.toHaveBeenCalled();
    }
  });

  it("turns it on for a user of the admin collection and redirects only within the site", async () => {
    const { GET, enable, redirect } = await documentedRoute({ collection: "users" });
    expect((await GET(request("//elsewhere.example")))?.status).toBe(400);
    expect(enable).not.toHaveBeenCalled();
    await GET(request("/about"));
    expect(enable).toHaveBeenCalledOnce();
    expect(redirect).toHaveBeenCalledWith("/about");
  });
});
