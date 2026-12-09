import { execFileSync } from "node:child_process";
import { createReadStream, existsSync, readFileSync } from "node:fs";
import { mkdtemp, readdir, readFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { templateSource } from "./prompts.js";
import { fetchTemplate } from "./scaffold.js";
import { writeTemplateFixture } from "./templateFixture.js";

const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf-8")
) as { version: string };

const COMMIT = "0123456789abcdef0123456789abcdef01234567";

const work = await mkdtemp(join(tmpdir(), "create-ideal-cms-"));
const template = join(work, "template");

const expectPrunedProject = async (dir: string) => {
  expect(await readdir(join(dir, "packages"))).toEqual([
    "payload-plugin-guard",
    "security-check",
    "tailwind-config",
  ]);
  expect(existsSync(join(dir, "apps/dev"))).toBe(false);
  expect(existsSync(join(dir, ".releaserc.json"))).toBe(false);
  expect(await readdir(join(dir, ".github"))).toEqual(["workflows"]);
  expect(await readdir(join(dir, ".github/workflows"))).toEqual([
    "cleanup-neon-preview-branch.yml",
  ]);
  expect(existsSync(join(dir, "apps/cms/.env"))).toBe(false);
  expect(await readFile(join(dir, "apps/cms/src/access.policy.ts"), "utf-8")).toContain(
    "defineAccessPolicy"
  );
  expect(await readFile(join(dir, "apps/cms/src/payload.config.ts"), "utf-8")).toContain(
    "withAccessPolicy(accessPolicy"
  );
  expect(await readdir(join(dir, "apps/cms/src/lib/database/migrations"))).toEqual(["index.ts"]);
};

beforeAll(async () => {
  await writeTemplateFixture(template);
  vi.stubGlobal("fetch", (url: string | URL) => {
    throw new Error(`Unexpected request to ${url.toString()}`);
  });
});

afterAll(() => {
  vi.unstubAllGlobals();
});

describe("fetchTemplate from a local checkout", () => {
  it("prunes published packages and demo apps but keeps the access policy", async () => {
    const target = join(work, "local-project");
    const versions = await fetchTemplate(target, templateSource({ fromLocal: template }));

    expect(versions).toEqual({
      "@focus-reactive/payload-plugin-seo": "1.2.3",
      "create-ideal-cms": "9.9.9",
    });
    await expectPrunedProject(target);
  });
});

describe("fetchTemplate from GitHub", () => {
  const requested: string[] = [];
  let server: Server;

  beforeAll(async () => {
    // giget 3 downloads with the global fetch; point it at the local server below instead of the stub.
    vi.unstubAllGlobals();
    const stage = join(work, "stage");
    execFileSync("mkdir", ["-p", stage]);
    execFileSync("cp", ["-R", template, join(stage, "focusreactive-payload-plugins-abc123")]);
    const tarball = join(work, "template.tar.gz");
    execFileSync("tar", ["-czf", tarball, "-C", stage, "focusreactive-payload-plugins-abc123"], {
      env: { ...process.env, COPYFILE_DISABLE: "1" },
    });

    server = createServer((req, res) => {
      requested.push(`${req.method} ${req.url}`);
      if (req.url?.endsWith("/commits/missing")) {
        res.writeHead(404, { "content-type": "application/json" }).end("{}");
      } else if (req.url?.includes("/commits/")) {
        res.writeHead(200, { "content-type": "text/plain" }).end(COMMIT);
      } else if (req.method === "GET") {
        res.writeHead(200, { "content-type": "application/x-gzip" });
        createReadStream(tarball).pipe(res);
      } else {
        res.writeHead(200).end();
      }
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    vi.stubEnv("GIGET_GITHUB_URL", `http://127.0.0.1:${port}`);
    vi.stubEnv("XDG_CACHE_HOME", join(work, "cache"));
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    await new Promise((resolve) => server.close(resolve));
  });

  it("downloads the commit that this CLI's release tag points to and prunes it like a local checkout", async () => {
    const target = join(work, "github-project");
    await fetchTemplate(target, templateSource({}));

    expect(requested).toContain(
      `GET /repos/focusreactive/payload-plugins/commits/create-ideal-cms%40${version}`
    );
    expect(requested).toContain(`GET /repos/focusreactive/payload-plugins/tarball/${COMMIT}`);
    expect(requested.some((entry) => entry.includes(`/tarball/create-ideal-cms@`))).toBe(false);
    await expectPrunedProject(target);
  });

  it("fails without downloading when the ref does not resolve to a commit", async () => {
    requested.length = 0;
    await expect(
      fetchTemplate(join(work, "unresolved-project"), { kind: "github", ref: "missing" })
    ).rejects.toThrow(/Could not resolve/u);
    expect(requested.some((entry) => entry.includes("/tarball/"))).toBe(false);
  });
});
