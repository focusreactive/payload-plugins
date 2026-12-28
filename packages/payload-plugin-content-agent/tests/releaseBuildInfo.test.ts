import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const releaseConfig = createRequire(import.meta.url)("../.releaserc.cjs") as {
  plugins: (string | [string, Record<string, unknown>])[];
};
const root = path.resolve(import.meta.dirname, "..");
const folders: string[] = [];

afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

// The release sets the version with `npm version` and commits only the listed files. A build info
// that stays behind makes the checks of the next pull request fail.
describe("a release keeps src/buildInfo.ts at its version", () => {
  it("writes the build info when the version changes", () => {
    const folder = mkdtempSync(path.join(tmpdir(), "ca-release-"));

    folders.push(folder);
    mkdirSync(path.join(folder, "src"));
    writeFileSync(path.join(folder, "src", "index.ts"), "export {};\n");
    cpSync(path.join(root, "package.json"), path.join(folder, "package.json"));
    cpSync(path.join(root, "scripts"), path.join(folder, "scripts"), { recursive: true });
    execFileSync("npm", ["version", "99.0.0", "--no-git-tag-version"], {
      cwd: folder,
      stdio: "pipe",
      shell: process.platform === "win32",
    });

    expect(readFileSync(path.join(folder, "src", "buildInfo.ts"), "utf-8")).toContain(
      'version: "99.0.0"'
    );
  });

  it("commits the build info with the release", () => {
    const git = releaseConfig.plugins.find((plugin) => plugin[0] === "@semantic-release/git");

    expect(git?.[1]).toMatchObject({
      assets: expect.arrayContaining(["package.json", "CHANGELOG.md", "src/buildInfo.ts"]),
    });
  });
});
