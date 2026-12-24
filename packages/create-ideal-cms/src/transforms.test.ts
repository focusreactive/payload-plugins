import { mkdtemp, readFile, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { parse } from "dotenv";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { Answers } from "./prompts.js";
import { writeTemplateFixture } from "./templateFixture.js";
import { applyTransforms, escapeEnvValue } from "./transforms.js";

const SECRETS = ["PAYLOAD_SECRET", "CRON_SECRET"] as const;

const scaffold = async () => {
  const targetDir = await mkdtemp(join(tmpdir(), "create-ideal-cms-"));
  await writeTemplateFixture(targetDir);
  const answers: Answers = {
    projectName: "acme",
    targetDir,
    primaryColor: "#ff5b1f",
    databaseUrl: "postgres://127.0.0.1:5432/acme",
    publicServerUrl: "http://localhost:3333",
    openaiApiKey: "",
    blobToken: "",
    oidcIssuer: "",
    oidcClientId: "",
    oidcClientSecret: "",
    oidcAllowedEmailDomains: "",
    initGit: false,
    packageManager: "skip",
    source: { kind: "local", path: targetDir },
    runInitialMigration: false,
  };
  await applyTransforms(answers, {});
  const envFile = join(targetDir, "apps/cms/.env");
  const env = await readFile(envFile, "utf-8");
  const secrets = SECRETS.map((key) => env.match(new RegExp(`^${key}='([^']*)'$`, "mu"))?.[1]);
  return { envFile, secrets };
};

beforeAll(() => {
  vi.stubGlobal("fetch", (url: string | URL) => {
    throw new Error(`Unexpected request to ${url.toString()}`);
  });
});

afterAll(() => {
  vi.unstubAllGlobals();
});

describe("the generated apps/cms/.env", () => {
  it("holds an independent random secret for Payload and cron", async () => {
    const first = await scaffold();
    const second = await scaffold();

    for (const secret of [...first.secrets, ...second.secrets]) {
      expect(secret).toMatch(/^[0-9a-f]{64}$/u);
    }
    expect(new Set([...first.secrets, ...second.secrets]).size).toBe(4);
  });

  it("is readable by its owner only", async () => {
    const { envFile } = await scaffold();
    expect((await stat(envFile)).mode & 0o777).toBe(0o600);
  });
});

describe("escapeEnvValue", () => {
  it.each([
    "postgres://user:p@ss#w0rd@127.0.0.1:5432/acme",
    "it's",
    'say "hi"',
    "back`tick",
    'it\'s "quoted"',
    "ends with a backslash\\",
    "literal \\n sequence",
    "  padded  ",
    "key=value # not a comment",
    "",
  ])("round-trips %j through dotenv", (value) => {
    const parsed = parse(`KEY=${escapeEnvValue(value)}\nNEXT=after\n`);

    expect(parsed).toEqual({ KEY: value, NEXT: "after" });
  });

  it("refuses a value that no dotenv quote can hold", () => {
    expect(() => escapeEnvValue("a'b\"c`d")).toThrow(/cannot contain/u);
  });
});
