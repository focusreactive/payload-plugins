import { existsSync } from "node:fs";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { Answers } from "./prompts.js";
import { fetchTemplate } from "./scaffold.js";
import { applyTransforms } from "./transforms.js";
import { readTemplatePackages } from "./versions.js";

type Manifest = {
  name: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};

const REPOSITORY = fileURLToPath(new URL("../../..", import.meta.url));
const PLATFORM_VARIABLE = /^(?:CI|NODE_ENV|VERCEL_[A-Z_]+)$/u;
const SOURCE_FILE = /\.(?:ts|tsx|mts|mjs)$/u;

let project: string;

const filesIn = async (dir: string, accept: (path: string) => boolean) =>
  (await readdir(dir, { recursive: true }))
    .filter((path) => !path.split("/").includes("node_modules") && accept(path))
    .map((path) => join(dir, path));

const manifestsOf = async (root: string) =>
  Promise.all(
    (await filesIn(root, (path) => path.endsWith("package.json"))).map(
      async (file) => JSON.parse(await readFile(file, "utf-8")) as Manifest
    )
  );

const dependenciesOf = (manifest: Manifest) =>
  Object.entries({ ...manifest.dependencies, ...manifest.devDependencies });

const keysOfEnvFile = (text: string) =>
  new Set([...text.matchAll(/^#? ?([A-Z][A-Z0-9_]*)=/gmu)].flatMap(([, key]) => key ?? []));

const envKeysReadBy = async (dir: string) => {
  const keys = new Set<string>();
  for (const file of await filesIn(dir, (path) => SOURCE_FILE.test(path))) {
    const code = (await readFile(file, "utf-8"))
      .split("\n")
      .filter((line) => !line.trimStart().startsWith("//"))
      .join("\n");
    for (const [, key] of code.matchAll(/process\.env\.([A-Z][A-Z0-9_]*)/gu)) {
      if (key && !PLATFORM_VARIABLE.test(key)) keys.add(key);
    }
  }
  return keys;
};

const sorted = (keys: Iterable<string>) => [...keys].sort();

beforeAll(async () => {
  vi.stubGlobal("fetch", (url: string | URL) => {
    const [, name, version] =
      url.toString().match(/^https:\/\/registry\.npmjs\.org\/(.+)\/([^/]+)$/u) ?? [];
    if (!(name && version)) throw new Error(`Unexpected request to ${url.toString()}`);
    return Response.json({ version });
  });
  project = join(await mkdtemp(join(tmpdir(), "create-ideal-cms-repo-")), "acme");
  const answers: Answers = {
    projectName: "acme",
    targetDir: project,
    primaryColor: "#ff5b1f",
    databaseUrl: "postgres://127.0.0.1:5432/acme",
    publicServerUrl: "http://localhost:3333",
    openaiApiKey: "sk-not-a-real-key",
    blobToken: "vercel_blob_rw_not_a_real_token",
    oidcIssuer: "https://idp.example.com",
    oidcClientId: "client",
    oidcClientSecret: "not-a-real-secret",
    oidcAllowedEmailDomains: "example.com",
    initGit: false,
    packageManager: "skip",
    source: { kind: "local", path: REPOSITORY },
    runInitialMigration: false,
  };
  const versions = await fetchTemplate(project, answers.source);
  await applyTransforms(answers, versions);
}, 120_000);

afterAll(async () => {
  vi.unstubAllGlobals();
  await rm(join(project, ".."), { recursive: true, force: true });
});

describe("a project scaffolded from this repository", () => {
  it("refers only to workspace packages that the scaffold keeps", async () => {
    const manifests = await manifestsOf(project);
    const kept = new Set(manifests.map(({ name }) => name));
    const missing = manifests.flatMap((manifest) =>
      dependenciesOf(manifest)
        .filter(([name, range]) => range.startsWith("workspace:") && !kept.has(name))
        .map(([name]) => `${manifest.name} -> ${name}`)
    );

    expect(missing).toEqual([]);
  });

  it("declares every package that apps/cms imports from this repository", async () => {
    const cms = join(project, "apps/cms");
    const { dependencies = {} } = JSON.parse(
      await readFile(join(cms, "package.json"), "utf-8")
    ) as Manifest;
    const imported = new Set<string>();
    for (const file of await filesIn(join(cms, "src"), (path) => SOURCE_FILE.test(path))) {
      const code = await readFile(file, "utf-8");
      for (const [, name] of code.matchAll(/from "(@focus-reactive\/[a-z-]+)/gu)) {
        if (name) imported.add(name);
      }
    }

    expect(sorted(imported).filter((name) => !(name in dependencies))).toEqual([]);
  });

  it("writes only .env keys that apps/cms documents, and documents exactly what it reads", async () => {
    const cms = join(project, "apps/cms");
    const documented = keysOfEnvFile(await readFile(join(cms, ".env.example"), "utf-8"));
    const written = keysOfEnvFile(await readFile(join(cms, ".env"), "utf-8"));

    expect(sorted(written).filter((key) => !documented.has(key))).toEqual([]);
    expect(sorted(documented)).toEqual(sorted(await envKeysReadBy(join(cms, "src"))));
  });

  it("keeps private packages as source, the admin kit aside, and takes published ones from npm", async () => {
    const { dependencies = {} } = JSON.parse(
      await readFile(join(project, "apps/cms/package.json"), "utf-8")
    ) as Manifest;
    for (const pkg of await readTemplatePackages(REPOSITORY)) {
      expect(existsSync(join(project, pkg.dir)), pkg.name).toBe(
        Boolean(pkg.private) && pkg.dir !== "packages/payload-plugin-admin-kit"
      );
      if (!pkg.private && pkg.name in dependencies) {
        expect(dependencies[pkg.name], pkg.name).not.toMatch(/^workspace:/u);
      }
    }
    expect(existsSync(join(project, "apps/cms/src/access.policy.ts"))).toBe(true);
  });
});
