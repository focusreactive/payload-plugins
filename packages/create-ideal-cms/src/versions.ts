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

async function fetchPublishedVersion(
  name: string,
  versionOrTag: string
): Promise<string | undefined> {
  // security-allow server-fetch: a fixed npm registry host; only the package name and a version or tag vary
  const res = await fetch(`${NPM_REGISTRY}/${name}/${versionOrTag}`, {
    signal: AbortSignal.timeout(REGISTRY_TIMEOUT_MS),
  });
  if (!res.ok) return undefined;
  const { version } = (await res.json()) as Manifest;
  return version;
}

export async function resolvePublishedVersion(
  name: string,
  templateVersion: string
): Promise<string> {
  try {
    return (
      (await fetchPublishedVersion(name, templateVersion)) ??
      (await fetchPublishedVersion(name, "latest")) ??
      templateVersion
    );
  } catch {
    return templateVersion;
  }
}
