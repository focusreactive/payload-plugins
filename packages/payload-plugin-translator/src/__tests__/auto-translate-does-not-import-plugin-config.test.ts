import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const AUTO_TRANSLATE = join(
  dirname(fileURLToPath(import.meta.url)),
  "../server/modules/auto-translate"
);

const sourcesIn = (dir: string): string[] => {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === "__tests__") return [];
    const full = join(dir, entry.name);
    return entry.isDirectory() ? sourcesIn(full) : [full];
  });
};

describe("auto-translate is handed its gates, and never reaches for the rights table", () => {
  it("imports nothing from plugin-config", () => {
    const importing = sourcesIn(AUTO_TRANSLATE).filter((file) => {
      return /from\s+["'][^"']*plugin-config/u.test(readFileSync(file, "utf-8"));
    });

    expect(importing).toEqual([]);
  });
});
