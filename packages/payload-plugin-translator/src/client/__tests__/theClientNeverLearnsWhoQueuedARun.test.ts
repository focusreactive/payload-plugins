import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

const sourcesUnder = (directory: string): string[] => {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return entry.name === "__tests__" ? [] : sourcesUnder(path);
    return /\.tsx?$/u.test(entry.name) ? [path] : [];
  });
};

const REQUESTER_FIELD = /\b(startedBy|requesterId|requesterCollection)\b/u;

describe("the client decides from flags the server sends, never from who queued a run", () => {
  it.each(["client", "types/wire"])("%s names no requester field", (directory) => {
    const offenders = sourcesUnder(join(SRC, directory)).filter((file) =>
      REQUESTER_FIELD.test(readFileSync(file, "utf-8"))
    );

    expect(offenders).toStrictEqual([]);
  });
});
