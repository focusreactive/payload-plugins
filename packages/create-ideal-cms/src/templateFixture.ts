import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const FILES: Record<string, string> = {
  "package.json": JSON.stringify({
    name: "payload-plugins",
    private: true,
    scripts: { release: "multi-semantic-release", prepare: "lefthook install" },
    devDependencies: { "multi-semantic-release": "3.0.0" },
  }),
  ".releaserc.json": "{}",
  ".github/workflows/release.yml": "name: Release\n",
  ".github/workflows/cleanup-neon-preview-branch.yml": "name: Cleanup Neon preview branch\n",
  "apps/cms/package.json": JSON.stringify({
    name: "cms",
    dependencies: {
      "@focus-reactive/payload-plugin-guard": "workspace:*",
      "@focus-reactive/payload-plugin-seo": "workspace:*",
    },
  }),
  "apps/cms/.env": "PAYLOAD_SECRET=from-the-template\n",
  "apps/cms/src/access.policy.ts": "export const accessPolicy = defineAccessPolicy({});\n",
  "apps/cms/src/payload.config.ts":
    "export default withAccessPolicy(accessPolicy, buildConfig({}));\n",
  "apps/cms/src/lib/database/migrations/20260101_init.ts": "export const up = () => {};\n",
  "apps/cms/src/lib/database/migrations/index.ts": "export const migrations = [init];\n",
  "apps/dev/package.json": JSON.stringify({ name: "dev", private: true }),
  "packages/create-ideal-cms/package.json": JSON.stringify({
    name: "create-ideal-cms",
    version: "9.9.9",
  }),
  "packages/payload-plugin-seo/package.json": JSON.stringify({
    name: "@focus-reactive/payload-plugin-seo",
    version: "1.2.3",
  }),
  "packages/payload-plugin-guard/package.json": JSON.stringify({
    name: "@focus-reactive/payload-plugin-guard",
    version: "0.0.0",
    private: true,
  }),
  "packages/security-check/package.json": JSON.stringify({
    name: "@repo/security-check",
    version: "0.0.0",
    private: true,
  }),
  "packages/tailwind-config/package.json": JSON.stringify({
    name: "@repo/tailwind-config",
    version: "0.0.0",
    private: true,
  }),
  "packages/tailwind-config/base.css": "@theme {}\n",
};

export async function writeTemplateFixture(dir: string): Promise<void> {
  await Promise.all(
    Object.entries(FILES).map(async ([path, content]) => {
      await mkdir(dirname(join(dir, path)), { recursive: true });
      await writeFile(join(dir, path), content);
    })
  );
}
