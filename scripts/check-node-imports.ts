import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

interface Manifest {
  name: string;
  private?: boolean;
  exports?: Record<string, unknown>;
}

interface Result {
  name: string;
  error: string | null;
}

const PACKAGES_DIR = fileURLToPath(new URL("../packages", import.meta.url));

const readManifest = (dir: string) =>
  JSON.parse(readFileSync(join(dir, "package.json"), "utf-8")) as Manifest;

const publishedWithRootEntry = readdirSync(PACKAGES_DIR, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => join(PACKAGES_DIR, entry.name))
  .map((dir) => ({ dir, manifest: readManifest(dir) }))
  .filter(({ manifest }) => !manifest.private && manifest.exports?.["."] !== undefined)
  .toSorted((a, b) => a.manifest.name.localeCompare(b.manifest.name));

const importInNode = async (dir: string, name: string): Promise<Result> => {
  const child = Bun.spawn(
    ["node", "--input-type=module", "--eval", `await import(${JSON.stringify(name)});`],
    { cwd: dir, stdout: "ignore", stderr: "pipe" }
  );
  const [exitCode, stderr] = await Promise.all([child.exited, new Response(child.stderr).text()]);
  return { name, error: exitCode === 0 ? null : stderr.trim() };
};

const results = await Promise.all(
  publishedWithRootEntry.map(({ dir, manifest }) => importInNode(dir, manifest.name))
);

for (const { name, error } of results) {
  process.stdout.write(`${error === null ? "ok  " : "FAIL"} ${name}\n`);
  if (error !== null) {
    process.stdout.write(`${error.replace(/^/gmu, "     ")}\n`);
  }
}

const failed = results.filter(({ error }) => error !== null);

if (failed.length > 0) {
  console.error(`\n${failed.length} package(s) fail to load their built entry in plain Node.`);
  process.exit(1);
}
