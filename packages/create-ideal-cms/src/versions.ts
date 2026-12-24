import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const NPM_REGISTRY = "https://registry.npmjs.org";
const REGISTRY_TIMEOUT_MS = 8000;

type Manifest = { name: string; version: string; private?: boolean };

// semantic-release commits each released version back into the package's package.json.
export async function readTemplatePackages(
  templateDir: string
): Promise<(Manifest & { dir: string })[]> {
  const entries = await readdir(join(templateDir, "packages"), { withFileTypes: true });
  return Promise.all(
    entries
      .filter((entry) => entry.isDirectory())
      .map(async (entry) => {
        const dir = join("packages", entry.name);
        const manifest = JSON.parse(
          await readFile(join(templateDir, dir, "package.json"), "utf-8")
        ) as Manifest;
        return { ...manifest, dir };
      })
  );
}

export async function resolvePublishedVersion(
  name: string,
  templateVersion: string
): Promise<string> {
  // security-allow server-fetch: a fixed npm registry host; only the package name and an exact version vary
  const res = await fetch(`${NPM_REGISTRY}/${name}/${templateVersion}`, {
    signal: AbortSignal.timeout(REGISTRY_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(
      `${name}@${templateVersion} is not published on npm (HTTP ${res.status}), so this template cannot be scaffolded yet`
    );
  }
  const { version } = (await res.json()) as Manifest;
  return version;
}
